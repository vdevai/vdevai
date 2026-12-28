/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { randomUUID } from "node:crypto"
import { hostname } from "node:os"
import { StateManager } from "@core/storage/StateManager"
import * as vscode from "vscode"
import { CLOUD, resolveCloudBaseUrl } from "@/custom/brand"
import { reportInstallOnSignIn } from "@/services/install/InstallReportService"
import { Logger } from "@/shared/services/Logger"
import {
	CloudApi,
	CloudApiError,
	type CloudManualModelView,
	type CloudPlanId,
	type CloudPlanView,
	type CloudRoutingMode,
	type CloudTokensView,
	type CloudTrialView,
	type CloudUsageView,
	type DeviceChallengeView,
	describeTrialRefusal,
	isUnknownManualModel,
	normalizeCloudPlanId,
	PLAN_CONTEXT_CAPS,
} from "./cloudApi"

export interface CloudStateView {
	signedIn: boolean
	email?: string
	name?: string
	plan: CloudPlanId
	routingMode: CloudRoutingMode
	usage?: CloudUsageView
	trial?: CloudTrialView
	manualModel?: string
	manualModels?: CloudManualModelView[]
	error?: string
	login?: DeviceChallengeView
}

interface CachedProfile {
	email?: string
	name?: string
	plan?: CloudPlanId
	userId?: string
}

/**
 * Owns the extension's cloud session. Mirrors LicenseManager's singleton shape:
 * refresh token + installation id in SecretStorage, profile in globalState,
 * access token only in memory.
 */
export class CloudAuthManager {
	private static instance: CloudAuthManager | undefined

	private readonly api: CloudApi
	private refreshToken?: string
	/**
	 * In-flight refresh, shared by every caller. Rotating a refresh token is
	 * destructive — the server revokes the whole family if the same token is
	 * presented twice — so concurrent refreshes must be coalesced.
	 */
	private refreshInFlight?: Promise<CloudTokensView>
	private deviceId?: string
	private serverDeviceId?: string
	private accessToken?: string
	private accessExpiresAt = 0
	private profile?: CachedProfile
	private usage?: CloudUsageView
	private trial?: CloudTrialView
	private contextCapTokens = 0
	private manualModels: CloudManualModelView[] = []
	private lastModelsFetchAt = 0
	private pendingLogin?: DeviceChallengeView
	private lastError?: string
	/**
	 * Why the one-time trial grant was refused. Kept separate from `lastError`
	 * because a successful `/v1/me` refresh would otherwise clear it, leaving the
	 * user with a silent 0-credit balance and no explanation.
	 */
	private claimError?: string
	private lastStateFetchAt = 0

	private constructor(private readonly context: vscode.ExtensionContext) {
		this.api = new CloudApi({ baseUrl: resolveCloudBaseUrl() })
	}

	public static get(context?: vscode.ExtensionContext): CloudAuthManager {
		if (!CloudAuthManager.instance) {
			if (!context) {
				throw new Error("CloudAuthManager.get() requires the ExtensionContext on first call")
			}
			CloudAuthManager.instance = new CloudAuthManager(context)
		}
		return CloudAuthManager.instance
	}

	public static peek(): CloudAuthManager | undefined {
		return CloudAuthManager.instance
	}

	/** Reads secrets/globalState only. Never performs network I/O. */
	public async initialize(): Promise<void> {
		try {
			this.refreshToken = await this.context.secrets.get(CLOUD.refreshSecretKey)
			this.deviceId = await this.context.secrets.get(CLOUD.deviceIdSecretKey)
			if (!this.deviceId) {
				this.deviceId = randomUUID()
				await this.context.secrets.store(CLOUD.deviceIdSecretKey, this.deviceId)
			}
			this.serverDeviceId = this.context.globalState.get<string>(CLOUD.serverDeviceStateKey)
			this.profile = this.context.globalState.get<CachedProfile>(CLOUD.profileStateKey)
			// If this install already belongs to a signed-in account (persisted
			// from a prior session), stamp the install row now — the report fired
			// from initialize() may not have been able to resolve the id (manager
			// not up yet) and would otherwise leave the row anonymous.
			void reportInstallOnSignIn(this.profile?.userId)
		} catch (error) {
			Logger.warn("[VdevAI Cloud] Failed to initialize CloudAuthManager", error)
		}
	}

	public getBaseUrl(): string {
		return resolveCloudBaseUrl()
	}

	public getRoutingMode(): CloudRoutingMode {
		try {
			const mode = StateManager.get().getGlobalSettingsKey("cloudRoutingMode")
			return mode === "deep" ? "deep" : "auto"
		} catch {
			return "auto"
		}
	}

	/**
	 * Persisted account id for the current cloud session, or undefined when
	 * signed out. Reads the cached profile (no network) so the install report can
	 * attribute an installation without triggering a `/v1/me` fetch.
	 */
	public getUserId(): string | undefined {
		const uid = this.profile?.userId?.trim()
		return uid || undefined
	}

	/** Plan context cap used to size Cline's compaction window. */
	public getContextCapTokens(): number {
		return this.contextCapTokens || PLAN_CONTEXT_CAPS[normalizeCloudPlanId(this.profile?.plan)]
	}

	public async setRoutingMode(mode: string): Promise<CloudStateView> {
		const normalized: CloudRoutingMode = mode === "deep" ? "deep" : "auto"
		try {
			StateManager.get().setGlobalState("cloudRoutingMode", normalized)
			// Choosing an alias is an explicit opt-out of a manual model override.
			StateManager.get().setGlobalState("cloudManualModel", "")
		} catch (error) {
			Logger.warn("[VdevAI Cloud] Failed to persist routing mode", error)
		}
		// Entering DEEP should fetch the premium allowlist immediately; the
		// regular state cache would otherwise leave the picker empty until the
		// next poll.
		return this.getState({ force: normalized === "deep" })
	}

	/** Manual model id (catalog id such as `ds-pro`), or "" for alias routing. */
	public getManualModel(): string {
		try {
			return StateManager.get().getGlobalSettingsKey("cloudManualModel") ?? ""
		} catch {
			return ""
		}
	}

	public async setManualModel(modelId: string): Promise<CloudStateView> {
		try {
			StateManager.get().setGlobalState("cloudManualModel", modelId.trim())
		} catch (error) {
			Logger.warn("[VdevAI Cloud] Failed to persist manual model", error)
		}
		return this.getState({ force: false })
	}

	private clearManualModel(): void {
		try {
			StateManager.get().setGlobalState("cloudManualModel", "")
		} catch {
			/* best effort */
		}
	}

	public async startDeviceLogin(): Promise<DeviceChallengeView> {
		this.lastError = undefined
		const challenge = await this.api.startDeviceLogin()
		this.pendingLogin = challenge
		const target = challenge.verificationUriComplete || challenge.verificationUri
		if (target) {
			try {
				await vscode.env.openExternal(vscode.Uri.parse(target))
			} catch (error) {
				Logger.warn("[VdevAI Cloud] Could not open the browser for device login", error)
			}
		}
		return challenge
	}

	public async pollDeviceLogin(deviceCode: string): Promise<CloudStateView> {
		try {
			const result = await this.api.pollDeviceToken(deviceCode)
			if (result.status === "pending") {
				return this.getState({ force: false })
			}

			const deviceId = this.deviceId ?? randomUUID()
			this.deviceId = deviceId
			await this.context.secrets.store(CLOUD.deviceIdSecretKey, deviceId)

			const tokens = await this.api.exchange({
				sessionToken: result.sessionToken,
				deviceId,
				deviceName: hostname(),
				os: `${process.platform} ${process.arch}`,
			})
			await this.storeTokens(tokens)
			this.pendingLogin = undefined
			// Claim the one-time GitHub-gated trial grant (idempotent). A failure
			// (no GitHub link, account too new, velocity) is surfaced via state.
			await this.claimTrial().catch((error) => {
				Logger.warn("[VdevAI Cloud] Trial claim failed", error)
			})
			this.usage = await this.api.getUsage(this.accessToken!).catch(() => undefined)
			this.trial = this.usage?.trial ?? this.trial
			this.lastStateFetchAt = Date.now()
			return this.getState({ force: true })
		} catch (error) {
			this.lastError = error instanceof Error ? error.message : String(error)
			return this.getState({ force: false })
		}
	}

	/**
	 * Claim the one-time trial credits. Safe to call repeatedly: the server is
	 * idempotent and returns the existing balance with `alreadyClaimed`.
	 */
	public async claimTrial(): Promise<CloudStateView> {
		if (!(this.refreshToken || this.accessToken)) {
			return this.getState({ force: false })
		}
		try {
			const token = await this.getAccessToken()
			const result = await this.api.claimTrial(token, this.deviceId)
			// A granted (or previously granted) trial clears any earlier refusal.
			this.claimError = result.granted || result.alreadyClaimed ? undefined : describeTrialRefusal(result.reason)
			this.lastError = undefined
		} catch (error) {
			this.claimError = error instanceof Error ? error.message : String(error)
		}
		return this.getState({ force: true })
	}

	public async getAccessToken(): Promise<string> {
		if (this.accessToken && this.accessExpiresAt - Date.now() > 60_000) {
			return this.accessToken
		}
		if (!this.refreshToken || !this.serverDeviceId) {
			throw new CloudApiError("NOT_SIGNED_IN", 401, "Sign in to VdevAI Cloud in Settings → Plan & Usage")
		}

		// Single-flight. Rotating a refresh token is destructive — the server
		// revokes the whole family the moment the same token is presented twice —
		// so concurrent callers must share ONE rotation. Without this, startup
		// (usage + plans + /v1/me + chat preflight) races itself and the losers
		// trigger a spurious "reuse detected" sign-out.
		const refreshToken = this.refreshToken
		const deviceId = this.serverDeviceId
		this.refreshInFlight ??= (async () => {
			const tokens = await this.api.refresh(refreshToken, deviceId)
			await this.storeTokens(tokens)
			return tokens
		})().finally(() => {
			this.refreshInFlight = undefined
		})
		return (await this.refreshInFlight).accessToken
	}

	public async forceRefresh(): Promise<string> {
		this.accessToken = undefined
		this.accessExpiresAt = 0
		return this.getAccessToken()
	}

	/**
	 * Re-reads the account when the user comes back to the editor — the natural
	 * moment after a browser checkout. Throttled so toggling windows cannot spam
	 * `/v1/me`. Returns true when a refresh actually ran.
	 */
	public async refreshIfStale(maxAgeMs = 20_000): Promise<boolean> {
		if (!(this.refreshToken || this.accessToken)) {
			return false
		}
		if (Date.now() - this.lastStateFetchAt < maxAgeMs) {
			return false
		}
		await this.getState({ force: true })
		return true
	}

	public async signOut(): Promise<CloudStateView> {
		const refresh = this.refreshToken
		this.pendingLogin = undefined
		this.lastError = undefined
		await this.clearAuth()
		if (refresh) {
			try {
				await this.api.logout(refresh)
			} catch {
				/* best effort; local state is already cleared */
			}
		}
		return this.getState({ force: false })
	}

	public async getPlans(): Promise<CloudPlanView[]> {
		return this.api.getPlans()
	}

	public async createCheckout(plan: string): Promise<{ checkoutUrl: string }> {
		const token = await this.getAccessToken()
		return this.api.createCheckout(token, plan)
	}

	public async createPortal(): Promise<{ portalUrl: string }> {
		const token = await this.getAccessToken()
		return this.api.createPortal(token)
	}

	public async getState(options: { force?: boolean } = {}): Promise<CloudStateView> {
		const routingMode = this.getRoutingMode()

		if ((this.refreshToken || this.accessToken) && (options.force || Date.now() - this.lastStateFetchAt > 10_000)) {
			try {
				const token = await this.getAccessToken()
				const me = await this.api.getMe(token)
				const plan = normalizeCloudPlanId(me.plan)
				this.profile = {
					email: me.user.email,
					name: me.user.name,
					plan,
					userId: me.user.id,
				}
				this.contextCapTokens = me.contextCapTokens || PLAN_CONTEXT_CAPS[plan] || 0
				this.usage = await this.api.getUsage(token)
				this.trial = me.trial ?? this.usage?.trial ?? this.trial
				const manualAllowed = me.limits?.manualOverride ?? plan !== "free"
				if (manualAllowed && routingMode === "deep") {
					// The DEEP premium picker is server-authoritative: it renders the
					// internal catalog ids the server advertises in `GET /v1/models`
					// (`MANUAL_MODELS.pro`), sent verbatim as `vdev/manual:<id>`. The
					// upstream OpenRouter slug is resolved server-side, so the client
					// never has to know it. A persisted selection the server no longer
					// advertises (retired/renamed) would fail every request with 400
					// UNKNOWN_MODEL, so drop it and fall back to `vdev-deep`.
					const models = await this.api.getModels(token)
					this.manualModels = models.manualModels
					const selected = this.getManualModel()
					if (isUnknownManualModel(selected, this.manualModels)) {
						Logger.warn(`[VdevAI Cloud] Clearing unknown manual model "${selected}" — not in the server catalog`)
						this.clearManualModel()
					}
				} else {
					this.manualModels = []
					if (this.getManualModel()) {
						this.clearManualModel()
					}
				}
				this.lastStateFetchAt = Date.now()
				this.lastError = undefined
				await this.context.globalState.update(CLOUD.profileStateKey, this.profile)
				// The install row may still be anonymous if the extension launched
				// before sign-in (or before this session's first /v1/me). Stamp it
				// with the account id now; idempotent, sends only on change.
				void reportInstallOnSignIn(this.profile.userId)
			} catch (error) {
				this.lastError = error instanceof Error ? error.message : String(error)
				if (error instanceof CloudApiError && (error.status === 401 || error.code === "NOT_SIGNED_IN")) {
					await this.clearAuth()
				}
			}
		}

		return {
			signedIn: Boolean(this.refreshToken || this.accessToken),
			email: this.profile?.email,
			name: this.profile?.name,
			plan: normalizeCloudPlanId(this.profile?.plan),
			routingMode,
			usage: this.usage,
			trial: this.trial,
			manualModel: this.getManualModel(),
			manualModels: this.manualModels,
			error: this.claimError ?? this.lastError,
			login: this.pendingLogin,
		}
	}

	public dispose(): void {
		CloudAuthManager.instance = undefined
	}

	private async storeTokens(tokens: CloudTokensView): Promise<void> {
		this.accessToken = tokens.accessToken
		this.accessExpiresAt = Date.now() + Math.max(60, tokens.expiresIn) * 1000
		this.refreshToken = tokens.refreshToken
		this.serverDeviceId = tokens.device.id
		this.profile = {
			email: tokens.user.email,
			name: tokens.user.name,
			plan: tokens.plan,
			userId: tokens.user.id,
		}
		this.contextCapTokens = PLAN_CONTEXT_CAPS[tokens.plan] ?? 0

		await this.context.secrets.store(CLOUD.refreshSecretKey, tokens.refreshToken)
		await this.context.globalState.update(CLOUD.serverDeviceStateKey, tokens.device.id)
		await this.context.globalState.update(CLOUD.profileStateKey, this.profile)
		// Attribute the existing install row to this account now that we know who
		// they are (login). The install report fires before any session exists, so
		// the row would otherwise stay anonymous for signed-in users.
		void reportInstallOnSignIn(this.profile.userId)
	}

	private async clearAuth(): Promise<void> {
		this.refreshToken = undefined
		this.accessToken = undefined
		this.accessExpiresAt = 0
		this.serverDeviceId = undefined
		this.profile = undefined
		this.usage = undefined
		this.contextCapTokens = 0
		this.manualModels = []
		this.lastModelsFetchAt = 0
		this.lastStateFetchAt = 0
		this.claimError = undefined
		this.clearManualModel()
		try {
			await this.context.secrets.delete(CLOUD.refreshSecretKey)
			await this.context.globalState.update(CLOUD.serverDeviceStateKey, undefined)
			await this.context.globalState.update(CLOUD.profileStateKey, undefined)
		} catch (error) {
			Logger.warn("[VdevAI Cloud] Failed to clear cloud credentials", error)
		}
	}
}
