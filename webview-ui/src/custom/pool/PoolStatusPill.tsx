/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { ProviderTrace } from "@shared/pool-trace"
import { CheckIcon, ChevronDownIcon, XIcon, ZapIcon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"

const fmt = (n?: number) => (n ? (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`) : "—")

/**
 * Phase 2 "Pool Map": the header pill opens an explorable view of the free-key
 * pool — per-provider budget bar, last model, last outcome and latency, all
 * derived from the same `provider_trace` events that drive the inline pulse.
 */
export const PoolStatusPill = () => {
	const { keys } = useOmniRoute()
	const { clineMessages, navigateToSettings } = useExtensionState() as {
		navigateToSettings?: (section?: string) => void
		clineMessages?: Array<{ say?: string; text?: string }>
	}
	const [open, setOpen] = useState(false)
	// The pill lives inside overflow-hidden containers (TaskHeader + .vd-hud), so
	// an absolutely positioned dropdown gets clipped. We portal the popover to
	// <body> with fixed positioning and clamp it to the viewport instead.
	const btnRef = useRef<HTMLButtonElement>(null)
	const popRef = useRef<HTMLDivElement>(null)
	const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)

	const reposition = useCallback(() => {
		const el = btnRef.current
		if (!el) return
		const r = el.getBoundingClientRect()
		const width = Math.min(320, window.innerWidth - 16)
		let left = r.right - width
		if (left < 8) left = 8
		if (left + width > window.innerWidth - 8) left = window.innerWidth - 8 - width
		const top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 120))
		const maxHeight = Math.max(160, window.innerHeight - top - 12)
		setPos({ top, left, width, maxHeight })
	}, [])

	useEffect(() => {
		if (!open) return
		reposition()
		window.addEventListener("resize", reposition)
		window.addEventListener("scroll", reposition, true)
		return () => {
			window.removeEventListener("resize", reposition)
			window.removeEventListener("scroll", reposition, true)
		}
	}, [open, reposition])

	useEffect(() => {
		if (!open) return
		const onDown = (e: MouseEvent) => {
			const target = e.target as Node
			if (btnRef.current?.contains(target) || popRef.current?.contains(target)) return
			setOpen(false)
		}
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setOpen(false)
		}
		document.addEventListener("mousedown", onDown)
		document.addEventListener("keydown", onKey)
		return () => {
			document.removeEventListener("mousedown", onDown)
			document.removeEventListener("keydown", onKey)
		}
	}, [open])

	/** Most recent trace per provider (walk backwards, newest wins). */
	const health = useMemo(() => {
		const map = new Map<string, { trace: ProviderTrace; event: ProviderTrace["events"][number] }>()
		const messages = clineMessages ?? []
		for (let i = messages.length - 1; i >= 0; i--) {
			const m = messages[i]
			if (m.say !== "provider_trace" || !m.text) continue
			let parsed: ProviderTrace | undefined
			try {
				parsed = JSON.parse(m.text) as ProviderTrace
			} catch {
				continue
			}
			for (const e of parsed.events) {
				if (map.has(e.provider)) continue
				map.set(e.provider, { trace: parsed, event: e })
			}
		}
		return map
	}, [clineMessages])

	if (!keys || keys.length === 0) {
		return null
	}
	const auto = true
	const providers = Array.from(new Set(keys.map((k) => k.provider)))

	return (
		<div className="relative">
			<button
				aria-expanded={open}
				className="mx-1 inline-flex items-center gap-1 rounded-full border border-(--vscode-focusBorder)/50 bg-transparent px-1.5 py-0.25 text-xs hover:border-(--vscode-focusBorder)"
				onClick={() => setOpen((v) => !v)}
				ref={btnRef}
				title="VdevAI free pool — click for details"
				type="button">
				<ZapIcon className="size-3 text-(--vscode-charts-yellow)" />
				<span className="opacity-80">
					{keys.length} key{keys.length === 1 ? "" : "s"}
				</span>
				{auto && (
					<span className="rounded bg-(--vscode-focusBorder)/20 px-1 text-[10px] uppercase tracking-wide">auto</span>
				)}
				<ChevronDownIcon className="size-3 opacity-60" />
			</button>

			{open &&
				pos &&
				typeof document !== "undefined" &&
				createPortal(
					<div
						className="rounded-md border border-(--vscode-panel-border) bg-(--vscode-editorWidget-background) p-2 text-xs shadow-lg"
						ref={popRef}
						style={{
							position: "fixed",
							top: pos.top,
							left: pos.left,
							width: pos.width,
							maxHeight: pos.maxHeight,
							overflowY: "auto",
							zIndex: 9999,
						}}>
						<div className="mb-1.5 flex items-center justify-between opacity-70">
							<span className="font-medium">VdevAI free pool</span>
							<span>{auto ? "auto-failover on" : "auto-failover off"}</span>
						</div>
						{providers.map((provider) => {
							const h = health.get(provider)
							const event = h?.event
							const cap = event?.cap
							const est = event?.estimate
							const used = cap && est ? Math.max(0.02, Math.min(1, est / cap)) : 0
							const ok = event?.kind === "success"
							const failed = event?.kind === "error"
							return (
								<div className="mb-1.5 rounded border border-(--vscode-panel-border) px-2 py-1.5" key={provider}>
									<div className="flex items-center gap-1.5">
										{ok ? (
											<CheckIcon className="size-3 text-emerald-500" />
										) : failed ? (
											<XIcon className="size-3 text-red-400" />
										) : (
											<span className="size-3 text-center opacity-50">·</span>
										)}
										<span className="font-mono font-medium">{provider}</span>
										{event?.model && <span className="truncate font-mono opacity-60">{event.model}</span>}
										{event?.latencyMs ? (
											<span className="ml-auto font-mono opacity-60">{event.latencyMs} ms</span>
										) : null}
									</div>
									<div className="mt-1 flex items-center gap-1.5">
										<span className="relative inline-block h-1.5 flex-1 overflow-hidden rounded-full bg-black/25">
											<span
												className={`absolute inset-y-0 left-0 ${
													failed
														? "bg-red-500/80"
														: ok
															? "bg-emerald-500/80"
															: "bg-(--vscode-focusBorder)"
												}`}
												style={{ width: `${used * 100}%` }}
											/>
										</span>
										<span className="font-mono opacity-70">
											{fmt(est)}/{fmt(cap)}
										</span>
									</div>
									{event?.reason && <div className="mt-0.5 truncate opacity-60">{event.reason}</div>}
								</div>
							)
						})}
						{Array.from(health.values()).some(
							(h) => h.event.cap && h.event.estimate && h.event.estimate / h.event.cap > 0.85,
						) && (
							<button
								className="mt-1 w-full rounded bg-amber-500/15 px-2 py-1 text-left text-[11px] text-amber-500 hover:bg-amber-500/25"
								onClick={() => navigateToSettings?.("about")}
								type="button">
								This key is running at its token cap — see Pro plans →
							</button>
						)}
						<div className="mt-1 opacity-50">bars = last request size vs that provider's token cap</div>
					</div>,
					document.body,
				)}
		</div>
	)
}
