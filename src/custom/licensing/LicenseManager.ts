/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { randomUUID } from "node:crypto"
import * as vscode from "vscode"
import { LICENSING, type LicenseTier } from "@/custom/brand"
import { Logger } from "@/shared/services/Logger"
import { maskSecret, sanitizeApiKey } from "./masking"
import { type LicenseClaims, verifyLicenseKey } from "./verify"

export interface LicenseState {
	tier: LicenseTier
	valid: boolean
	expiresAt?: string
	email?: string
	/** -1 means unlimited. */
	maxApiKeys: number
}

export interface StoredApiKey {
	id: string
	provider: string
	label: string
	key: string
	order: number
	/** Custom OpenAI-compatible endpoints: origin and model travel with the key. */
	baseUrl?: string
	model?: string
}

export interface ApiKeyView {
	id: string
	provider: string
	label: string
	maskedKey: string
	order: number
	baseUrl?: string
	model?: string
}

/** Masks a secret for display (re-exported for convenience). */
export { maskSecret } from "./masking"

/**
 * Two-tier license gate.
 *
 * Storage follows the brief explicitly:
 *  - the raw license key and the API key pool live in VS Code **SecretStorage**
 *    (`context.secrets`, OS keychain backed);
 *  - the verified claims are cached in **globalState** so the UI can render the
 *    tier instantly on startup without touching the keychain.
 *
 * Verification is fully offline (Ed25519); the optional hosted activation
 * endpoint is only used when the user explicitly pastes a key and the network
 * is available - a failure there never blocks local activation.
 */
export class LicenseManager {
	private static instance: LicenseManager | undefined

	private readonly onDidChangeEmitter = new vscode.EventEmitter<LicenseState>()
	readonly onDidChange = this.onDidChangeEmitter.event

	private claims: LicenseClaims | undefined
	private pool: StoredApiKey[] = []

	private constructor(private readonly context: vscode.ExtensionContext) {}

	public static get(context?: vscode.ExtensionContext): LicenseManager {
		if (!LicenseManager.instance) {
			if (!context) {
				throw new Error("LicenseManager.get() requires the ExtensionContext on first call")
			}
			LicenseManager.instance = new LicenseManager(context)
		}
		return LicenseManager.instance
	}

	public static peek(): LicenseManager | undefined {
		return LicenseManager.instance
	}

	/** Loads the cached tier + key pool. Never performs network I/O. */
	public async initialize(): Promise<void> {
		try {
			const cached = this.context.globalState.get<LicenseClaims>(LICENSING.licenseCacheKey)
			const stored = await this.context.secrets.get(LICENSING.licenseSecretKey)
			if (stored) {
				const result = verifyLicenseKey(stored)
				if (result.valid) {
					this.claims = result.claims
				} else {
					Logger.warn(`[VdevAI] Stored license is no longer valid: ${result.reason}`)
					await this.context.secrets.delete(LICENSING.licenseSecretKey)
					await this.context.globalState.update(LICENSING.licenseCacheKey, undefined)
				}
			} else if (cached) {
				// Secrets can be unavailable in remote/web hosts; fall back to cache.
				this.claims = cached
			}
			await this.loadPool()
			await this.publishTier()
		} catch (error) {
			Logger.error("[VdevAI] Failed to initialize LicenseManager", error)
		}
	}

	public get tier(): LicenseTier {
		return this.claims ? "pro" : "free"
	}

	public getState(): LicenseState {
		const exp = this.claims?.exp
		return {
			tier: this.tier,
			valid: Boolean(this.claims),
			expiresAt: typeof exp === "number" ? new Date(exp * 1000).toISOString() : undefined,
			email: this.claims?.email,
			maxApiKeys: this.maxApiKeys,
		}
	}

	public get maxApiKeys(): number {
		return this.tier === "pro" ? -1 : LICENSING.freeTierMaxApiKeys
	}

	/** Activates a pasted license key offline. */
	public async activate(rawKey: string): Promise<{ ok: boolean; reason?: string; state: LicenseState }> {
		const result = verifyLicenseKey(rawKey)
		if (!result.valid) {
			return { ok: false, reason: result.reason, state: this.getState() }
		}
		this.claims = result.claims
		await this.context.secrets.store(LICENSING.licenseSecretKey, rawKey.trim())
		await this.context.globalState.update(LICENSING.licenseCacheKey, result.claims)
		await this.publishTier()
		this.onDidChangeEmitter.fire(this.getState())
		return { ok: true, state: this.getState() }
	}

	public async deactivate(): Promise<LicenseState> {
		this.claims = undefined
		await this.context.secrets.delete(LICENSING.licenseSecretKey)
		await this.context.globalState.update(LICENSING.licenseCacheKey, undefined)
		await this.publishTier()
		this.onDidChangeEmitter.fire(this.getState())
		return this.getState()
	}

	private async publishTier(): Promise<void> {
		try {
			await this.context.globalState.update("vdevai.licenseTier", this.tier)
		} catch (error) {
			Logger.warn("[VdevAI] Failed to publish license tier", error)
		}
	}

	// ---------------------------------------------------------------------
	// API key pool
	// ---------------------------------------------------------------------

	private async loadPool(): Promise<void> {
		const raw = await this.context.secrets.get(LICENSING.keyPoolSecretKey)
		if (!raw) {
			this.pool = []
			return
		}
		try {
			const parsed = JSON.parse(raw) as StoredApiKey[]
			this.pool = Array.isArray(parsed) ? parsed.sort((a, b) => a.order - b.order) : []
		} catch {
			this.pool = []
		}
	}

	private async persistPool(): Promise<void> {
		this.pool = this.pool.map((entry, index) => ({ ...entry, order: index }))
		await this.context.secrets.store(LICENSING.keyPoolSecretKey, JSON.stringify(this.pool))
	}

	/** Redacted pool for the webview (never exposes raw keys). */
	public getPoolView(): { keys: ApiKeyView[]; maxApiKeys: number } {
		return {
			keys: this.pool.map((entry) => ({
				id: entry.id,
				provider: entry.provider,
				label: entry.label,
				maskedKey: maskSecret(entry.key),
				order: entry.order,
				baseUrl: entry.baseUrl,
				model: entry.model,
			})),
			maxApiKeys: this.maxApiKeys,
		}
	}

	/** Raw pool, used by the gateway wiring only (never leaves the host). */
	public getRawPool(): StoredApiKey[] {
		return this.pool.map((entry) => ({ ...entry }))
	}

	public canAddApiKey(): boolean {
		return this.maxApiKeys < 0 || this.pool.length < this.maxApiKeys
	}

	public async addApiKey(
		provider: string,
		key: string,
		label?: string,
		baseUrl?: string,
		model?: string,
	): Promise<{ ok: boolean; reason?: string }> {
		// Clipboard artefacts (✓ badges, smart quotes, zero-width chars) would
		// otherwise end up in an Authorization header and break fetch.
		const cleanKey = sanitizeApiKey(key)
		if (!cleanKey) {
			return { ok: false, reason: "API key cannot be empty" }
		}
		if (!this.canAddApiKey()) {
			return {
				ok: false,
				reason: "This installation cannot add another API key. Remove an unused key and try again.",
			}
		}
		this.pool.push({
			id: randomUUID(),
			provider: provider.trim() || "openai-compatible",
			key: cleanKey,
			label: (label ?? "").trim() || provider.trim() || "API key",
			order: this.pool.length,
			baseUrl: baseUrl?.trim() || undefined,
			model: model?.trim() || undefined,
		})
		await this.persistPool()
		return { ok: true }
	}

	public async removeApiKey(id: string): Promise<boolean> {
		const before = this.pool.length
		this.pool = this.pool.filter((entry) => entry.id !== id)
		if (this.pool.length === before) {
			return false
		}
		await this.persistPool()
		return true
	}

	public async reorderApiKeys(ids: string[]): Promise<boolean> {
		// Key ordering is a Tier-1 feature (drag-to-arrange the failover order),
		// so this is deliberately NOT gated on the Pro tier.
		const byId = new Map(this.pool.map((entry) => [entry.id, entry]))
		const reordered = ids.map((id) => byId.get(id)).filter((entry): entry is StoredApiKey => Boolean(entry))

		// Any entry the caller did not mention keeps its relative position at the end,
		// so a partial list can never wipe keys out of the pool.
		const seen = new Set(reordered.map((entry) => entry.id))
		const remaining = this.pool.filter((entry) => !seen.has(entry.id))
		const next = [...reordered, ...remaining]

		if (next.length !== this.pool.length) {
			return false
		}

		this.pool = next.map((entry, index) => ({ ...entry, order: index }))
		await this.persistPool()
		return true
	}

	public dispose(): void {
		this.onDidChangeEmitter.dispose()
		LicenseManager.instance = undefined
	}
}
