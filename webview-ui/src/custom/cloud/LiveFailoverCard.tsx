/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { ArrowRightIcon, ChevronDownIcon, ChevronUpIcon, KeyRoundIcon } from "lucide-react"
import { useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { getProviderPreset, UI_BRAND } from "@/custom/brand"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"
import "./LiveFailoverCard.css"

/**
 * Welcome-screen replacement for the old Cloud upsell: shows the user's actual
 * free rotation first, then a quiet optional path to Pro at the bottom.
 *
 * `minimized` renders a one-line "paused" state, used when VdevAI Cloud is the
 * active provider so the rotation is visible but not mistaken for the live path.
 * Both states share the same chevron toggle, so the card collapses and expands
 * from one predictable control (no separate "Show" label).
 */
export const LiveFailoverCard = ({ minimized = false }: { minimized?: boolean } = {}) => {
	const { keys } = useOmniRoute()
	const { ollamaEnabled, navigateToSettings } = useExtensionState()
	const [expanded, setExpanded] = useState(!minimized)
	const orderedKeys = [...keys].sort((a, b) => Number(a.order) - Number(b.order))

	const toggle = (
		<button
			aria-expanded={expanded}
			aria-label={expanded ? "Collapse free rotation" : "Expand free rotation"}
			className="vd-live-toggle"
			onClick={() => setExpanded((value) => !value)}
			title={expanded ? "Collapse free rotation" : "Expand free rotation"}
			type="button">
			{expanded ? <ChevronUpIcon className="size-3" /> : <ChevronDownIcon className="size-3" />}
		</button>
	)

	if (!expanded) {
		return (
			<section className="vd-live-card vd-live-card--minimized" data-testid="live-failover-minimized">
				<div className="vd-live-head">
					<div className="vd-live-kicker">
						<KeyRoundIcon className="size-3" /> Free rotation
					</div>
					{toggle}
				</div>
				<p className="vd-live-min-note">
					{minimized ? "Paused while VdevAI Cloud is active" : "Collapsed"} · {orderedKeys.length} key
					{orderedKeys.length === 1 ? "" : "s"} ready if you switch back.
				</p>
			</section>
		)
	}

	return (
		<section className="vd-live-card">
			<div className="vd-live-head">
				<div>
					<div className="vd-live-kicker">
						<KeyRoundIcon className="size-3" /> Free rotation
					</div>
					<h2 className="vd-live-title">Live Failover Chain</h2>
				</div>
				<div className="vd-live-head-actions">
					<button className="vd-live-manage" onClick={() => navigateToSettings("omniroute")} type="button">
						Manage
					</button>
					{toggle}
				</div>
			</div>

			<div className="vd-live-list">
				{orderedKeys.map((key, index) => (
					<div className="vd-live-row" key={key.id}>
						<span className="vd-live-rank">{index + 1}</span>
						<span className="vd-live-name">{getProviderPreset(key.provider)?.label ?? key.provider}</span>
						<span className="vd-live-role">{index === 0 ? "PRIMARY" : "AUTO-HOP"}</span>
						<span className="vd-live-status">● ACTIVE</span>
					</div>
				))}
				{ollamaEnabled === true && (
					<div className="vd-live-row vd-live-row--ollama">
						<span className="vd-live-rank">◎</span>
						<span className="vd-live-name">Local Ollama</span>
						<span className="vd-live-role">LAST RESORT</span>
						<span className="vd-live-status vd-live-status--indigo">● OFFLINE NET</span>
					</div>
				)}
				{orderedKeys.length === 0 && ollamaEnabled !== true && (
					<div className="vd-live-empty">
						No keys in rotation yet.{" "}
						<button className="vd-live-empty-link" onClick={() => navigateToSettings("omniroute")} type="button">
							Add free keys
						</button>
					</div>
				)}
			</div>

			<div className="vd-live-pills">
				<span>{orderedKeys.length} keys active</span>
				<span>Rotation ready</span>
				<span>Free forever</span>
			</div>

			<p className="vd-live-note">
				Want zero setup? <strong>VdevAI Cloud</strong> can run hosted AI-AUTO and DEEP for you from $7.99/mo. Your free
				rotation keeps working either way.{" "}
				<a href={`${UI_BRAND.cloudAppUrl}/plans`}>
					Explore Pro <ArrowRightIcon className="size-2.5" />
				</a>
			</p>
		</section>
	)
}

export default LiveFailoverCard
