/**
 * Terminal Constants
 *
 * Central location for all terminal-related constants.
 * This makes it easy to understand and tune terminal behavior.
 */

// =============================================================================
// Process "Hot" State Timeouts
// =============================================================================
// How long to wait after output before considering the process "cool"
// This stalls API requests to let terminal output settle

/** Normal timeout after last output (2 seconds) */
export const PROCESS_HOT_TIMEOUT_NORMAL = 2_000

/** Extended timeout for compilation/build commands (15 seconds) */
export const PROCESS_HOT_TIMEOUT_COMPILING = 15_000

// =============================================================================
// Output Buffering (CommandOrchestrator)
// =============================================================================
// Controls how output is chunked and sent to the UI

/** Lines to buffer before flushing to UI */
export const CHUNK_LINE_COUNT = 20

/** Bytes to buffer before flushing to UI */
export const CHUNK_BYTE_SIZE = 2048 // 2KB

/** Debounce time for buffer flush */
export const CHUNK_DEBOUNCE_MS = 100

/** Timeout to detect stuck buffer */
export const BUFFER_STUCK_TIMEOUT_MS = 6000 // 6 seconds

/** Timeout to detect stuck completion */
export const COMPLETION_TIMEOUT_MS = 6000 // 6 seconds

/**
 * Hard cap for the clipboard-based terminal snapshot fallback.
 *
 * The fallback runs when shell integration produced no output. On remote
 * workspaces `workbench.action.terminal.selectAll` / clipboard RPC can stall,
 * which previously held a finished command open until the 120s stall watchdog.
 * A missing snapshot is harmless; blocking the whole turn is not.
 */
export const TERMINAL_SNAPSHOT_TIMEOUT_MS = 3000 // 3 seconds

/**
 * How long a fast command may produce no shell-integration data and no end
 * event before we fall back to a terminal snapshot. Long-running commands
 * (builds, installs, servers) are exempt; this targets quick `grep`/`sed`
 * style commands whose stream can silently never start.
 */
export const NO_OUTPUT_STALL_MS = 10_000 // 10 seconds

/**
 * How long a command may stay quiet after producing output before we treat the
 * missing shell-integration end event as lost.
 *
 * VS Code's `execution.read()` stream can stay open forever after the command
 * has already returned to the prompt (observed on remote/SSH terminals and on
 * multi-command lines). The end event is the primary signal; this is the
 * safety net so a finished command cannot leave the task on "VdevAI is on it"
 * until the orchestrator's much longer stall watchdog fires. Long-running
 * commands (builds, installs, dev servers) are exempt and keep the existing
 * long watchdog.
 */
export const OUTPUT_SETTLE_COMPLETION_MS = 5_000 // 5 seconds of silence after output

/**
 * How long the terminal may stay silent without ever reporting completion
 * before the orchestrator recovers on its own.
 *
 * Shell integration can drop the exit event (reused terminal, prompt-detection
 * miss), which used to freeze the whole turn on "Command still running" even
 * though the command had already returned to the prompt. Recovering here keeps
 * the agent moving instead of waiting forever.
 */
export const COMPLETION_STALL_RECOVERY_MS = 120_000 // 2 minutes of silence

// =============================================================================
// Large Output Protection
// =============================================================================
// Prevents memory exhaustion and context window overflow

/** Switch to file-based logging after this many lines */
export const MAX_LINES_BEFORE_FILE = 1000

/** Switch to file-based logging after this many bytes */
export const MAX_BYTES_BEFORE_FILE = 512 * 1024 // 512KB

/** Lines to keep at start/end for summary when truncating */
export const SUMMARY_LINES_TO_KEEP = 100

/** Maximum size for fullOutput storage (memory protection) */
export const MAX_FULL_OUTPUT_SIZE = 1024 * 1024 // 1MB

/** Maximum lines to return from getUnretrievedOutput */
export const MAX_UNRETRIEVED_LINES = 500

/**
 * Hard cap on a single output line returned to the model.
 *
 * Minified bundles and generated HTML are frequently one line of hundreds of
 * kilobytes, so a line-count limit alone does not bound the request. Reading
 * `.next/server/**` HTML produced 20 "lines" totalling 541KB (~135k tokens)
 * and the next request was rejected with CONTEXT_TOO_LARGE.
 */
export const MAX_OUTPUT_LINE_CHARS = 2_000

/**
 * Hard cap on the entire output string returned to the model, regardless of
 * how many lines or how long they are. Keeps a single command from eating the
 * context window before compaction can react.
 */
export const MAX_OUTPUT_RESULT_BYTES = 32 * 1024 // 32KB

// =============================================================================
// Output Line Limits (processOutput)
// =============================================================================
// Controls truncation when returning output to AI

/** Default max lines for command output */
export const DEFAULT_TERMINAL_OUTPUT_LINE_LIMIT = 500

// =============================================================================
// Background Command Tracking
// =============================================================================
// Controls background command behavior for "Proceed While Running"

/** Hard timeout for background commands to prevent zombie processes (10 minutes) */
export const BACKGROUND_COMMAND_TIMEOUT_MS = 10 * 60 * 1000

// =============================================================================
// Compilation Detection Markers
// =============================================================================
// Used to detect if a command is compiling/building

/** Markers that indicate compilation is starting */
export const COMPILING_MARKERS = ["compiling", "building", "bundling", "transpiling", "generating", "starting"]

/** Markers that indicate compilation is done (nullify extended timeout) */
export const COMPILING_NULLIFIERS = [
	"compiled",
	"success",
	"finish",
	"complete",
	"succeed",
	"done",
	"end",
	"stop",
	"exit",
	"terminate",
	"error",
	"fail",
]

/**
 * Check if terminal output indicates compilation/building.
 * Matches markers anywhere in the output.
 */
export function isCompilingOutput(data: string): boolean {
	const lowerData = data.toLowerCase()
	const hasMarker = COMPILING_MARKERS.some((marker) => lowerData.includes(marker.toLowerCase()))
	const hasNullifier = COMPILING_NULLIFIERS.some((nullifier) => lowerData.includes(nullifier.toLowerCase()))
	return hasMarker && !hasNullifier
}
