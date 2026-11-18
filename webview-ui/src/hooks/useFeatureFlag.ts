/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Feature flags are resolved locally in VdevAI: there is no remote flag
 * provider (the upstream PostHog integration was removed), so every flag is
 * permanently off. The hook is kept so existing call sites keep compiling.
 */
export const useHasFeatureFlag = (_flagName: string): boolean => {
	return false
}
