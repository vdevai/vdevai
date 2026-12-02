/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Project Intelligence (`.project-ai/`) constants.
 *
 * Everything here is deliberately small: the whole point of the feature is that
 * a repository-scoped snapshot costs less than re-discovering the codebase on
 * every task. Budgets are enforced on both read and write paths so a runaway
 * model can never grow the prompt without bound.
 */

export const PI_DIR_NAME = ".project-ai"

export const PI_FILE_NAMES = {
	overview: "overview.md",
	patterns: "patterns.md",
	progress: "progress.md",
} as const

export type PiFileName = keyof typeof PI_FILE_NAMES

export const PI_FILE_ORDER: PiFileName[] = ["overview", "patterns", "progress"]

/** Per-file character budgets (sum = PI_DEFAULT_BUDGET). */
export const PI_FILE_BUDGETS: Record<PiFileName, number> = {
	overview: 2_000,
	patterns: 2_500,
	progress: 1_500,
}

export const PI_DEFAULT_BUDGET = 6_000

/**
 * Pooled free keys can be as tight as 8k TPM (Groq). The pre-send trimmer in
 * `src/custom/pool/prompt-budget.ts` only touches the system prompt, so the
 * injected user block has to stay tiny on that path.
 */
export const PI_POOLED_BUDGET = 2_000

export const PI_PROGRESS_MAX_BULLETS = 20
export const PI_BULLET_MAX_CHARS = 160
export const PI_MAX_BULLETS_PER_GROUP = 3

/**
 * Task-level decisions are useful, but they are not architecture. Keep them in
 * a separate capped section at the bottom of `patterns.md` so they cannot push
 * reusable conventions out of the way.
 */
export const PI_RECENT_DECISIONS_SECTION = "Recent Decisions"
export const PI_RECENT_DECISIONS_MAX_BULLETS = 5

/** The only section pattern updates may be merged into. */
export const PI_PATTERNS_SECTION = "Conventions"

/** Manifest/lockfiles whose mtime invalidates the deterministic overview. */
export const PI_MANIFEST_FILES = [
	"package.json",
	"package-lock.json",
	"pnpm-lock.yaml",
	"yarn.lock",
	"bun.lockb",
	"pyproject.toml",
	"setup.py",
	"Cargo.toml",
	"go.mod",
	"pom.xml",
	"build.gradle",
	"build.gradle.kts",
	"composer.json",
	"Gemfile",
	"mix.exs",
] as const

/**
 * Smaller cap when the snapshot is injected into the indexing task itself: the
 * task already reads the repository, and pooled free keys have very tight TPM
 * budgets (Groq: 8k).
 */
export const PI_INIT_INJECTION_BUDGET = 1_200

/** Marker written into the indexing task prompt; used to detect init tasks. */
export const PI_INIT_MARKER = "[project-intelligence-init]"

/** Opening tag of the injected context block. */
export const PI_BLOCK_TAG = "project_intelligence"

/** Repository files that indicate "this is a real project". */
export const PI_PROJECT_MARKERS = [
	"package.json",
	"pyproject.toml",
	"setup.py",
	"Cargo.toml",
	"go.mod",
	"pom.xml",
	"build.gradle",
	"build.gradle.kts",
	"composer.json",
	"Gemfile",
	"mix.exs",
	"src",
	"app",
	"lib",
	"cmd",
]

/** Directories that never belong in `overview.md`. */
export const PI_IGNORED_DIRS = new Set([
	".git",
	".hg",
	".svn",
	".project-ai",
	"node_modules",
	"bower_components",
	"dist",
	"dist-standalone",
	"build",
	"out",
	"target",
	"bin",
	"obj",
	"coverage",
	".next",
	".nuxt",
	".svelte-kit",
	".turbo",
	".cache",
	".venv",
	"venv",
	"env",
	"__pycache__",
	".pytest_cache",
	".mypy_cache",
	".ruff_cache",
	".idea",
	".vscode-test",
	"vendor",
	"Pods",
	".gradle",
])

/** Candidate entry points, checked in order. */
export const PI_ENTRY_POINT_CANDIDATES = [
	"src/extension.ts",
	"src/extension.js",
	"src/index.ts",
	"src/index.js",
	"src/main.ts",
	"src/main.tsx",
	"src/app.tsx",
	"src/App.tsx",
	"index.js",
	"index.ts",
	"server.js",
	"main.py",
	"app.py",
	"manage.py",
	"main.go",
	"src/main.rs",
	"src/lib.rs",
	"Program.cs",
]

/** Tool activity that indicates a file was touched (parsed from clineMessages). */
export const PI_FILE_TOOL_NAMES = new Set(["editedExistingFile", "newFileCreated", "fileDeleted", "applyPatch"])

/** Cap for entries remembered per repo for the "banner dismissed" state. */
export const PI_DISMISSED_MAX_ENTRIES = 50
