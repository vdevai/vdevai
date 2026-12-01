import fs from "node:fs"
import path from "node:path"
import { Logger } from "@/shared/services/Logger"
import type { StorageContext } from "@/shared/storage/storage-context"
import { getClineHomeDir } from "@/shared/storage/storage-paths"

/**
 * One-time cleanup for data VdevAI previously wrote into Cline's file-backed
 * store.
 *
 * Older VdevAI builds resolved their shared storage to `~/.cline/data`, so
 * provider selection, model IDs and VdevAI-only settings overwrote Cline's
 * state (and vice versa). The resolver is fixed, but existing installs can
 * still have VdevAI-only keys in Cline's `globalState.json`.
 *
 * Only unambiguous VdevAI-owned keys are removed. Keys that both products
 * legitimately use (for example `autoApprovalSettings`) are left untouched
 * because their ownership cannot be determined. The cleanup is versioned in
 * VdevAI's own store and runs at most once.
 */
const CLEANUP_VERSION_KEY = "__legacyClineStorageCleanupVersion"
const CLEANUP_REPORT_KEY = "__legacyClineStorageCleanup"
const CURRENT_CLEANUP_VERSION = 1

/** Settings introduced by VdevAI that Cline does not consume. */
const VDEVAI_ONLY_KEYS = new Set([
	"autoFailoverEnabled",
	"failoverRetryCount",
	"cloudRoutingMode",
	"cloudManualModel",
	"ollamaEnabled",
	"showCostEnabled",
	"projectIntelligenceEnabled",
	"verboseModeEnabled",
	"omniRouteBaseUrl",
])

/** Provider IDs that exist only in VdevAI. */
const VDEVAI_PROVIDER_IDS = new Set(["omniroute", "vdevai-cloud"])
const PROVIDER_SELECTION_KEYS = new Set(["apiProvider", "planModeApiProvider", "actModeApiProvider", "previousModeApiProvider"])

function isVdevaiOwnedKey(key: string, value: unknown): boolean {
	if (VDEVAI_ONLY_KEYS.has(key)) {
		return true
	}
	if (/^(vdevai|omniroute|omniRoute)/i.test(key) || /omniroute/i.test(key) || /vdevai/i.test(key)) {
		return true
	}
	if (PROVIDER_SELECTION_KEYS.has(key) && typeof value === "string" && VDEVAI_PROVIDER_IDS.has(value)) {
		return true
	}
	return false
}

export interface LegacyClineStorageCleanupResult {
	/** True when keys were removed from Cline's store. */
	cleaned: boolean
	/** True when this cleanup version already ran. */
	alreadyClean: boolean
	/** Cline keys removed in this run (names only; values are never logged). */
	removedKeys: string[]
}

/**
 * Remove unambiguous VdevAI data from Cline's legacy global state file.
 *
 * This is deliberately narrow and best-effort: failures are surfaced to the
 * caller so activation can continue, because a broken Cline store must never
 * prevent VdevAI from starting.
 */
export async function cleanupLegacyClineGlobalState(
	storage: StorageContext,
	options: { clineHomeDir?: string } = {},
): Promise<LegacyClineStorageCleanupResult> {
	const currentVersion = storage.globalState.get<number>(CLEANUP_VERSION_KEY)
	if (currentVersion !== undefined && currentVersion >= CURRENT_CLEANUP_VERSION) {
		return { cleaned: false, alreadyClean: true, removedKeys: [] }
	}

	const clineHome = options.clineHomeDir ?? getClineHomeDir()
	const globalStatePath = path.join(clineHome, "data", "globalState.json")

	if (!fs.existsSync(globalStatePath)) {
		await storage.globalState.update(CLEANUP_VERSION_KEY, CURRENT_CLEANUP_VERSION)
		return { cleaned: false, alreadyClean: false, removedKeys: [] }
	}

	let parsed: unknown
	try {
		parsed = JSON.parse(fs.readFileSync(globalStatePath, "utf8"))
	} catch (error) {
		Logger.warn(`[Storage] Could not inspect legacy Cline global state at ${globalStatePath}:`, error)
		return { cleaned: false, alreadyClean: false, removedKeys: [] }
	}

	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		await storage.globalState.update(CLEANUP_VERSION_KEY, CURRENT_CLEANUP_VERSION)
		return { cleaned: false, alreadyClean: false, removedKeys: [] }
	}

	const clineState = parsed as Record<string, unknown>
	const removedValues: Record<string, unknown> = {}
	const migratedValues: Record<string, unknown> = {}

	for (const [key, value] of Object.entries(clineState)) {
		if (isVdevaiOwnedKey(key, value)) {
			removedValues[key] = value
			// Recover VdevAI-owned settings into the isolated store. Never
			// overwrite a value the new store already has.
			if (storage.globalState.get(key) === undefined) {
				migratedValues[key] = value
			}
			delete clineState[key]
		}
	}

	const removedKeys = Object.keys(removedValues)
	if (removedKeys.length > 0) {
		if (Object.keys(migratedValues).length > 0) {
			storage.globalState.setBatch(migratedValues)
		}
		await storage.globalState.update(CLEANUP_REPORT_KEY, {
			version: CURRENT_CLEANUP_VERSION,
			cleanedAt: new Date().toISOString(),
			source: globalStatePath,
			migratedKeys: Object.keys(migratedValues),
			removedValues,
		})
		atomicWriteJson(globalStatePath, clineState)
		Logger.info(`[Storage] Removed ${removedKeys.length} legacy VdevAI key(s) from Cline storage: ${removedKeys.join(", ")}`)
	}

	await storage.globalState.update(CLEANUP_VERSION_KEY, CURRENT_CLEANUP_VERSION)
	return { cleaned: removedKeys.length > 0, alreadyClean: false, removedKeys }
}

function atomicWriteJson(filePath: string, value: Record<string, unknown>): void {
	const stat = fs.statSync(filePath)
	const tmpPath = `${filePath}.vdevai-cleanup.${process.pid}.${Date.now()}.tmp`
	try {
		fs.writeFileSync(tmpPath, JSON.stringify(value, null, 2), {
			encoding: "utf8",
			mode: stat.mode & 0o777,
			flag: "wx",
		})
		fs.renameSync(tmpPath, filePath)
	} catch (error) {
		try {
			fs.unlinkSync(tmpPath)
		} catch {
			// Best-effort temp cleanup.
		}
		throw error
	}
}
