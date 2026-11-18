/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { BudgetExceededInfo, ProviderTrace } from "@shared/pool-trace"
import { AlertTriangleIcon, CheckIcon, XIcon, ZapIcon } from "lucide-react"
import { useMemo } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"

const fmt = (n?: number) => (n ? (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`) : "—")

/**
 * Live activity strip under the task header: what the pool is doing right now,
 * derived from the same trace events as the inline pulse. Always visible so the
 * user never wonders "is it still working?".
 */
export const PoolActivityStrip = () => {
	const { clineMessages } = useExtensionState() as { clineMessages?: Array<{ say?: string; text?: string }> }

	const state = useMemo(() => {
		const messages = clineMessages ?? []
		for (let i = messages.length - 1; i >= 0; i--) {
			const m = messages[i]
			if (m.say === "budget_exceeded" && m.text) {
				try {
					const info = JSON.parse(m.text) as BudgetExceededInfo
					return { kind: "limit" as const, info }
				} catch {
					return { kind: "limit" as const, info: undefined }
				}
			}
			if (m.say === "provider_trace" && m.text) {
				try {
					const trace = JSON.parse(m.text) as ProviderTrace
					const success = trace.events.find((e) => e.kind === "success")
					const last = trace.events[trace.events.length - 1]
					return { kind: "trace" as const, trace, event: success ?? last }
				} catch {}
			}
		}
		return { kind: "idle" as const }
	}, [clineMessages])

	return (
		<div className="mt-1 flex items-center gap-2 rounded border border-(--vscode-panel-border)/60 bg-black/10 px-2 py-1 font-mono text-[11px]">
			{state.kind === "idle" && (
				<>
					<ZapIcon className="size-3 text-(--vscode-charts-yellow)" />
					<span className="opacity-60">pool ready</span>
				</>
			)}

			{state.kind === "limit" && (
				<>
					<AlertTriangleIcon className="size-3 text-amber-500" />
					<span className="text-amber-500">provider token cap reached — no key in the pool can fit this</span>
					{state.info?.tightestCap ? (
						<span className="ml-auto opacity-60">
							{fmt(state.info.requested)} / {fmt(state.info.tightestCap)} per min
						</span>
					) : null}
				</>
			)}

			{state.kind === "trace" && (
				<>
					{state.event?.kind === "success" ? (
						<CheckIcon className="size-3 text-emerald-500" />
					) : (
						<XIcon className="size-3 text-red-400" />
					)}
					<span className="font-medium">{state.event?.provider ?? "—"}</span>
					{state.event?.model && <span className="opacity-60">{state.event.model}</span>}
					{state.event?.cap ? (
						<span className="ml-auto opacity-70">
							{fmt(state.event.estimate)} / {fmt(state.event.cap)}
						</span>
					) : (
						<span className="ml-auto opacity-70">{fmt(state.event?.estimate)} tok</span>
					)}
					{state.event?.latencyMs ? <span className="opacity-60">{state.event.latencyMs} ms</span> : null}
					{state.event?.reason && <span className="truncate text-amber-500">{state.event.reason}</span>}
				</>
			)}
		</div>
	)
}
