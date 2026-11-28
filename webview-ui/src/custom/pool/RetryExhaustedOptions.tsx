/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { isCloudCreditsExhausted } from "@shared/cloud/quotaMessage"
import { ArrowRightIcon, CloudIcon, KeyIcon, RefreshCcwDotIcon } from "lucide-react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UI_BRAND } from "@/custom/brand"
import { useCloud } from "@/custom/cloud/useCloud"

interface RetryExhaustedOptionsProps {
	/** Friendly text of the failure, used to pick the right recovery action. */
	errorText?: string
}

/**
 * Recovery actions shown only after the task-level request retry loop is
 * exhausted. This is deliberately separate from the per-key retry setting:
 * adding a key or moving to Cloud changes the pool, not the retry counter.
 *
 * When Cloud credits are spent, adding another BYOK key is the wrong advice:
 * the user asked for managed routing, so offer the upgrade (and a provider
 * switch) instead.
 */
export const RetryExhaustedOptions = ({ errorText }: RetryExhaustedOptionsProps) => {
	const { navigateToSettings } = useExtensionState()
	const { state, ready } = useCloud({ autoRefresh: false })
	const creditsExhausted = isCloudCreditsExhausted(errorText)
	const plansLink = `${UI_BRAND.cloudAppUrl}/plans`

	if (creditsExhausted) {
		return (
			<div className="mt-2 flex flex-wrap items-center gap-2" data-testid="retry-options-credits-exhausted">
				<a
					className="inline-flex items-center gap-1.5 rounded bg-(--vscode-button-background) px-2.5 py-1.5 text-xs font-medium text-(--vscode-button-foreground) hover:bg-(--vscode-button-hoverBackground)"
					href={plansLink}>
					<CloudIcon className="size-3.5" />
					VdevAI Cloud plans
					<ArrowRightIcon className="size-3" />
				</a>
				<button
					className="inline-flex items-center gap-1.5 rounded border border-(--vscode-button-background) px-2.5 py-1.5 text-xs font-medium hover:bg-(--vscode-button-background)/10"
					onClick={() => navigateToSettings("api-config")}
					type="button">
					<RefreshCcwDotIcon className="size-3.5" />
					Change API provider
				</button>
			</div>
		)
	}

	return (
		<div className="mt-2 flex flex-wrap items-center gap-2">
			<button
				className="inline-flex items-center gap-1.5 rounded border border-(--vscode-button-background) px-2.5 py-1.5 text-xs font-medium hover:bg-(--vscode-button-background)/10"
				onClick={() => navigateToSettings("omniroute")}
				type="button">
				<KeyIcon className="size-3.5" />
				Add another key
			</button>

			{ready && state.plan === "free" && (
				<a
					className="inline-flex items-center gap-1.5 rounded bg-(--vscode-button-background) px-2.5 py-1.5 text-xs font-medium text-(--vscode-button-foreground) hover:bg-(--vscode-button-hoverBackground)"
					href={plansLink}>
					<CloudIcon className="size-3.5" />
					VdevAI Cloud plans
					<ArrowRightIcon className="size-3" />
				</a>
			)}
		</div>
	)
}

export default RetryExhaustedOptions
