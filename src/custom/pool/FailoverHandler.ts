/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ApiHandler, ApiHandlerModel } from "@core/api"
import { AskSageHandler } from "@core/api/providers/asksage"
import { DifyHandler } from "@core/api/providers/dify"
import { OpenAiHandler } from "@core/api/providers/openai"
import type { ApiStream } from "@core/api/transform/stream"
import { StateManager } from "@core/storage/StateManager"
import { omnirouteModelInfo } from "@shared/api"
import type { BudgetExceededInfo, ProviderTrace, ProviderTraceEvent } from "@shared/pool-trace"
import { BRAND, POOL } from "@/custom/brand"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import { sanitizeApiKey } from "@/custom/licensing/masking"
import type { ClineStorageMessage } from "@/shared/messages/content"
import { Logger } from "@/shared/services/Logger"
import type { ClineTool } from "@/shared/tools"
import { defaultToolModel, getProvider, invalidateModelCache, recordTpmFromError, resolveModelId, tpmFor } from "./capabilities"
import { classifyProviderError, shouldRotateSlot } from "./error-classify"
import { estimateTokens, shrinkPrompt } from "./prompt-budget"

interface Slot {
	provider: string
	label: string
	baseUrl: string
	apiKey: string
	model: string
}

/** Errors safe to retry on the next key. */
function isRetryable(error: unknown, othersRemain: boolean): boolean {
	const message = error instanceof Error ? error.message : String(error)
	const status = (error as { status?: number })?.status
	// Single source of truth (unit-tested against real provider bodies).
	return shouldRotateSlot(classifyProviderError({ status, message }), othersRemain)
}

/**
 * Native failover across the user's own keys — no external process.
 *
 * Rotation happens only **before the first streamed chunk**; once tokens have
 * been yielded we must not silently switch (that would duplicate the turn), so
 * the error is rethrown and the Task retries the whole turn.
 */
export class FailoverHandler implements ApiHandler {
	/** Set by Task to surface provider rotations in the chat UI. */
	public onSwitch?: (e: { from: string; to: string; model: string; reason: string }) => void
	/** Set by Task to narrate budgeting decisions (trim / skip / attempt). */
	public onStatus?: (text: string) => void
	/** Set by Task to render the routing map for a completed request. */
	public onTrace?: (trace: ProviderTrace) => void
	/** Set by Task to show the actionable "provider limit reached" card. */
	public onBudget?: (info: BudgetExceededInfo) => void
	/** Last trim description emitted, to avoid repeating identical rows. */
	private lastTrimNote?: string
	private lastSkipNote?: string
	/** Events accumulated for the current request. */
	private trace: ProviderTraceEvent[] = []
	private current?: ApiHandler
	private currentSlot?: Slot
	private readonly cooldowns = new Map<string, number>()

	constructor(private readonly mode: "plan" | "act") {}

	/** Ordered slots: user pool first, Ollama last (when enabled). */
	private buildSlots(): Slot[] {
		const slots: Slot[] = []
		const pool = LicenseManager.peek()?.getRawPool() ?? []
		for (const entry of pool) {
			const profile = getProvider(entry.provider)
			if (!profile) {
				Logger.warn(`[${BRAND.displayName}] Skipping key "${entry.label}": unknown provider ${entry.provider}`)
				continue
			}
			// Custom endpoints carry their own origin/model on the key entry.
			const baseUrl = (entry.baseUrl ?? profile.baseUrl).replace(/\/$/, "")
			const model = entry.model ?? profile.models.find((m) => m.tools)?.id ?? defaultToolModel(entry.provider)
			if (!baseUrl || !model) {
				Logger.warn(
					`[${BRAND.displayName}] Skipping key "${entry.label}": ${profile.requiresBaseUrl ? "endpoint URL" : "model"} missing`,
				)
				continue
			}
			slots.push({
				provider: profile.id,
				label: entry.label || profile.label,
				baseUrl,
				// Heal keys stored before sanitising existed (✓ / smart quotes).
				apiKey: sanitizeApiKey(entry.key),
				model,
			})
		}
		if (this.ollamaEnabled()) {
			const ollama = getProvider("ollama")
			if (ollama) {
				slots.push({
					provider: "ollama",
					label: ollama.label,
					baseUrl: this.ollamaUrl(),
					apiKey: POOL.ollamaApiKey,
					model: POOL.defaultOllamaModel,
				})
			}
		}
		return slots
	}

	private setting<T>(key: "ollamaEnabled" | "failoverRetryCount", fallback: T): T {
		try {
			const value = StateManager.get().getGlobalSettingsKey(key)
			return (value ?? fallback) as T
		} catch {
			return fallback
		}
	}

	private ollamaEnabled(): boolean {
		return this.setting("ollamaEnabled", true)
	}

	private ollamaUrl(): string {
		return POOL.ollamaBaseUrl
	}

	/** Attempts per key before rotating. 1 means switch on the first failure. */
	private retryCount(): number {
		const value = Number(this.setting("failoverRetryCount", POOL.failoverRetryDefault))
		return Number.isFinite(value) ? Math.max(1, Math.min(3, Math.round(value))) : POOL.failoverRetryDefault
	}

	private available(slot: Slot): boolean {
		const until = this.cooldowns.get(`${slot.provider}:${slot.label}`)
		return !until || until < Date.now()
	}

	private coolDown(slot: Slot, error: unknown): void {
		const status = (error as { status?: number })?.status
		// 413 is about THIS request's size (free-tier TPM), not a spent key: don't
		// bench the key, just move on to the next slot. 429 is genuine exhaustion.
		if (status === 413) return
		const ms =
			status === 401 || status === 403
				? POOL.authCooldownMs
				: status === 429
					? POOL.defaultCooldownMs
					: POOL.transientCooldownMs
		this.cooldowns.set(`${slot.provider}:${slot.label}`, Date.now() + ms)
	}

	/** Slot whose cooldown expires soonest — used when everything is benched. */
	private soonestSlot(slots: Slot[]): Slot | undefined {
		return [...slots].sort((a, b) => {
			const aUntil = this.cooldowns.get(`${a.provider}:${a.label}`) ?? 0
			const bUntil = this.cooldowns.get(`${b.provider}:${b.label}`) ?? 0
			return aUntil - bUntil
		})[0]
	}

	/** Native handlers for providers that are not OpenAI-compatible gateways. */
	private createHandler(slot: Slot, info: typeof omnirouteModelInfo): ApiHandler {
		if (slot.provider === "dify") {
			return new DifyHandler({ difyApiKey: slot.apiKey, difyBaseUrl: slot.baseUrl })
		}
		if (slot.provider === "asksage") {
			return new AskSageHandler({
				asksageApiKey: slot.apiKey,
				asksageApiUrl: slot.baseUrl,
				apiModelId: slot.model,
			})
		}
		const profile = getProvider(slot.provider)
		return new OpenAiHandler({
			openAiApiKey: slot.apiKey,
			openAiBaseUrl: slot.baseUrl,
			openAiModelId: slot.model,
			openAiModelInfo: info,
			// The user controls how many attempts happen before rotating.
			retryMaxRetries: this.retryCount(),
			// Provider-declared headers (attribution etc.) — data-driven, no branching.
			openAiHeaders: {
				...(profile?.extraHeaders ?? {}),
				...(profile?.apiKeyHeader ? { [profile.apiKeyHeader]: slot.apiKey } : {}),
			},
			// Bound thinking time: Gemini 3.x/4.x default to heavy reasoning and
			// can stream nothing visible for minutes without this.
			reasoningEffort: /gemini-2\.5/.test(slot.model)
				? "none"
				: /gemini-3|gemini-4/.test(slot.model)
					? "minimal"
					: /gpt-oss/.test(slot.model)
						? "low"
						: undefined,
		})
	}

	async *createMessage(
		systemPrompt: string,
		messages: ClineStorageMessage[],
		tools?: ClineTool[],
		useResponseApi?: boolean,
	): ApiStream {
		const all = this.buildSlots()
		if (all.length === 0) {
			throw new Error(
				`No provider keys configured. Add a key in ${BRAND.displayName} → Settings → Providers (or enable Ollama).`,
			)
		}

		const slots = all
		const ready = slots.filter((s) => this.available(s))
		// Never dead-end the turn: when every key is benched (single-key pools hit
		// this on the first 429), retry the one whose cooldown expires soonest and
		// let the provider's own error surface.
		let candidates = ready
		if (candidates.length === 0) {
			const fallback = this.soonestSlot(slots)
			if (!fallback) {
				throw new Error("No provider keys configured. Add a key in Settings → Providers.")
			}
			Logger.warn(`[${BRAND.displayName}] All keys cooling down; retrying ${fallback.provider}/${fallback.label} anyway`)
			candidates = [fallback]
		}

		const deadline = Date.now() + POOL.overallDeadlineMs
		let lastError: unknown
		let overBudget = false
		// Budget telemetry + working copy of the prompt (may be trimmed per slot).
		const toolsChars = tools ? JSON.stringify(tools).length : 0
		const messagesChars = JSON.stringify(messages).length
		let prompt = systemPrompt
		let estInputTokens = estimateTokens(prompt.length, toolsChars, messagesChars)
		Logger.log(
			`[${BRAND.displayName}] request estimate ~${estInputTokens} tokens (system ${prompt.length} chars, ${tools?.length ?? 0} tools)`,
		)

		this.trace = []
		for (let index = 0; index < candidates.length; index++) {
			const slot = candidates[index]
			// Is there another key left after this one? Auth (dead/expired key)
			// failures only rotate while that is true.
			const othersRemain = index < candidates.length - 1
			if (Date.now() > deadline) break
			// Self-heal retired model ids: ask the provider what it serves today.
			// Custom endpoints, LiteLLM proxies, Dify and AskSage have no reliable
			// OpenAI model catalogue — trust the stored/configured model.
			if (!["ollama", "custom", "litellm", "dify", "asksage"].includes(slot.provider)) {
				try {
					const live = await resolveModelId(slot.provider, slot.apiKey, slot.model)
					if (live && live !== slot.model) {
						Logger.log(`[${BRAND.displayName}] ${slot.provider}: ${slot.model} retired, using ${live}`)
						slot.model = live
					}
				} catch {
					/* discovery is best-effort; the call will report the real error */
				}
			}
			const info =
				slot.provider === "ollama"
					? { ...omnirouteModelInfo, contextWindow: 16_384, maxTokens: 4_096 }
					: omnirouteModelInfo

			// Fit the request to this provider's per-minute budget before calling:
			// cheaper than collecting a 413, and it makes free tiers usable.
			const cap = slot.provider === "ollama" ? undefined : tpmFor(slot.provider)
			if (cap && estInputTokens > cap * 0.9) {
				const target = Math.floor(cap * 0.85)
				const trimmed = shrinkPrompt(prompt, toolsChars, messagesChars, target, { hasNativeTools: toolsChars > 0 })
				if (trimmed) {
					const before = estInputTokens
					prompt = trimmed.prompt
					estInputTokens = estimateTokens(prompt.length, toolsChars, messagesChars)
					const what = trimmed.dropped.length ? `dropped ${trimmed.dropped.join("+")}` : "trimmed tail"
					const b = (n: number) => (Math.round(n / 500) * 500).toLocaleString("en-US")
					const note = `${slot.provider} · ${what} · ${b(before)} → ${b(estInputTokens)} tokens (cap ${cap.toLocaleString("en-US")} TPM)`
					Logger.log(`[${BRAND.displayName}] ${note}`)
					// One row per distinct trim, not per turn.
					if (note !== this.lastTrimNote) {
						this.lastTrimNote = note
						this.onStatus?.(note)
					}
					this.trace.push({
						kind: "trim",
						provider: slot.provider,
						model: slot.model,
						estimate: estInputTokens,
						cap,
						reason: what,
					})
				} else {
					// Trimming only touches the system prompt; if the conversation plus
					// tool schemas already exceed the cap, no amount of trimming helps.
					const fixedTokens = Math.ceil((toolsChars + messagesChars) / 4)
					// Bucket the size so a slowly growing conversation doesn't emit a new row
					// every single turn.
					const bucket = (n: number) => Math.round(n / 2000) * 2000
					const reason =
						fixedTokens >= cap * 0.85
							? `conversation + tools ≈ ${bucket(fixedTokens).toLocaleString("en-US")} tok already exceed the ${cap.toLocaleString("en-US")} TPM cap`
							: `prompt ${estInputTokens} > ${cap} TPM and nothing droppable is left`
					Logger.warn(`[${BRAND.displayName}] ${slot.provider} skipped: ${reason}`)
					const skipNote = `${slot.provider} skipped · ${reason}`
					if (skipNote !== this.lastSkipNote) {
						this.lastSkipNote = skipNote
						this.onStatus?.(skipNote)
					}
					this.trace.push({
						kind: "error",
						provider: slot.provider,
						model: slot.model,
						estimate: estInputTokens,
						cap,
						reason,
					})
					overBudget = true
					continue
				}
			}

			const handler: ApiHandler = this.createHandler(slot, info)
			this.current = handler
			this.currentSlot = slot
			let started = false
			let watchdogFired = false
			const watchdog = setTimeout(() => {
				if (!started) {
					watchdogFired = true
					handler.abort?.()
				}
			}, POOL.firstTokenTimeoutMs)
			const startedAt = Date.now()
			// The first-token watchdog above stops covering the attempt once the
			// first chunk lands, so a stream that goes silent mid-response used to
			// hang the whole turn ("VdevAI is on it" forever). Abort it instead and
			// surface an actionable error.
			let idleTimer: NodeJS.Timeout | undefined
			let idleFired = false
			const resetIdle = () => {
				if (idleTimer) {
					clearTimeout(idleTimer)
				}
				idleTimer = setTimeout(() => {
					idleFired = true
					Logger.warn(
						`[${BRAND.displayName}] ${slot.provider}/${slot.model} stream idle for ${Math.round(POOL.streamIdleTimeoutMs / 1000)}s — aborting`,
					)
					handler.abort?.()
				}, POOL.streamIdleTimeoutMs)
			}
			this.trace.push({ kind: "attempt", provider: slot.provider, model: slot.model, estimate: estInputTokens, cap })
			try {
				Logger.log(`[${BRAND.displayName}] Trying ${slot.provider}/${slot.model} (~${estInputTokens} tokens)`)
				let latencyMs = 0
				// OpenAiHandler takes 3 args; useResponseApi is not supported there.
				for await (const chunk of handler.createMessage(prompt, messages, tools as never)) {
					if (!started) {
						started = true
						latencyMs = Date.now() - startedAt
					}
					resetIdle()
					yield chunk
				}
				clearTimeout(watchdog)
				if (idleTimer) {
					clearTimeout(idleTimer)
				}
				if (!started) {
					// Stream finished without a single chunk: reasoning-only models such as
					// groq/gpt-oss do this occasionally. Rotating is more productive than
					// letting Task retry the same model ("empty or unparsable response").
					throw new Error(`${slot.provider} returned no content (empty or unparsable response)`)
				}
				this.trace.push({
					kind: "success",
					provider: slot.provider,
					model: slot.model,
					estimate: estInputTokens,
					cap,
					latencyMs: latencyMs || Date.now() - startedAt,
				})
				this.onTrace?.({ events: this.trace, slots: candidates.length })
				return
			} catch (error) {
				clearTimeout(watchdog)
				if (idleTimer) {
					clearTimeout(idleTimer)
				}
				// Mid-stream failures cannot be retried transparently.
				if (started) {
					if (idleFired) {
						throw new Error(
							`${slot.provider}/${slot.model} stopped responding (no data for ${Math.round(POOL.streamIdleTimeoutMs / 1000)}s). The turn was aborted — send the message again to continue.`,
						)
					}
					throw error
				}
				if (!watchdogFired && !isRetryable(error, othersRemain)) {
					throw error
				}
				// Learn the real cap from the provider's own numbers and retry this
				// slot once with a prompt sized to it.
				const msg = (error as Error)?.message ?? ""
				const status = (error as { status?: number })?.status
				this.trace.push({
					kind: "error",
					provider: slot.provider,
					model: slot.model,
					status,
					estimate: estInputTokens,
					cap,
					reason: watchdogFired ? "no response in 30s" : msg.slice(0, 80),
				})
				if (status === 404) {
					invalidateModelCache(slot.provider, slot.apiKey)
				}
				if (status === 413 || /request too large|tokens per minute|limit\s+\d+/i.test(msg)) {
					const learned = recordTpmFromError(slot.provider, msg)
					if (learned) {
						const target = Math.floor(learned * 0.85)
						const trimmed = shrinkPrompt(prompt, toolsChars, messagesChars, target, {
							hasNativeTools: toolsChars > 0,
						})
						if (trimmed && estimateTokens(trimmed.prompt.length, toolsChars, messagesChars) < estInputTokens) {
							const before = estInputTokens
							prompt = trimmed.prompt
							estInputTokens = estimateTokens(prompt.length, toolsChars, messagesChars)
							Logger.log(
								`[${BRAND.displayName}] ${slot.provider}: learned cap ${learned} TPM, retrying with ${before} → ${estInputTokens} tokens`,
							)
							this.onStatus?.(
								`${slot.provider} · learned ${learned} TPM cap · retrying with ${estInputTokens} tokens`,
							)
							try {
								const retryHandler = this.createHandler(slot, info)
								this.current = retryHandler
								let retried = false
								for await (const chunk of retryHandler.createMessage(prompt, messages, tools as never)) {
									retried = true
									yield chunk
								}
								if (retried) return
							} catch (retryError) {
								lastError = retryError
							}
						}
					}
				}
				Logger.warn(
					`[${BRAND.displayName}] ${slot.provider} failed before streaming (${(error as Error)?.message}); rotating`,
					error,
				)
				this.coolDown(slot, error)
				lastError = error
				// Tell the UI which slot failed and where we're heading next. On the
				// last key there is no next slot — don't claim a switch that never
				// happens (the turn ends with the real error instead).
				const next = othersRemain ? (candidates[index + 1] ?? candidates[0]) : undefined
				const reason = watchdogFired
					? "no response in 45s"
					: (error as { status?: number })?.status
						? `HTTP ${(error as { status?: number }).status}`
						: ((error as Error)?.message ?? "error").slice(0, 60)
				if (next && next !== slot) {
					this.onSwitch?.({
						from: slot.provider,
						to: next.provider,
						model: next.model,
						reason,
					})
				}
			}
		}

		this.onTrace?.({ events: this.trace, slots: candidates.length })

		if (overBudget && !lastError) {
			const fixedTokens = Math.ceil((toolsChars + messagesChars) / 4)
			const caps = candidates
				.map((s) => (s.provider === "ollama" ? undefined : tpmFor(s.provider)))
				.filter((n): n is number => typeof n === "number")
			const smallest = caps.length ? Math.min(...caps) : undefined
			this.onBudget?.({
				requested: estInputTokens,
				fixed: fixedTokens,
				tightestCap: smallest,
				// Dedupe by provider: several keys of the same provider share one cap.
				caps: [
					...new Map(
						candidates
							.filter((s) => s.provider !== "ollama")
							.map((s) => [s.provider, tpmFor(s.provider) ?? 0] as const)
							.filter(([, cap]) => cap > 0),
					).entries(),
				].map(([provider, cap]) => ({ provider, cap })),
				// Which keys were actually called and how each failed.
				failures: this.trace
					.filter((e) => e.kind === "error")
					.map((e) => ({ provider: e.provider, model: e.model, status: e.status, reason: e.reason })),
			})
			this.onTrace?.({ events: this.trace, slots: candidates.length })
			const budgetError = new Error(
				`Request exceeds every key's token cap (${estInputTokens} tokens vs ${smallest ?? "?"} TPM). See the options below.`,
			)
			;(budgetError as Error & { nonRetryable?: boolean }).nonRetryable = true
			throw budgetError
		}

		// Every slot was exhausted. Make free-tier budget failures self-explanatory.
		const lastStatus = (lastError as { status?: number })?.status
		if (lastStatus === 413 || lastStatus === 429) {
			throw new Error(
				`Provider token budget exceeded (free tier per-minute limit). This request is ~${estInputTokens} tokens` +
					` (system prompt ${systemPrompt.length} chars + ${tools?.length ?? 0} tool schemas).` +
					" Groq's free tier allows 8k TPM; Google AI Studio's free tier allows 1M TPM — add that key and failover rotates automatically.",
			)
		}
		throw lastError ?? new Error("All provider keys failed. Check your keys or add another provider.")
	}

	getModel(): ApiHandlerModel {
		const slot = this.currentSlot
		if (slot) {
			return { id: slot.model, info: omnirouteModelInfo }
		}
		// Before the first request, report the first planned slot so prompt-family
		// selection (e.g. the compact "xs" prompt) sees the real model id.
		try {
			const first = this.buildSlots()[0]
			if (first) {
				return { id: first.model, info: omnirouteModelInfo }
			}
		} catch {
			/* fall through */
		}
		return { id: "vdev-pool", info: omnirouteModelInfo }
	}

	async getApiStreamUsage() {
		return this.current?.getApiStreamUsage?.()
	}

	abort(): void {
		this.current?.abort?.()
	}
}
