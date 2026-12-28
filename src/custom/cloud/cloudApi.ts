/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { CLOUD } from "@/custom/brand"

export type CloudPlanId = "free" | "pro"

export type CloudRoutingMode = "auto" | "deep"

/**
 * Maps persisted or cached plan ids to the current catalog. Starter and Max
 * were retired; old profiles keep Pro entitlements until the server refreshes.
 */
export function normalizeCloudPlanId(value: unknown): CloudPlanId {
	const plan = typeof value === "string" ? value.trim().toLowerCase() : ""
	return plan === "pro" || plan === "starter" || plan === "max" ? "pro" : "free"
}

/**
 * Mirrors the server plan catalog so the extension can size Cline's compaction
 * window before the first /v1/me response. The server remains authoritative;
 * this only prevents the provider from advertising a 1M window on a 160k plan.
 */
export const PLAN_CONTEXT_CAPS: Record<CloudPlanId, number> = {
	free: 0,
	pro: 160_000,
}

/**
 * The body model is what the server resolves. Aliases are per-request, so the
 * selected routing mode must be sent instead of a fixed `vdev-auto`.
 * Manual ids are catalog ids (e.g. `ds-pro`), never upstream OpenRouter ids.
 * The premium picker is DEEP-only; AUTO always uses the alias.
 */
export function cloudModelId(routingMode: string, manualModel?: string | null): string {
	const manual = (manualModel ?? "").trim()
	if (routingMode === "deep" && manual) {
		return `vdev/manual:${manual}`
	}
	return routingMode === "deep" ? "vdev-deep" : "vdev-auto"
}

export interface CloudUsageWindowView {
	usedUsd: number
	limitUsd: number
	remainingUsd: number
	resetAt: string
	requests: number
	percent: number
	/** False for the deprecated weekly field. */
	enabled?: boolean
	estimatedHoursRemaining?: number
}

export interface CloudTrialView {
	enabled: boolean
	claimed: boolean
	grantedCredits: number
	remainingCredits: number
	grantedUsd: number
	usedUsd: number
	remainingUsd: number
	dailyCapUsd: number
	dailyRemainingUsd: number
	contextCapTokens: number
	mode: string
	claimedAt?: string
}

export interface CloudUsageView {
	plan: string
	fiveHour: CloudUsageWindowView
	/** Deprecated in Option 3; present only for older APIs. */
	weekly?: CloudUsageWindowView
	monthly: CloudUsageWindowView
	topupBalanceUsd: number
	topupPurchasedUsd: number
	topupUsedUsd: number
	windowsEnabled?: string[]
	/** One-time free-trial ledger (AUTO only). */
	trial?: CloudTrialView
}

export interface CloudClaimTrialResult {
	granted: boolean
	alreadyClaimed: boolean
	credits: number
	remainingCredits: number
	contextCapTokens: number
	mode: string
	dailyRemainingUsd: number
	reason?: string
}

export interface CloudMeView {
	user: { id: string; email: string; name: string }
	plan: CloudPlanId
	device: { id: string } | null
	via?: string
	contextCapTokens: number
	topupBalanceUsd?: number
	limits?: {
		devices: number
		concurrency: number
		contextCapTokens: number
		manualOverride: boolean
	}
	trial?: CloudTrialView
}

export interface CloudPlanView {
	id: string
	label: string
	priceUsd: number
	currency: string
	modes: string[]
	manualOverride: boolean
	devices: number
	concurrency: number
	contextCapTokens: number
	usage?: {
		fiveHourUsd: number
		monthlyUsd: number
		estimatedHours: { fiveHour: number; monthly: number }
		estimatedHoursDeep?: { fiveHour: number; monthly: number }
	}
}

export interface CloudManualModelView {
	id: string
	label: string
	quality: string
}

/**
 * The server catalog is authoritative for manual (DEEP) model ids. A persisted
 * selection the server no longer advertises — retired, renamed, or never valid,
 * e.g. a hardcoded frontier id that crept into the picker — would make every
 * request fail with 400 UNKNOWN_MODEL. Returns true when the id must be dropped
 * so routing falls back to the DEEP alias.
 */
export function isUnknownManualModel(selected: string | null | undefined, catalog: CloudManualModelView[]): boolean {
	const id = (selected ?? "").trim()
	if (!id) {
		return false
	}
	return !catalog.some((model) => model.id === id)
}

export interface CloudModelsView {
	plan: string
	contextCapTokens: number
	manualModels: CloudManualModelView[]
}

export interface DeviceChallengeView {
	deviceCode: string
	userCode: string
	verificationUri: string
	verificationUriComplete: string
	expiresIn: number
	interval: number
}

export interface CloudTokensView {
	accessToken: string
	refreshToken: string
	expiresIn: number
	refreshExpiresAt: string
	device: { id: string; name: string }
	user: { id: string; email: string; name: string }
	plan: CloudPlanId
}

export class CloudApiError extends Error {
	public readonly code: string
	public readonly status: number
	public readonly details?: unknown

	constructor(code: string, status: number, message: string, details?: unknown) {
		super(message)
		this.name = "CloudApiError"
		this.code = code
		this.status = status
		this.details = details
	}
}

interface CloudApiOptions {
	baseUrl: string
	fetchImpl?: typeof fetch
}

/**
 * Thin client for api.vdevai.com. No vscode imports, so it is easy to reason
 * about and test; the manager owns storage and lifecycle.
 */
export class CloudApi {
	private readonly baseUrl: string
	private readonly fetchImpl: typeof fetch

	constructor(options: CloudApiOptions) {
		this.baseUrl = options.baseUrl.replace(/\/$/, "")
		this.fetchImpl = options.fetchImpl ?? fetch
	}

	async startDeviceLogin(): Promise<DeviceChallengeView> {
		const json = await this.request<any>("/api/auth/device/code", {
			method: "POST",
			body: JSON.stringify({ client_id: CLOUD.clientId }),
		})
		return {
			deviceCode: String(json.device_code ?? ""),
			userCode: String(json.user_code ?? ""),
			verificationUri: String(json.verification_uri ?? ""),
			verificationUriComplete: String(json.verification_uri_complete ?? json.verification_uri ?? ""),
			expiresIn: Number(json.expires_in ?? 0),
			interval: Number(json.interval ?? 5),
		}
	}

	async pollDeviceToken(
		deviceCode: string,
	): Promise<{ status: "pending"; interval?: number } | { status: "approved"; sessionToken: string }> {
		try {
			const json = await this.request<any>("/api/auth/device/token", {
				method: "POST",
				body: JSON.stringify({
					grant_type: "urn:ietf:params:oauth:grant-type:device_code",
					device_code: deviceCode,
					client_id: CLOUD.clientId,
				}),
			})
			const sessionToken = json.access_token ?? json.session?.token ?? json.token
			if (!sessionToken) {
				throw new CloudApiError("INVALID_DEVICE_TOKEN", 500, "Device token response was missing a token")
			}
			return { status: "approved", sessionToken: String(sessionToken) }
		} catch (error) {
			if (error instanceof CloudApiError) {
				if (error.code === "authorization_pending" || error.code === "slow_down") {
					return { status: "pending" }
				}
			}
			throw error
		}
	}

	async exchange(input: { sessionToken: string; deviceId: string; deviceName: string; os: string }): Promise<CloudTokensView> {
		const json = await this.request<any>("/v1/auth/exchange", {
			method: "POST",
			body: JSON.stringify({
				session_token: input.sessionToken,
				device_id: input.deviceId,
				device_name: input.deviceName,
				os: input.os,
			}),
		})
		return mapTokens(json)
	}

	async refresh(refreshToken: string, deviceId: string): Promise<CloudTokensView> {
		const json = await this.request<any>("/v1/auth/refresh", {
			method: "POST",
			body: JSON.stringify({ refresh_token: refreshToken, device_id: deviceId }),
		})
		return mapTokens(json)
	}

	async logout(refreshToken: string): Promise<void> {
		await this.request("/v1/auth/logout", {
			method: "POST",
			body: JSON.stringify({ refresh_token: refreshToken }),
		})
	}

	async getMe(accessToken: string): Promise<CloudMeView> {
		const json = await this.request<any>("/v1/me", { method: "GET" }, accessToken)
		return {
			user: {
				id: String(json.user?.id ?? ""),
				email: String(json.user?.email ?? ""),
				name: String(json.user?.name ?? ""),
			},
			plan: normalizeCloudPlanId(json.plan),
			device: json.device?.id ? { id: String(json.device.id) } : null,
			via: json.via ? String(json.via) : undefined,
			contextCapTokens: Number(json.context_cap_tokens ?? json.limits?.context_cap_tokens ?? 0),
			topupBalanceUsd: Number(json.topup_balance_usd ?? 0),
			limits: json.limits
				? {
						devices: Number(json.limits.devices ?? 0),
						concurrency: Number(json.limits.concurrency ?? 0),
						contextCapTokens: Number(json.limits.context_cap_tokens ?? json.context_cap_tokens ?? 0),
						manualOverride: Boolean(json.limits.manual_override),
					}
				: undefined,
			trial: mapTrial(json.trial),
		}
	}

	async getUsage(accessToken: string): Promise<CloudUsageView> {
		const json = await this.request<any>("/v1/me/usage", { method: "GET" }, accessToken)
		return {
			plan: String(json.plan ?? "free"),
			fiveHour: mapWindow(json.windows?.five_hour),
			weekly: json.windows?.weekly ? mapWindow(json.windows.weekly) : undefined,
			monthly: mapWindow(json.windows?.monthly),
			topupBalanceUsd: Number(json.topup?.balance_usd ?? 0),
			topupPurchasedUsd: Number(json.topup?.purchased_usd ?? 0),
			topupUsedUsd: Number(json.topup?.used_usd ?? 0),
			windowsEnabled: Array.isArray(json.windows_enabled) ? json.windows_enabled.map(String) : ["five_hour", "monthly"],
			trial: mapTrial(json.trial),
		}
	}

	/** Claims the one-time GitHub-gated trial grant for the signed-in account. */
	async claimTrial(accessToken: string, deviceId?: string): Promise<CloudClaimTrialResult> {
		const json = await this.request<any>(
			"/v1/trial/claim",
			{ method: "POST", body: JSON.stringify(deviceId ? { device_id: deviceId } : {}) },
			accessToken,
		)
		// The claim endpoint answers in camelCase today; older deployments used
		// snake_case. Read both so a field rename can never silently look like
		// "claimed 0 credits".
		const camel = (name: string, snake: string): unknown => json[name] ?? json[snake]
		return {
			granted: Boolean(json.granted),
			alreadyClaimed: Boolean(camel("alreadyClaimed", "already_claimed")),
			credits: Number(json.credits ?? 0),
			remainingCredits: Number(camel("remainingCredits", "remaining_credits") ?? 0),
			contextCapTokens: Number(camel("contextCapTokens", "context_cap_tokens") ?? 0),
			mode: String(json.mode ?? "auto"),
			dailyRemainingUsd: Number(camel("dailyRemainingUsd", "daily_remaining_usd") ?? 0),
			...(json.reason ? { reason: String(json.reason) } : {}),
		}
	}

	async createCheckout(accessToken: string, plan: string): Promise<{ checkoutUrl: string }> {
		const json = await this.request<any>(
			"/v1/billing/checkout",
			{ method: "POST", body: JSON.stringify({ plan }) },
			accessToken,
		)
		return { checkoutUrl: String(json.checkout_url ?? "") }
	}

	async createPortal(accessToken: string): Promise<{ portalUrl: string }> {
		const json = await this.request<any>("/v1/billing/portal", { method: "POST" }, accessToken)
		return { portalUrl: String(json.portal_url ?? "") }
	}

	async getPlans(): Promise<CloudPlanView[]> {
		const json = await this.request<any>("/v1/plans", { method: "GET" })
		const plans = Array.isArray(json.plans) ? json.plans : []
		return plans.map((plan: any) => ({
			id: String(plan.id ?? ""),
			label: String(plan.label ?? ""),
			priceUsd: Number(plan.priceUsd ?? 0),
			currency: String(plan.currency ?? "USD"),
			modes: Array.isArray(plan.modes) ? plan.modes.map(String) : [],
			manualOverride: Boolean(plan.manualOverride),
			devices: Number(plan.devices ?? 0),
			concurrency: Number(plan.concurrency ?? 0),
			contextCapTokens: Number(plan.contextCapTokens ?? 0),
			usage: plan.usage
				? {
						fiveHourUsd: Number(plan.usage.fiveHourUsd ?? 0),
						monthlyUsd: Number(plan.usage.monthlyUsd ?? 0),
						estimatedHours: {
							fiveHour: Number(plan.usage.estimatedHours?.fiveHour ?? 0),
							monthly: Number(plan.usage.estimatedHours?.monthly ?? 0),
						},
						...(plan.usage.estimatedHoursDeep
							? {
									estimatedHoursDeep: {
										fiveHour: Number(plan.usage.estimatedHoursDeep.fiveHour ?? 0),
										monthly: Number(plan.usage.estimatedHoursDeep.monthly ?? 0),
									},
								}
							: {}),
					}
				: undefined,
		}))
	}

	async getModels(accessToken: string): Promise<CloudModelsView> {
		const json = await this.request<any>("/v1/models", { method: "GET" }, accessToken)
		const manual = Array.isArray(json.manualModels) ? json.manualModels : []
		return {
			plan: String(json.plan ?? "free"),
			contextCapTokens: Number(json.contextCapTokens ?? json.limits?.contextCapTokens ?? 0),
			manualModels: manual.map((model: any) => ({
				id: String(model.id ?? ""),
				label: String(model.label ?? model.id ?? ""),
				quality: String(model.quality ?? ""),
			})),
		}
	}

	private async request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
			...(token ? { Authorization: `Bearer ${token}` } : {}),
		}

		const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
			...init,
			headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
			signal: AbortSignal.timeout(20_000),
		})

		const text = await response.text()
		let json: any = {}
		if (text) {
			try {
				json = JSON.parse(text)
			} catch {
				json = {}
			}
		}

		if (!response.ok) {
			const error = json?.error
			const code = typeof error === "string" ? error : (error?.code ?? `HTTP_${response.status}`)
			const message = error?.message ?? json?.error_description ?? json?.message ?? text.slice(0, 300) ?? "Request failed"
			throw new CloudApiError(String(code), response.status, String(message), error?.details ?? error)
		}

		return json as T
	}
}

function mapTokens(json: any): CloudTokensView {
	return {
		accessToken: String(json.access_token ?? ""),
		refreshToken: String(json.refresh_token ?? ""),
		expiresIn: Number(json.expires_in ?? 0),
		refreshExpiresAt: String(json.refresh_expires_at ?? ""),
		device: { id: String(json.device?.id ?? ""), name: String(json.device?.name ?? "") },
		user: {
			id: String(json.user?.id ?? ""),
			email: String(json.user?.email ?? ""),
			name: String(json.user?.name ?? ""),
		},
		plan: normalizeCloudPlanId(json.plan),
	}
}

function mapWindow(window: any): CloudUsageWindowView {
	return {
		usedUsd: Number(window?.used_usd ?? 0),
		limitUsd: Number(window?.limit_usd ?? 0),
		remainingUsd: Number(window?.remaining_usd ?? 0),
		resetAt: String(window?.reset_at ?? ""),
		requests: Number(window?.requests ?? 0),
		percent: Number(window?.percent ?? 0),
		enabled: window?.enabled !== false,
		estimatedHoursRemaining: Number(window?.estimated_hours_remaining ?? 0),
	}
}

/**
 * Maps the trial ledger from `/v1/me` or `/v1/me/usage`.
 *
 * Both shapes are accepted: the API has shipped `granted_credits`-style keys and
 * camelCase keys. Reading only one shape made a granted trial render as
 * "0 / 0 Credits" (or look exhausted), which is indistinguishable from a missing
 * grant — so never narrow this back to a single casing.
 */
export function mapTrial(json: any): CloudTrialView | undefined {
	if (!json || typeof json !== "object") {
		return undefined
	}
	const num = (snake: string, camel: string): number => Number(json[snake] ?? json[camel] ?? 0)
	const claimedAt = json.claimed_at ?? json.claimedAt
	return {
		enabled: Boolean(json.enabled),
		claimed: Boolean(json.claimed),
		grantedCredits: num("granted_credits", "grantedCredits"),
		remainingCredits: num("remaining_credits", "remainingCredits"),
		grantedUsd: num("granted_usd", "grantedUsd"),
		usedUsd: num("used_usd", "usedUsd"),
		remainingUsd: num("remaining_usd", "remainingUsd"),
		dailyCapUsd: num("daily_cap_usd", "dailyCapUsd"),
		dailyRemainingUsd: num("daily_remaining_usd", "dailyRemainingUsd"),
		contextCapTokens: num("context_cap_tokens", "contextCapTokens"),
		mode: String(json.mode ?? "auto"),
		...(claimedAt ? { claimedAt: String(claimedAt) } : {}),
	}
}

/**
 * Human-readable explanation for a trial claim that the server refused, so the
 * Plan & Usage screen can say *why* there are no credits instead of silently
 * rendering a 0 balance.
 */
export function describeTrialRefusal(reason?: string): string {
	const code = (reason ?? "").trim().toLowerCase()
	switch (code) {
		case "":
			return "The free trial credits were not granted for this account. Try signing in again, or keep using your own keys."
		case "github_not_linked":
		case "github_required":
		case "no_github":
			return "Link a GitHub account to claim the 10 free trial credits."
		case "github_too_new":
		case "account_too_new":
		case "github_account_too_young":
			return "Free trial credits need a GitHub account at least 30 days old."
		case "already_claimed":
			return "The 10 free trial credits were already claimed on this account."
		case "velocity":
		case "velocity_limit":
		case "rate_limited":
			return "The free trial credits could not be claimed right now (too many requests). Try again in a few minutes."
		case "trial_disabled":
			return "The free trial is not available right now. Your own keys keep working."
		default:
			return `The free trial credits were not granted (${reason}).`
	}
}
