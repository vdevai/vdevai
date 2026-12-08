/*
 * Copyright 2026 VdevAI contributors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { BUILD_FLAVOR, endpointsForFlavor } from "@shared/build/flavor"

/**
 * Single source of truth for the VdevAI brand.
 *
 * Everything that has to stay in lockstep between `package.json`, the command
 * registry, the OmniRoute gateway wiring, licensing and the webview should read
 * from here instead of hardcoding strings.
 *
 * NOTE: `package.json` is still authoritative for `name`/`publisher` because
 * VS Code reads the extension identity from it. Keep the two in sync; the
 * `scripts/verify-brand.mjs` check (added in Milestone 1) asserts this.
 */
export const BRAND = {
	/** Extension `name` in package.json (VS Code extension id suffix). */
	name: "vdevai",
	/** Extension `publisher` in package.json (VS Code extension id prefix). */
	publisher: "vdevai",
	/** Marketplace display name. */
	displayName: "VdevAI - AI Coding Agent",
	/** Prefix for every contributed command id, e.g. `vdevai.settingsButtonClicked`. */
	commandPrefix: "vdevai",
	/** Activity bar container id. */
	viewContainerId: "vdevai-ActivityBar",
	/** Sidebar webview view id (must equal `${name}.SidebarProvider`). */
	viewId: "vdevai.SidebarProvider",
	/** Review comment controller id. */
	reviewControllerId: "vdevai-ai-review",
	/** Output channel used for pool/diagnostics logs. */
	routerOutputChannel: "VdevAI Pool",
	/** One-line value proposition used in UI copy. */
	tagline: "Zero-login AI coding agent with your own keys",
	/** Human readable copyright line, used in NOTICE and About surfaces. */
	copyright: "Copyright 2026 VdevAI",
} as const

/** Native multi-provider key pool (Tier 1). No external process. */
export const POOL = {
	/** Local Ollama (OpenAI-compatible endpoint). */
	ollamaBaseUrl: "http://localhost:11434/v1",
	/** Small model that actually supports tool calls on CPU-only VMs. */
	defaultOllamaModel: "qwen2.5:3b",
	/** Ollama ignores auth; the SDK still needs a non-empty value. */
	ollamaApiKey: "ollama",
	/** Attempts per key before rotating (1 = switch immediately). */
	failoverRetryDefault: 3,
	/** Rotation budget: never hang the chat for minutes. */
	overallDeadlineMs: 75_000,
	/**
	 * Abort a slot when no stream chunk arrives in this window. Gemini 3.x/4.x
	 * thinking models otherwise sit silently for minutes; rotating beats waiting.
	 */
	firstTokenTimeoutMs: 30_000,
	/**
	 * Abort when a response that has already started goes silent. The 30s
	 * first-token watchdog stops covering the attempt after the first chunk, so a
	 * stalled stream used to leave the task on "VdevAI is on it" indefinitely.
	 * Generous enough for a slow tool-call payload, short enough to fail over.
	 */
	streamIdleTimeoutMs: 120_000,
	/** How long a 429'd key stays out of rotation, when Retry-After is absent. */
	defaultCooldownMs: 60_000,
	/** Faster cool-down for transient 5xx / network errors. */
	transientCooldownMs: 15_000,
	/**
	 * A dead / expired credential will not heal within a turn: bench it for
	 * longer than a rate limit so retries don't hammer it before the user
	 * replaces the key.
	 */
	authCooldownMs: 300_000,
} as const

/** Two-tier gate (Milestone 3). */
export const LICENSING = {
	/** SecretStorage key holding the license key. */
	licenseSecretKey: "vdevai.licenseKey",
	/** globalState key holding the cached, verified license claims. */
	licenseCacheKey: "vdevai.license",
	/** SecretStorage key holding the JSON API key pool. */
	keyPoolSecretKey: "vdevai.keyPool.v1",
	/** Legacy key (pre-rebrand); read once for migration. */
	legacyKeyPoolSecretKey: "omniagent.apiKeyPool",
	/** Max personal API keys on the free tier. -1 = unlimited while Tier 1 stabilises. */
	freeTierMaxApiKeys: -1,
} as const

/** Savings badge inputs (Milestone 4). */
export const SAVINGS = {
	/** globalState key for the daily rollup. */
	stateKey: "vdevai.savings.v1",
	/** Baseline "frontier" rates used to estimate what the free pool saved. */
	frontierRates: {
		inputPerMillionUsd: 3,
		outputPerMillionUsd: 15,
	},
} as const

/** VdevAI Cloud (paid plans) configuration. */
const FLAVOR = endpointsForFlavor(BUILD_FLAVOR, process.env.VDEVAI_DEV_CLOUD_BASE_URL)

export const CLOUD = {
	/** OAuth device-flow client id accepted by api.vdevai.com. */
	clientId: "vdevai-vscode",
	/**
	 * Baked in from the build flavor (`VDEVAI_FLAVOR`, see
	 * `src/shared/build/flavor.ts`), so an installed VSIX reaches the right
	 * backend with no runtime environment variables. A dev build defaults to the
	 * local API; set `VDEVAI_DEV_CLOUD_BASE_URL` before building to point it at
	 * another host (e.g. `http://10.0.2.2:8787`).
	 * Override at runtime with `VDEVAI_CLOUD_BASE_URL` for one-off experiments.
	 */
	defaultBaseUrl: FLAVOR.cloudBaseUrl,
	/** Dashboard origin used for upgrade links. */
	defaultAppUrl: FLAVOR.cloudAppUrl,
	/** SecretStorage keys. */
	refreshSecretKey: "vdevai.cloud.refreshToken",
	deviceIdSecretKey: "vdevai.cloud.deviceId",
	/** globalState keys. */
	serverDeviceStateKey: "vdevai.cloud.serverDeviceId",
	profileStateKey: "vdevai.cloud.profile",
} as const

export function resolveCloudBaseUrl(): string {
	return (process.env.VDEVAI_CLOUD_BASE_URL ?? CLOUD.defaultBaseUrl).replace(/\/$/, "")
}

export function resolveCloudAppUrl(): string {
	return (process.env.VDEVAI_APP_URL ?? CLOUD.defaultAppUrl).replace(/\/$/, "")
}

export type LicenseTier = "free" | "pro"
