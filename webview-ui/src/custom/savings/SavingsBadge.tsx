/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { useState } from "react"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"

/**
 * Viral "Tokens & Cost Saved" badge for the chat header.
 *
 * Numbers come from the local savings rollup (globalState) - nothing leaves the
 * machine. The Share button copies a pre-formatted post for X / Reddit.
 */
export const SavingsBadge = () => {
	const { savings } = useOmniRoute()
	const [copied, setCopied] = useState(false)

	if (savings.todayTokens <= 0) {
		return null
	}

	const share = async () => {
		const text = savings.shareText
		try {
			await navigator.clipboard.writeText(text)
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		} catch {
			// Clipboard can be blocked in webviews; fall back to selecting text.
			window.postMessage({ type: "copyToClipboard", text }, "*")
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		}
	}

	return (
		<div className="vd-cost flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 to-cyan-500/10 px-2 py-0.5 text-xs shadow-[0_0_0_1px_rgba(16,185,129,0.08)]">
			<span className="codicon codicon-graph-line text-emerald-400" />
			<span className="font-semibold text-emerald-300">${savings.todayUsd.toFixed(2)} saved</span>
			<span className="hidden lg:inline text-emerald-400/70">· free pool</span>
			<button
				className="ml-0.5 inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-1.5 py-0.5 font-medium text-emerald-300 transition-colors hover:bg-emerald-400/20"
				onClick={() => void share()}
				title="Copy a shareable summary of this saving"
				type="button">
				<span className={`codicon scale-75 ${copied ? "codicon-check" : "codicon-link-external"}`} />
			</button>
		</div>
	)
}

export default SavingsBadge
