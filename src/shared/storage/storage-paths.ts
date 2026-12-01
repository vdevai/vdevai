import os from "node:os"
import path from "node:path"

/** Directory name for VdevAI's user-level state. */
export const VDEVAI_HOME_DIRNAME = ".vdevai"

/** Subdirectory inside the VdevAI home that holds shared client state. */
export const VDEVAI_DATA_DIRNAME = "data"

/** Directory name owned by Cline. VdevAI must never read or write this tree. */
export const CLINE_HOME_DIRNAME = ".cline"

/**
 * Returns true when `candidate` is the same directory as `parent` or lives
 * underneath it. Comparison is case-insensitive on Windows.
 */
export function isPathInside(candidate: string, parent: string): boolean {
	const resolvedCandidate = path.resolve(candidate)
	const resolvedParent = path.resolve(parent)
	const normalize = (value: string) => (process.platform === "win32" ? value.toLowerCase() : value)
	const relative = path.relative(normalize(resolvedParent), normalize(resolvedCandidate))
	return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))
}

/** The Cline-owned home directory. Used only to reject accidental overlap. */
export function getClineHomeDir(): string {
	return path.resolve(os.homedir(), CLINE_HOME_DIRNAME)
}

/**
 * Resolve VdevAI's user-level storage root.
 *
 * Only `VDEVAI_DIR` is supported. `CLINE_DIR` is deliberately ignored: both
 * products can be installed side by side and Cline's file-backed store contains
 * its own provider configuration, account state and workspace preferences.
 *
 * A configured directory that points at `~/.cline` (or below it) is rejected
 * rather than silently sharing another product's data.
 */
export function resolveVdevaiHomeDir(override?: string): string {
	const configured = override?.trim() || process.env.VDEVAI_DIR?.trim()
	const resolved = configured ? path.resolve(configured) : path.resolve(os.homedir(), VDEVAI_HOME_DIRNAME)
	const clineHome = getClineHomeDir()

	if (isPathInside(resolved, clineHome)) {
		throw new Error(
			`VdevAI storage cannot use Cline's data directory (${clineHome}). ` +
				`Set VDEVAI_DIR to a separate location such as ~/.vdevai.`,
		)
	}

	return resolved
}

/** Resolve the shared VdevAI data directory (`~/.vdevai/data` by default). */
export function resolveVdevaiDataDir(override?: string): string {
	return path.join(resolveVdevaiHomeDir(override), VDEVAI_DATA_DIRNAME)
}
