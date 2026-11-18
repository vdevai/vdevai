/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { BudgetExceededInfo } from "@shared/pool-trace"
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon, KeyIcon, SparklesIcon, XIcon } from "lucide-react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { PROVIDER_PRESETS } from "@/custom/brand"
import { TaskServiceClient } from "@/services/grpc-client"

const fmt = (n?: number) => (n ? n.toLocaleString() : "—")

/** Providers with a genuinely large free budget, offered first when missing. */
const GENEROUS_FREE = ["gemini", "openrouter", "mistral", "deepseek", "openai"]

/**
 * Shown when no key in the pool can serve the request *because of the key's own
 * per-minute token cap*. The suggested action is derived from the pool: we only
 * offer a provider the user does not have yet, and when every provider is
 * already present we say so instead of pretending there is an easy fix.
 */
export const BudgetExceededCard = ({ text }: { text?: string }) => {
	const { navigateToSettings } = useExtensionState()
	let info: BudgetExceededInfo | undefined
	try {
		info = text ? (JSON.parse(text) as BudgetExceededInfo) : undefined
	} catch {
		info = undefined
	}
	if (!info) return null

	const poolProviders = Array.from(new Set(info.caps.map((c) => c.provider)))
	// Only suggest providers that actually hand out keys on a free plan.
	const missing = PROVIDER_PRESETS.filter((p) => !poolProviders.includes(p.id) && p.freeTier).sort(
		(a, b) => GENEROUS_FREE.indexOf(a.id) - GENEROUS_FREE.indexOf(b.id),
	)
	const suggestion = missing[0]
	const tightest = info.tightestCap ?? Math.min(...info.caps.map((c) => c.cap))
	const tightestProvider = info.caps.find((c) => c.cap === tightest)?.provider ?? "your provider"
	const multi = poolProviders.length > 1
	const allTried = missing.length === 0

	const headline = multi
		? `All ${poolProviders.length} keys in your pool hit their caps — this is a provider limit, not a VdevAI limit`
		: `Provider limit reached — this is the ${tightestProvider} key's cap, not a VdevAI limit`

	return (
		<div className="my-2 overflow-hidden rounded-md border-2 border-amber-500/70 bg-amber-500/10">
			<div className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-500/15 px-3 py-2">
				<AlertTriangleIcon className="size-4 shrink-0 text-amber-500" />
				<span className="text-sm font-semibold">{headline}</span>
			</div>

			<div className="space-y-2 px-3 py-2.5 text-xs">
				{info.attempt && info.attempt > 1 ? (
					<p className="rounded bg-red-500/15 px-2 py-1 font-medium text-red-400">
						Attempt {info.attempt} — same limit. Retrying will keep failing; pick one of the options below.
					</p>
				) : null}
				<p className="opacity-90">
					VdevAI already trimmed the system prompt as far as it can (dropped skills/capabilities/plan sections, kept
					rules, tools and your instructions). The rest cannot be trimmed:
				</p>

				<div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono">
					<span className="opacity-60">this request</span>
					<span>
						<strong>{fmt(info.requested)}</strong> tokens
					</span>
					<span className="opacity-60">messages + tool schemas</span>
					<span>
						<strong>{fmt(info.fixed)}</strong> tokens <span className="opacity-50">(not trimmable)</span>
					</span>
				</div>

				{/* Per-key outcome: "tried and failed (429)" vs "would not fit its cap". */}
				<div className="space-y-0.5">
					{info.caps.map((c) => {
						const failure = info.failures?.find((f) => f.provider === c.provider)
						return (
							<div className="flex items-center gap-1.5 font-mono" key={c.provider}>
								{failure ? (
									<XIcon className="size-3 text-red-400" />
								) : (
									<CheckIcon className="size-3 opacity-50" />
								)}
								<span className="w-24">{c.provider}</span>
								<span className="relative inline-block h-1.5 w-20 overflow-hidden rounded-full bg-black/25">
									<span
										className={`absolute inset-y-0 left-0 ${failure ? "bg-red-500/80" : "bg-amber-500/80"}`}
										style={{ width: `${Math.min(100, (info.requested / c.cap) * 100)}%` }}
									/>
								</span>
								<span className="opacity-70">
									{fmt(info.requested)} / {fmt(c.cap)} per min
								</span>
								<span className="opacity-70">
									{failure
										? `tried · ${failure.status ? `HTTP ${failure.status}` : (failure.reason ?? "failed")}`
										: "skipped · cannot fit"}
								</span>
							</div>
						)
					})}
				</div>

				<p className="opacity-80">
					Free tiers meter <em>tokens per minute</em> for the whole request — a long conversation eventually exceeds
					them no matter what we do. This is why the same prompt worked earlier in this task and stopped working now.
				</p>

				<div className="flex flex-wrap gap-2 pt-1">
					<button
						className="inline-flex items-center gap-1.5 rounded bg-(--vscode-button-background) px-2.5 py-1.5 text-xs font-medium text-(--vscode-button-foreground) hover:bg-(--vscode-button-hoverBackground)"
						onClick={() => void TaskServiceClient.clearTask({})}
						type="button">
						<SparklesIcon className="size-3.5" />
						Start new task (fresh context)
					</button>

					{suggestion && (
						<button
							className="inline-flex items-center gap-1.5 rounded border border-(--vscode-button-background) px-2.5 py-1.5 text-xs hover:bg-(--vscode-button-background)/10"
							onClick={() => navigateToSettings("omniroute")}
							type="button">
							<KeyIcon className="size-3.5" />
							{missing.length} more key{missing.length === 1 ? "" : "s"} you can add
						</button>
					)}

					<button
						className="inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs underline decoration-dotted hover:opacity-80"
						onClick={() => navigateToSettings("about")}
						type="button">
						See Pro plans
						<ArrowRightIcon className="size-3" />
					</button>
				</div>

				{allTried && (
					<p className="text-amber-500">
						No more free-tier providers to add
						{poolProviders.length > 0 ? ` (you already have ${poolProviders.join(", ")})` : ""}. Remaining options are
						a paid key, a fresh task, or Pro.
					</p>
				)}

				<p className="opacity-60">
					Pro runs continuously at higher capability — no per-minute caps, no prompt trimming, long tasks keep going.
				</p>
			</div>
		</div>
	)
}
