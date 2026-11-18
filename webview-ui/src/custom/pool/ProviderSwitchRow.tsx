/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { ArrowRightIcon, InfoIcon, ZapIcon } from "lucide-react"

/**
 * Inline notice rendered when the provider pool rotates between the user's free
 * keys, e.g. "groq → gemini · gemini-3.8-flash · HTTP 413".
 * Makes failover visible instead of looking like a stall.
 */
export const ProviderSwitchRow = ({ text }: { text?: string }) => {
	const [from = "provider", to = "provider", model = "", reason = ""] = (text ?? "").split(" · ")
	const [fromLabel, toLabel] = [from.trim(), to.split("→").pop()?.trim() ?? to.trim()]

	return (
		<div className="my-1 flex flex-wrap items-center gap-2 rounded-md border border-(--vscode-focusBorder) bg-(--vscode-textBlockQuote-background) px-2.5 py-1.5 text-xs">
			<ZapIcon className="size-3.5 shrink-0 text-(--vscode-charts-yellow)" />
			<span className="font-medium opacity-80">VdevAI switched</span>
			<span className="rounded bg-black/20 px-1.5 py-0.5 font-mono">{fromLabel}</span>
			<ArrowRightIcon className="size-3 shrink-0 opacity-70" />
			<span className="rounded bg-(--vscode-focusBorder)/20 px-1.5 py-0.5 font-mono text-(--vscode-textLink-foreground)">
				{toLabel}
			</span>
			{model && <span className="font-mono opacity-80">{model}</span>}
			{reason && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-500">{reason}</span>}
		</div>
	)
}

/**
 * Narrates budgeting decisions: "groq · prompt trimmed 13786 → 6800 tokens to
 * fit 8000 TPM", "groq skipped · prompt 13400 > 8000 TPM, cannot trim further".
 * These are historical facts, so nothing here animates.
 */
export const ProviderStatusRow = ({ text }: { text?: string }) => {
	const trimmed = (text ?? "").trim()
	const isSkip = /skip/i.test(trimmed)
	const isTrim = /trim/i.test(trimmed)

	return (
		<div className="my-1 flex flex-wrap items-center gap-2 rounded-md border border-(--vscode-panel-border) bg-black/10 px-2.5 py-1.5 text-xs opacity-90">
			<InfoIcon className="size-3.5 shrink-0 text-(--vscode-textLink-foreground)" />
			<span className="font-medium opacity-70">VdevAI</span>
			<span className={isSkip ? "text-amber-500" : isTrim ? "text-(--vscode-textLink-foreground)" : ""}>{trimmed}</span>
		</div>
	)
}
