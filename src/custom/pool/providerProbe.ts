/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { getProvider } from "./capabilities"

/**
 * Generic credential probe.
 *
 * Every OpenAI-compatible provider we support authenticates `GET /models`; a
 * provider may declare a richer endpoint via `authPath` (e.g. a key-info route
 * that also reports credits/limits). Nothing here branches on provider ids —
 * behaviour comes entirely from the provider profile data.
 */
export interface ProbeResult {
	/** False only when the provider explicitly rejected the credential. */
	ok: boolean
	status: number
	/** Provider's own error text, if any. */
	detail?: string
	/** Human-readable balance/limit summary harvested generically. */
	balance?: string
	/** True when the numbers suggest the credential is out of credit/quota. */
	exhausted: boolean
	/** Models advertised by the probe endpoint, when it returns a list. */
	models?: string[]
}

/** Field names that commonly carry balance/quota information. */
const LIMIT_KEYS = /(limit|usage|credit|balance|remaining|quota|spend)/i

function collectNumbers(value: unknown, depth = 0, out: Array<[string, number]> = []): Array<[string, number]> {
	if (depth > 4 || value === null || typeof value !== "object") return out
	for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
		if (typeof raw === "number" && Number.isFinite(raw) && LIMIT_KEYS.test(key)) {
			out.push([key.toLowerCase(), raw])
		} else if (typeof raw === "object") {
			collectNumbers(raw, depth + 1, out)
		} else if (typeof raw === "string" && LIMIT_KEYS.test(key) && /^\d+(\.\d+)?$/.test(raw)) {
			out.push([key.toLowerCase(), Number(raw)])
		}
	}
	return out
}

const pick = (pairs: Array<[string, number]>, matcher: RegExp) => pairs.find(([k]) => matcher.test(k))?.[1]

/** Builds a short "remaining X of Y" line from whatever numbers we found. */
function summarize(pairs: Array<[string, number]>): { text?: string; exhausted: boolean } {
	const remaining = pick(pairs, /remaining|left/)
	const limit = pick(pairs, /limit|quota|credit|balance|total/)
	const usage = pick(pairs, /usage|spent|used/)
	if (typeof remaining === "number") {
		return { text: `${remaining} remaining${typeof limit === "number" ? ` of ${limit}` : ""}`, exhausted: remaining <= 0 }
	}
	if (typeof limit === "number" && typeof usage === "number") {
		return { text: `${Math.max(0, limit - usage)} left of ${limit}`, exhausted: usage >= limit }
	}
	if (typeof limit === "number") {
		return { text: `limit ${limit}`, exhausted: limit <= 0 }
	}
	return { exhausted: false }
}

export async function probeProvider(
	provider: string,
	apiKey: string,
	baseUrlOverride?: string,
	timeoutMs = 12_000,
): Promise<ProbeResult> {
	const profile = getProvider(provider)
	const baseUrl = (baseUrlOverride?.trim() || profile?.baseUrl || "").replace(/\/$/, "")
	if (!profile || !baseUrl) {
		return { ok: false, status: 0, detail: "unsupported provider or missing endpoint URL", exhausted: false }
	}
	// Custom endpoints may not expose /models; a 404 here is not fatal.
	const path = provider === "custom" ? "/models" : (profile.authPath ?? "/models")
	const authHeaders: Record<string, string> = {
		Authorization: `Bearer ${apiKey}`,
		...(profile.apiKeyHeader ? { [profile.apiKeyHeader]: apiKey } : {}),
	}
	try {
		const res = await fetch(`${baseUrl}${path}`, {
			headers: {
				...authHeaders,
				...(profile.extraHeaders ?? {}),
			},
			signal: AbortSignal.timeout(timeoutMs),
		})
		const text = await res.text().catch(() => "")
		let parsed: unknown
		try {
			parsed = JSON.parse(text)
		} catch {
			/* non-JSON body is fine */
		}
		const obj = (Array.isArray(parsed) ? parsed[0] : parsed) as Record<string, unknown> | undefined
		const errObj = obj?.error as { message?: string } | undefined
		const detail = errObj?.message ?? (text ? text.replace(/\s+/g, " ").slice(0, 180) : undefined)

		const list = (obj?.data ?? obj?.models) as Array<{ id?: string }> | undefined
		const models = Array.isArray(list)
			? list.map((m) => m?.id).filter((id): id is string => typeof id === "string")
			: undefined

		const numbers = collectNumbers(obj)
		const { text: balance, exhausted } = summarize(numbers)

		return {
			ok: res.ok,
			status: res.status,
			detail,
			balance,
			exhausted,
			models: models?.map((id) => id.replace(/^models\//, "")),
		}
	} catch (error) {
		return {
			ok: false,
			status: 0,
			detail: error instanceof Error ? error.message : String(error),
			exhausted: false,
		}
	}
}

/** True when `key` looks like it belongs to `provider` (data-driven pattern). */
export function keyMatchesProvider(provider: string, key: string): boolean {
	const pattern = getProvider(provider)?.keyPattern
	if (!pattern) return true
	try {
		return new RegExp(pattern).test(key.trim())
	} catch {
		return true
	}
}

/** Where the user can manage/rotate this provider's keys. */
export function keyHelpUrl(provider: string): string | undefined {
	return getProvider(provider)?.keyHelpUrl
}
