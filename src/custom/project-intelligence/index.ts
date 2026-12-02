/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Project Intelligence (`.project-ai/`).
 *
 * Repository-scoped, compact Markdown facts that are read locally and injected
 * once per task (turn 1 and after compaction), so the prompt prefix stays stable
 * and prompt caching keeps working. Updates are merged locally at existing
 * lifecycle boundaries — never as an extra LLM request.
 */

export * from "./constants"
export * from "./initPrompt"
export * from "./lifecycle"
export * from "./overview"
export * from "./promptBlock"
export * from "./skeleton"
export * from "./store"
export * from "./toolGuard"
export * from "./updates"
export * from "./workspaceDetector"
