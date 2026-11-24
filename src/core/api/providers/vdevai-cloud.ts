/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { StateManager } from "@core/storage/StateManager"
import { type OpenAiCompatibleModelInfo, vdevCloudModelInfoFor } from "@shared/api"
import type { Mode } from "@shared/storage/types"
import type { ChatCompletionTool as OpenAITool } from "openai/resources/chat/completions"
import { CloudAuthManager } from "@/custom/cloud/CloudAuthManager"
import { cloudModelId } from "@/custom/cloud/cloudApi"
import { LicenseManager } from "@/custom/licensing/LicenseManager"
import type { ClineStorageMessage } from "@/shared/messages/content"
import { Logger } from "@/shared/services/Logger"
import type { ClineTool } from "@/shared/tools"
import type { ApiHandler, ApiHandlerModel } from ".."
import type { ApiStream } from "../transform/stream"
import { OpenAiHandler } from "./openai"

const CLOUD_MODEL_FALLBACK = "vdev-auto"

/**
 * VdevAI Cloud provider. The local client only knows the stable alias; the API
 * resolves AI-AUTO/DEEP, quotas, fallbacks and provider keys server-side.
 *
 * Pro adds a DEEP-only premium manual catalog id (`vdev/manual:<id>`); the
 * server still enforces the plan and mode allowlists.
 *
 * Uses the existing OpenAI-compatible handler so streaming, tool calls and
 * usage chunks stay identical to every other OpenAI-format provider.
 */
export class VdevCloudHandler implements ApiHandler {
	/** Set by the task so the switch is visible in the chat instead of silent. */
	onStatus?: (text: string) => void

	private fallbackActive = false
	private fallbackHandler?: ApiHandler

	constructor(
		private readonly mode: Mode,
		private readonly sessionId?: string,
	) {}

	private routingMode(): "auto" | "deep" {
		try {
			const mode = StateManager.get().getGlobalSettingsKey("cloudRoutingMode")
			return mode === "deep" ? "deep" : "auto"
		} catch {
			return "auto"
		}
	}

	/** Body model is authoritative on the server; the header remains as a hint. */
	private modelId(): string {
		try {
			return cloudModelId(this.routingMode(), CloudAuthManager.peek()?.getManualModel())
		} catch {
			return CLOUD_MODEL_FALLBACK
		}
	}

	private modelInfo(): OpenAiCompatibleModelInfo {
		return vdevCloudModelInfoFor(CloudAuthManager.peek()?.getContextCapTokens())
	}

	private async buildHandler(): Promise<OpenAiHandler> {
		const auth = CloudAuthManager.peek()
		if (!auth) {
			throw new Error("VdevAI Cloud is not initialized. Restart VS Code and try again.")
		}

		const token = await auth.getAccessToken()
		const base = auth.getBaseUrl().replace(/\/$/, "")
		const baseUrl = base.endsWith("/v1") ? base : `${base}/v1`

		return new OpenAiHandler({
			openAiBaseUrl: baseUrl,
			openAiApiKey: token,
			openAiModelId: this.modelId(),
			openAiModelInfo: this.modelInfo(),
			openAiHeaders: {
				"X-VdevAI-Agent-Mode": this.mode,
				"X-VdevAI-Routing": this.routingMode(),
				"X-VdevAI-Client": "vscode",
				...(this.sessionId ? { "X-VdevAI-Session-Id": this.sessionId } : {}),
			},
		})
	}

	private async buildFallbackHandler(): Promise<ApiHandler | undefined> {
		if (this.fallbackHandler) {
			return this.fallbackHandler
		}
		try {
			const pool = LicenseManager.peek()?.getPoolView()
			const hasPool = (pool?.keys.length ?? 0) > 0
			const ollamaEnabled = StateManager.get().getGlobalSettingsKey("ollamaEnabled") === true
			const provider: "omniroute" | "ollama" | undefined = hasPool ? "omniroute" : ollamaEnabled ? "ollama" : undefined
			if (!provider) {
				return undefined
			}
			const configuration = StateManager.get().getApiConfiguration()
			const { buildApiHandler } = await import("..")
			this.fallbackHandler = buildApiHandler(
				{
					...configuration,
					planModeApiProvider: provider,
					actModeApiProvider: provider,
				},
				this.mode,
			)
			return this.fallbackHandler
		} catch (error) {
			Logger.warn("[VdevAI Cloud] Could not build the BYOK/Ollama fallback", error)
			return undefined
		}
	}

	private announceFallback(message: string): void {
		this.onStatus?.(message)
	}

	async *createMessage(
		systemPrompt: string,
		messages: ClineStorageMessage[],
		tools?: ClineTool[],
		_useResponseApi?: boolean,
	): ApiStream {
		if (this.fallbackActive) {
			const fallback = await this.buildFallbackHandler()
			if (fallback) {
				yield* fallback.createMessage(systemPrompt, messages, tools as unknown as OpenAITool[])
				return
			}
		}

		let handler = await this.buildHandler()
		let emitted = false

		try {
			for await (const chunk of handler.createMessage(systemPrompt, messages, tools as unknown as OpenAITool[])) {
				emitted = true
				yield chunk
			}
		} catch (error) {
			if (!emitted && (isQuotaExceeded(error) || isTrialPoolFull(error))) {
				const fallback = await this.buildFallbackHandler()
				if (fallback) {
					// A quota/pool failure happens before the first byte, so retrying the
					// same request on the free pool cannot duplicate tool calls.
					this.fallbackActive = true
					this.announceFallback(isTrialPoolFull(error) ? trialPoolMessage() : quotaMessage(error))
					yield* fallback.createMessage(systemPrompt, messages, tools as unknown as OpenAITool[])
					return
				}
				throw new Error(isTrialPoolFull(error) ? trialPoolMessage() : quotaMessage(error))
			}

			if (emitted || !isUnauthorized(error)) {
				throw error
			}

			const auth = CloudAuthManager.peek()
			if (!auth) {
				throw error
			}

			// Access tokens are 15 minutes. Refresh once and retry only when no
			// bytes have reached the conversation yet, so tool calls cannot duplicate.
			await auth.forceRefresh()
			handler = await this.buildHandler()
			for await (const chunk of handler.createMessage(systemPrompt, messages, tools as unknown as OpenAITool[])) {
				yield chunk
			}
		}
	}

	getModel(): ApiHandlerModel {
		if (this.fallbackActive && this.fallbackHandler) {
			return this.fallbackHandler.getModel()
		}
		return { id: this.modelId(), info: this.modelInfo() }
	}

	async getApiStreamUsage() {
		if (this.fallbackActive && this.fallbackHandler) {
			return this.fallbackHandler.getApiStreamUsage?.()
		}
		// Usage and cost are recorded server-side; the UI polls /v1/me/usage.
		return undefined
	}

	abort(): void {
		// The OpenAI SDK stream is cancelled when the task stops iterating.
		this.fallbackHandler?.abort?.()
	}
}

function isUnauthorized(error: unknown): boolean {
	const status = (error as { status?: number })?.status
	if (status === 401) {
		return true
	}
	const message = error instanceof Error ? error.message : String(error)
	return /\b401\b/.test(message) || /unauthorized/i.test(message)
}

function isQuotaExceeded(error: unknown): boolean {
	const candidate = error as { status?: number; code?: string; error?: { code?: string; message?: string } }
	if (candidate?.status === 402 || candidate?.code === "QUOTA_EXCEEDED" || candidate?.error?.code === "QUOTA_EXCEEDED") {
		return true
	}
	const message = error instanceof Error ? error.message : String(error)
	return /QUOTA_EXCEEDED|usage limit reached/i.test(message)
}

function quotaMessage(error: unknown): string {
	const candidate = error as { error?: { message?: string }; message?: string }
	const detail = candidate?.error?.message ?? candidate?.message
	const suffix = detail ? ` ${detail}` : ""
	return `Your 10 free VdevAI Credits are used up. Upgrade to Pro ($7.99/mo for 1,000 VdevAI Credits + DEEP mode) or connect your own BYOK key.${suffix}`
}

/** Shared free-trial pool is exhausted for today (429 TRIAL_DAILY_CAP). */
function isTrialPoolFull(error: unknown): boolean {
	const candidate = error as { status?: number; code?: string; error?: { code?: string } }
	if (candidate?.code === "TRIAL_DAILY_CAP" || candidate?.error?.code === "TRIAL_DAILY_CAP") {
		return true
	}
	return candidate?.status === 429 && /TRIAL_DAILY_CAP|shared free trial pool/i.test(errorMessage(error))
}

function trialPoolMessage(): string {
	return "Today's shared free trial pool is full — your 10 VdevAI Credits are safe and unlock automatically at 00:00 UTC. To keep coding right now, connect your own BYOK / local model or upgrade to Pro ($7.99/mo)."
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error)
}
