#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Local stand-in for api.vdevai.com.
 *
 * Lets the extension's whole Cloud path (device sign-in -> one-time trial claim
 * -> usage ledger -> AI-AUTO chat) run on localhost, with no real account, no
 * GitHub and no VPS deployment. Every restart starts from a clean account, so a
 * "fresh user" test is one command away.
 *
 *   npm run mock:cloud
 *   VDEVAI_CLOUD_BASE_URL=http://127.0.0.1:8790
 *   VDEVAI_APP_URL=http://127.0.0.1:8790
 *
 * Knobs (env):
 *   MOCK_CLOUD_PORT=8790                 listening port
 *   MOCK_CLOUD_GITHUB_AGE_DAYS=60        <30 makes /v1/trial/claim refuse (github_too_new)
 *   MOCK_CLOUD_TRIAL_CREDITS=10          one-time grant size
 *   MOCK_CLOUD_TRIAL_ENABLED=true        false flips the ledger off server-side
 *
 * Debug endpoints:
 *   GET  /__state   current trial ledger
 *   POST /__reset   wipe everything (fresh account for the next test)
 */

import { createServer } from "node:http"

const PORT = Number(process.env.MOCK_CLOUD_PORT ?? process.argv[2] ?? 8790)
const GITHUB_AGE_DAYS = Number(process.env.MOCK_CLOUD_GITHUB_AGE_DAYS ?? 60)
const TRIAL_CREDITS = Number(process.env.MOCK_CLOUD_TRIAL_CREDITS ?? 10)
const TRIAL_ENABLED = process.env.MOCK_CLOUD_TRIAL_ENABLED !== "false"
const CONTEXT_CAP = 64_000

/** Credits are the display unit; $0.003 = 1 credit in the mock ledger. */
const CREDIT_USD = 0.003

function freshState() {
	return {
		user: { id: "user_mock_1", email: "mock.tester@example.com", name: "Mock Tester", githubAgeDays: GITHUB_AGE_DAYS },
		device: { id: "device_mock_1", name: "mock-extension-host" },
		sessions: new Set(),
		accessTokens: new Set(),
		refreshTokens: new Set(),
		deviceCode: undefined,
		trial: {
			enabled: TRIAL_ENABLED,
			claimed: false,
			granted: TRIAL_CREDITS,
			remaining: TRIAL_CREDITS,
			dailyCapUsd: 0.03,
			dailyRemainingUsd: 0.03,
			claimedAt: undefined,
		},
		requests: 0,
		usedUsd: 0,
	}
}

let state = freshState()

const trialPayload = () => ({
	enabled: state.trial.enabled,
	claimed: state.trial.claimed,
	granted_credits: state.trial.claimed ? state.trial.granted : 0,
	remaining_credits: state.trial.claimed ? state.trial.remaining : 0,
	granted_usd: state.trial.claimed ? state.trial.granted * CREDIT_USD : 0,
	used_usd: state.trial.claimed ? (state.trial.granted - state.trial.remaining) * CREDIT_USD : 0,
	remaining_usd: state.trial.claimed ? state.trial.remaining * CREDIT_USD : 0,
	daily_cap_usd: state.trial.dailyCapUsd,
	daily_remaining_usd: state.trial.dailyRemainingUsd,
	context_cap_tokens: CONTEXT_CAP,
	mode: "auto",
	...(state.trial.claimedAt ? { claimed_at: state.trial.claimedAt } : {}),
})

function percent() {
	if (!state.trial.claimed || state.trial.granted <= 0) return 0
	const used = state.trial.granted - state.trial.remaining
	return Math.min(100, Math.max(0, Math.round((used / state.trial.granted) * 100)))
}

const usagePayload = () => ({
	plan: "free",
	windows: {
		five_hour: {
			used_usd: state.usedUsd,
			limit_usd: 0.03,
			remaining_usd: Math.max(0, 0.03 - state.usedUsd),
			reset_at: new Date(Date.now() + 5 * 3600_000).toISOString(),
			requests: state.requests,
			percent: percent(),
		},
		monthly: {
			used_usd: state.usedUsd,
			limit_usd: 0.06,
			remaining_usd: Math.max(0, 0.06 - state.usedUsd),
			reset_at: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
			requests: state.requests,
			percent: percent(),
		},
	},
	topup: { balance_usd: 0, purchased_usd: 0, used_usd: 0 },
	windows_enabled: ["five_hour", "monthly"],
	trial: trialPayload(),
})

function issueTokens() {
	const accessToken = `access_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
	const refreshToken = `refresh_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
	state.accessTokens.add(accessToken)
	state.refreshTokens.add(refreshToken)
	return {
		access_token: accessToken,
		refresh_token: refreshToken,
		expires_in: 900,
		refresh_expires_at: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
		device: state.device,
		user: { id: state.user.id, email: state.user.email, name: state.user.name },
		plan: "free",
	}
}

function send(res, status, body) {
	const payload = body === undefined ? "" : JSON.stringify(body)
	res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) })
	res.end(payload)
}

function fail(res, status, code, message) {
	send(res, status, { error: { code, message } })
}

function sse(res, text) {
	res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" })
	const pieces = text.match(/.{1,24}/gs) ?? [text]
	for (const piece of pieces) {
		res.write(`data: ${JSON.stringify({ id: "chatcmpl-mock", choices: [{ index: 0, delta: { content: piece } }] })}\n\n`)
	}
	res.write(
		`data: ${JSON.stringify({
			id: "chatcmpl-mock",
			choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
			usage: { prompt_tokens: 120, completion_tokens: 24, total_tokens: 144 },
		})}\n\n`,
	)
	res.write("data: [DONE]\n\n")
	res.end()
}

async function readJson(req) {
	const chunks = []
	for await (const chunk of req) chunks.push(chunk)
	const raw = Buffer.concat(chunks).toString("utf8")
	if (!raw) return {}
	try {
		return JSON.parse(raw)
	} catch {
		return {}
	}
}


const server = createServer(async (req, res) => {
	const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`)
	const path = url.pathname
	const method = req.method ?? "GET"
	console.log(`[mock-cloud] ${method} ${path}`)

	if (path === "/__reset") {
		state = freshState()
		return send(res, 200, { ok: true })
	}
	if (path === "/__state") {
		return send(res, 200, { plan: "free", requests: state.requests, trial: trialPayload() })
	}
	if (path === "/__config" && method === "POST") {
		// Runtime knobs so a smoke test can flip the refusal scenarios without a
		// second server: { githubAgeDays?: number, trialEnabled?: boolean, credits?: number }.
		const body = await readJson(req)
		if (typeof body.githubAgeDays === "number") state.user.githubAgeDays = body.githubAgeDays
		if (typeof body.trialEnabled === "boolean") state.trial.enabled = body.trialEnabled
		if (typeof body.credits === "number") {
			state.trial.granted = body.credits
			state.trial.remaining = body.credits
		}
		return send(res, 200, { ok: true })
	}

	// ---- device auth ------------------------------------------------------
	if (path === "/api/auth/device/code" && method === "POST") {
		state.deviceCode = "device-code-mock"
		return send(res, 200, {
			device_code: state.deviceCode,
			user_code: "MOCK-1234",
			verification_uri: `http://127.0.0.1:${PORT}/device`,
			verification_uri_complete: `http://127.0.0.1:${PORT}/device?code=MOCK-1234`,
			expires_in: 600,
			interval: 1,
		})
	}
	if (path === "/api/auth/device/token" && method === "POST") {
		const body = await readJson(req)
		if (body.device_code !== state.deviceCode) {
			return fail(res, 400, "invalid_grant", "Unknown device code")
		}
		const session = `session_${Date.now()}`
		state.sessions.add(session)
		return send(res, 200, { access_token: session, token_type: "bearer" })
	}
	if (path === "/v1/auth/exchange" && method === "POST") {
		const body = await readJson(req)
		if (!state.sessions.has(String(body.session_token))) {
			return fail(res, 401, "invalid_session", "Session expired")
		}
		return send(res, 200, issueTokens())
	}
	if (path === "/v1/auth/refresh" && method === "POST") {
		const body = await readJson(req)
		if (!state.refreshTokens.has(String(body.refresh_token))) {
			return fail(res, 401, "invalid_refresh_token", "Refresh token was already rotated")
		}
		state.refreshTokens.delete(String(body.refresh_token))
		return send(res, 200, issueTokens())
	}
	if (path === "/v1/auth/logout" && method === "POST") {
		const body = await readJson(req)
		state.refreshTokens.delete(String(body.refresh_token))
		return send(res, 200, { ok: true })
	}


	// ---- signed-in API ----------------------------------------------------
	const token = String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, "")
	const authorized = state.accessTokens.has(token)
	const requireAuth = () => {
		if (!authorized) {
			fail(res, 401, "unauthorized", "Missing or expired access token")
			return false
		}
		return true
	}

	if (path === "/v1/me" && method === "GET") {
		if (!requireAuth()) return
		return send(res, 200, {
			user: { id: state.user.id, email: state.user.email, name: state.user.name },
			plan: "free",
			device: state.device,
			via: "github",
			context_cap_tokens: CONTEXT_CAP,
			limits: { devices: 1, concurrency: 1, context_cap_tokens: CONTEXT_CAP, manual_override: false },
			trial: trialPayload(),
		})
	}
	if (path === "/v1/me/usage" && method === "GET") {
		if (!requireAuth()) return
		return send(res, 200, usagePayload())
	}

	if (path === "/v1/trial/claim" && method === "POST") {
		if (!requireAuth()) return
		if (!state.trial.enabled) {
			return send(res, 200, { granted: false, alreadyClaimed: false, reason: "trial_disabled" })
		}
		if (state.user.githubAgeDays < 30) {
			return fail(res, 403, "github_too_new", "The linked GitHub account must be at least 30 days old")
		}
		if (state.trial.claimed) {
			return send(res, 200, {
				granted: false,
				alreadyClaimed: true,
				credits: state.trial.granted,
				remainingCredits: state.trial.remaining,
				contextCapTokens: CONTEXT_CAP,
				mode: "auto",
				dailyRemainingUsd: state.trial.dailyRemainingUsd,
			})
		}
		state.trial.claimed = true
		state.trial.claimedAt = new Date().toISOString()
		state.trial.remaining = state.trial.granted
		return send(res, 200, {
			granted: true,
			alreadyClaimed: false,
			credits: state.trial.granted,
			remainingCredits: state.trial.remaining,
			contextCapTokens: CONTEXT_CAP,
			mode: "auto",
			dailyRemainingUsd: state.trial.dailyRemainingUsd,
		})
	}

	if (path === "/v1/plans" && method === "GET") {
		return send(res, 200, {
			plans: [
				{ id: "free", label: "Free", priceUsd: 0, currency: "USD", modes: ["auto"], devices: 1, concurrency: 1, contextCapTokens: CONTEXT_CAP },
				{ id: "pro", label: "Pro", priceUsd: 7.99, currency: "USD", modes: ["auto", "deep"], manualOverride: true, devices: 1, concurrency: 1, contextCapTokens: 160_000 },
			],
		})
	}
	if (path === "/v1/models" && method === "GET") {
		if (!requireAuth()) return
		return send(res, 200, { plan: "free", contextCapTokens: CONTEXT_CAP, manualModels: [] })
	}
	if (path === "/v1/billing/checkout" && method === "POST") {
		if (!requireAuth()) return
		return send(res, 200, { checkout_url: `http://127.0.0.1:${PORT}/checkout` })
	}
	if (path === "/v1/billing/portal" && method === "POST") {
		if (!requireAuth()) return
		return send(res, 200, { portal_url: `http://127.0.0.1:${PORT}/portal` })
	}

	// ---- AI-AUTO chat (OpenAI-compatible SSE) -----------------------------
	if ((path === "/v1/chat/completions" || path === "/chat/completions") && method === "POST") {
		if (!authorized) {
			return fail(res, 401, "unauthorized", "Missing or expired access token")
		}
		const body = await readJson(req)
		if (state.trial.enabled && state.trial.claimed && state.trial.remaining <= 0) {
			return fail(res, 402, "QUOTA_EXCEEDED", "Free trial credits are used up")
		}
		if (state.trial.claimed && state.trial.remaining > 0) {
			state.trial.remaining -= 1
			state.usedUsd = Number((state.usedUsd + CREDIT_USD).toFixed(4))
		}
		state.requests += 1
		const model = String(body.model ?? "vdev-auto")
		if (body.stream === false) {
			return send(res, 200, {
				id: "chatcmpl-mock",
				object: "chat.completion",
				model,
				choices: [
					{
						index: 0,
						message: { role: "assistant", content: "Hello from the local Cloud mock." },
						finish_reason: "stop",
					},
				],
				usage: { prompt_tokens: 120, completion_tokens: 24, total_tokens: 144 },
			})
		}
		return sse(res, `Hello from the local Cloud mock (${model}).`)
	}

	fail(res, 404, "not_found", `No mock route for ${method} ${path}`)
})

server.listen(PORT, "127.0.0.1", () => {
	console.log(`[mock-cloud] listening on http://127.0.0.1:${PORT}`)
	console.log(`[mock-cloud] trial enabled=${TRIAL_ENABLED} credits=${TRIAL_CREDITS} githubAgeDays=${GITHUB_AGE_DAYS}`)
	console.log(`[mock-cloud] export VDEVAI_CLOUD_BASE_URL=http://127.0.0.1:${PORT}`)
})

