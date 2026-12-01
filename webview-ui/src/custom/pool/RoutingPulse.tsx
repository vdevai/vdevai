/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ProviderTrace, ProviderTraceEvent } from "@shared/pool-trace"
import { ArrowRightIcon, CheckIcon, ChevronDownIcon, ChevronRightIcon, XIcon, ZapIcon } from "lucide-react"
import { useState } from "react"

const fmtTokens = (n?: number) => {
	if (!n) return "—"
	return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`
}

/** 0..1 fill for a provider's budget bar (request size vs TPM cap). */
const fill = (e: ProviderTraceEvent) => {
	if (!e.cap || !e.estimate) return 0
	return Math.max(0.02, Math.min(1, e.estimate / e.cap))
}

const barClass = (e: ProviderTraceEvent) => {
	if (e.kind === "error") return "bg-red-500/80"
	if (e.kind === "trim") return "bg-amber-500/80"
	return "bg-emerald-500/80"
}

/**
 * Phase 1 "Routing Pulse": one glanceable line per API request showing which
 * key was chosen, how the prompt was sized to its budget, and the outcome.
 * Collapsed by default; click for the per-attempt detail. Text rows still
 * appear alongside, this is purely additive.
 */
export const RoutingPulse = ({ text }: { text?: string }) => {
	const [open, setOpen] = useState(false)
	let parsed: unknown
	try {
		parsed = text ? JSON.parse(text) : undefined
	} catch {
		return null
	}

	// Plain-mode summary row: a run of routing rows collapsed into one muted line.
	const collapsed = (parsed as { collapsed?: number } | undefined)?.collapsed
	if (typeof collapsed === "number") {
		return (
			<div className="my-1 flex items-center gap-2 rounded-md px-2.5 py-1 text-[11px] opacity-60">
				<ZapIcon className="size-3 text-(--vscode-charts-yellow)" />
				<span className="font-mono">
					{collapsed} request{collapsed === 1 ? "" : "s"} routed
				</span>
			</div>
		)
	}

	const trace = parsed as ProviderTrace | undefined
	if (!trace?.events?.length) return null

	const success = trace.events.find((e) => e.kind === "success")
	const attempts = trace.events.filter((e) => e.kind === "attempt")
	// Failures produced only error events, so fall back to the last event we have.
	const winner = success ?? attempts[attempts.length - 1] ?? trace.events[trace.events.length - 1]
	const trimmed = trace.events.find((e) => e.kind === "trim")
	const failures = trace.events.filter((e) => e.kind === "error").length

	return (
		<div className="my-1 rounded-md border border-(--vscode-panel-border) bg-(--vscode-textBlockQuote-background)">
			<button
				aria-expanded={open}
				className="flex w-full flex-wrap items-center gap-2 bg-transparent px-2.5 py-1.5 text-left text-xs"
				onClick={() => setOpen((v) => !v)}
				type="button">
				<span className="opacity-70">you</span>
				<ArrowRightIcon className="size-3 opacity-50" />
				<ZapIcon className="size-3.5 text-(--vscode-charts-yellow)" />
				<span className="font-medium opacity-90">router</span>
				<ArrowRightIcon className="size-3 opacity-50" />
				<span className="rounded bg-(--vscode-focusBorder)/20 px-1.5 py-0.5 font-mono">{winner?.provider ?? "—"}</span>
				{winner?.model && <span className="font-mono opacity-70">{winner.model}</span>}
				{winner?.cap ? (
					<span className="flex items-center gap-1">
						<span className="relative inline-block h-1.5 w-16 overflow-hidden rounded-full bg-black/25">
							<span
								className={`absolute inset-y-0 left-0 ${barClass(winner)}`}
								style={{ width: `${fill(winner) * 100}%` }}
							/>
						</span>
						<span className="font-mono opacity-70">
							{fmtTokens(winner.estimate)}/{fmtTokens(winner.cap)}
						</span>
					</span>
				) : (
					<span className="font-mono opacity-70">{fmtTokens(winner?.estimate)} tok</span>
				)}
				{trimmed?.reason && (
					<span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-500">{trimmed.reason}</span>
				)}
				{success?.latencyMs ? <span className="font-mono opacity-70">{success.latencyMs} ms</span> : null}
				{failures > 0 && <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-400">{failures} failed</span>}
				<CheckIcon
					aria-label={success ? "served" : "failed"}
					className={`size-3.5 ${success ? "text-emerald-500" : "text-red-400"}`}
				/>
				{open ? (
					<ChevronDownIcon className="ml-auto size-3 opacity-60" />
				) : (
					<ChevronRightIcon className="ml-auto size-3 opacity-60" />
				)}
			</button>
			{open && (
				<div className="border-t border-(--vscode-panel-border) px-2.5 py-1.5 font-mono text-[11px] opacity-90">
					{trace.events.map((e, i) => (
						<div className="flex items-center gap-2 py-0.5" key={`${e.kind}-${i}`}>
							{e.kind === "error" ? (
								<XIcon className="size-3 text-red-400" />
							) : e.kind === "success" ? (
								<CheckIcon className="size-3 text-emerald-500" />
							) : (
								<span className="size-3 text-center opacity-60">·</span>
							)}
							<span className="w-14 opacity-70">{e.kind}</span>
							<span>{e.provider}</span>
							{e.model && <span className="opacity-60">{e.model}</span>}
							{e.estimate ? <span className="opacity-60">{fmtTokens(e.estimate)} tok</span> : null}
							{e.cap ? <span className="opacity-50">/{fmtTokens(e.cap)}</span> : null}
							{e.reason && <span className="opacity-70">{e.reason}</span>}
							{e.latencyMs ? <span className="opacity-60">{e.latencyMs} ms</span> : null}
						</div>
					))}
				</div>
			)}
		</div>
	)
}
