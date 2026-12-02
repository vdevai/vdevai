/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeButton, VSCodeTextField } from "@vscode/webview-ui-toolkit/react"
import { ChevronDownIcon, GripVerticalIcon, PlusIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { DEFAULT_KEY_ROTATION_PROVIDERS, getProviderPreset, PROVIDER_PRESETS } from "@/custom/brand"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"

type Slot = {
	/** Stable react key, independent of provider so the same provider can repeat. */
	uid: string
	provider: string
	/** Key text being typed (never persisted until Save & test passes). */
	value: string
	/** Id of the pool entry created for this slot, once saved. */
	savedId?: string
	/** Custom endpoint only: URL + model travel with this key. */
	baseUrl?: string
	model?: string
	message?: string
	pending?: boolean
}

const uid = () => `slot_${Math.random().toString(36).slice(2, 9)}`

const labelFor = (provider: string) => PROVIDER_PRESETS.find((p) => p.id === provider)?.label ?? provider

/**
 * Key rotation board.
 *
 * The free plan's selling point: you supply several provider keys and *you* decide
 * which one is tried first. Everything is visible before a key is filled in — rows
 * can be reordered by dragging, removed, or added, and the order is persisted to
 * the key pool so failover follows exactly what is shown here.
 */
export const KeyRotationBoard = ({
	variant = "onboarding",
	onChange,
}: {
	variant?: "onboarding" | "settings"
	onChange?: () => void
} = {}) => {
	const { keys, busy, saveAndTestKey, removeKey, reorderKeys } = useOmniRoute()

	const [slots, setSlots] = useState<Slot[]>([])
	const [dragging, setDragging] = useState<string | null>(null)
	const [overUid, setOverUid] = useState<string | null>(null)

	// Seed the board with the five default providers so the plan is visible
	// before any key exists. The full provider list stays available in the
	// dropdown and via "Add another key"; saved keys for other providers are
	// appended below during hydration so existing rotations never disappear.
	useEffect(() => {
		setSlots((current) =>
			current.length > 0 ? current : DEFAULT_KEY_ROTATION_PROVIDERS.map((p) => ({ uid: uid(), provider: p.id, value: "" })),
		)
	}, [])

	// Attach saved pool entries to slots (provider match, one entry per slot) and,
	// on first hydration, adopt the *persisted* failover order instead of the
	// preset order — otherwise a saved drag order appears to reset on reopen.
	const orderApplied = useRef(false)
	useEffect(() => {
		setSlots((current) => {
			const claimed = new Set(current.map((s) => s.savedId).filter(Boolean) as string[])
			const pool = [...keys].sort((a, b) => Number(a.order) - Number(b.order))

			let next = current.map((slot) => {
				if (slot.savedId) return slot
				const match = pool.find((k) => k.provider === slot.provider && !claimed.has(k.id))
				if (!match) return slot
				claimed.add(match.id)
				return { ...slot, savedId: match.id }
			})

			// Saved keys for providers outside the five default rows must remain
			// visible (and removable/reorderable); append one row per orphan key.
			const attached = new Set(next.map((slot) => slot.savedId).filter(Boolean) as string[])
			for (const key of pool) {
				if (attached.has(key.id)) continue
				next.push({ uid: uid(), provider: key.provider, value: "", savedId: key.id })
				attached.add(key.id)
			}

			if (!orderApplied.current && keys.length > 0) {
				const rank = new Map(pool.map((k, index) => [k.id, index]))
				const rankOf = (slot: Slot) =>
					slot.savedId && rank.has(slot.savedId) ? (rank.get(slot.savedId) as number) : Number.MAX_SAFE_INTEGER
				next = [...next].sort((a, b) => rankOf(a) - rankOf(b))
				orderApplied.current = true
			}

			return next
		})
	}, [keys])

	/** Persist the visible order for every slot that actually has a key. */
	const persistOrder = useCallback(
		(next: Slot[]) => {
			const ids = next.map((s) => s.savedId).filter(Boolean) as string[]
			if (ids.length > 1) void reorderKeys(ids)
		},
		[reorderKeys],
	)

	const patch = (slotUid: string, changes: Partial<Slot>) =>
		setSlots((current) => current.map((s) => (s.uid === slotUid ? { ...s, ...changes } : s)))

	/** Custom endpoints need a URL (and usually a model) before the key can be tested. */
	const canSave = (slot: Slot) => {
		const preset = getProviderPreset(slot.provider)
		if (preset?.requiresBaseUrl && !(slot.baseUrl ?? "").trim()) return false
		if (preset?.requiresModel && !(slot.model ?? "").trim()) return false
		return Boolean(slot.value.trim())
	}

	const save = async (slotUid: string) => {
		const slot = slots.find((s) => s.uid === slotUid)
		if (!slot || !canSave(slot)) return
		patch(slotUid, { pending: true, message: "" })
		const result = await saveAndTestKey(slot.provider, slot.value.trim(), {
			baseUrl: slot.baseUrl,
			model: slot.model,
		})
		patch(slotUid, { pending: false, message: result.message, value: result.ok ? "" : slot.value })
		if (result.ok) onChange?.()
	}

	const removeSlot = async (slotUid: string) => {
		const slot = slots.find((s) => s.uid === slotUid)
		if (!slot) return
		if (slot.savedId) await removeKey(slot.savedId)
		const next = slots.filter((s) => s.uid !== slotUid)
		setSlots(next)
		void persistOrder(next)
		if (slot.savedId) onChange?.()
	}

	const addSlot = () =>
		setSlots((current) => {
			const used = new Set(current.map((slot) => slot.provider))
			const nextProvider = PROVIDER_PRESETS.find((preset) => !used.has(preset.id)) ?? PROVIDER_PRESETS[0]
			return [...current, { uid: uid(), provider: nextProvider.id, value: "" }]
		})

	const move = (fromUid: string, toUid: string) => {
		if (fromUid === toUid) return
		const from = slots.findIndex((s) => s.uid === fromUid)
		const to = slots.findIndex((s) => s.uid === toUid)
		if (from < 0 || to < 0) return
		const next = [...slots]
		const [moved] = next.splice(from, 1)
		next.splice(to, 0, moved)
		setSlots(next)
		void persistOrder(next)
	}

	const readyCount = useMemo(() => slots.filter((s) => s.savedId).length, [slots])
	const hasKeyInput = useMemo(() => slots.some((s) => s.value.trim()), [slots])

	return (
		<div className="vd-rot">
			<div className="vd-rot-head">
				<div>
					<div className="vd-rot-kicker">{variant === "settings" ? "Failover order" : "Free plan · key rotation"}</div>
					<div className="vd-rot-title">
						<ShieldCheckIcon className="size-3.5" /> Your failover order
					</div>
					<div className="vd-rot-sub">
						{variant === "settings"
							? "Drag any row to set which key is tried first. Rate-limited keys are skipped automatically, in this order."
							: "When one key hits a rate limit, VdevAI retries on the next one — top to bottom. Drag any row to choose which key is used first."}
					</div>
				</div>
				<span className="vd-rot-count">
					{readyCount}/{slots.length} ready
				</span>
			</div>

			<ol className="vd-rot-list">
				{slots.map((slot, index) => {
					const preset = getProviderPreset(slot.provider)
					const ready = Boolean(slot.savedId)
					return (
						<li
							className={`vd-rot-row ${dragging === slot.uid ? "vd-rot-row--dragging" : ""} ${
								overUid === slot.uid ? "vd-rot-row--over" : ""
							} ${ready ? "vd-rot-row--ready" : ""}`}
							draggable
							key={slot.uid}
							onDragEnd={() => {
								setDragging(null)
								setOverUid(null)
							}}
							onDragOver={(e) => {
								e.preventDefault()
								setOverUid(slot.uid)
							}}
							onDragStart={() => setDragging(slot.uid)}
							onDrop={(e) => {
								e.preventDefault()
								if (dragging) move(dragging, slot.uid)
								setDragging(null)
								setOverUid(null)
							}}>
							<span className="vd-rot-grip" title="Drag to reorder">
								<GripVerticalIcon className="size-3.5" />
							</span>
							<span className="vd-rot-index">{index + 1}</span>

							<div className="vd-rot-main">
								<div className="vd-rot-provider">
									<select
										className="vd-rot-select"
										onChange={(e) => patch(slot.uid, { provider: e.target.value })}
										value={slot.provider}>
										{PROVIDER_PRESETS.map((p) => (
											<option key={p.id} value={p.id}>
												{p.label}
											</option>
										))}
									</select>
									{ready && <span className="vd-rot-ready">ready</span>}
								</div>

								{ready ? (
									<div className="vd-rot-saved">
										{keys.find((k) => k.id === slot.savedId)?.maskedKey ?? "saved key"}
									</div>
								) : (
									<div className="flex flex-col gap-1.5">
										{preset?.requiresBaseUrl && (
											<div className="vd-rot-input">
												<input
													className="vd-rot-url"
													onChange={(e) => patch(slot.uid, { baseUrl: e.target.value })}
													placeholder="Base URL (http://localhost:1234/v1)"
													value={slot.baseUrl ?? ""}
												/>
											</div>
										)}
										{preset?.requiresModel && (
											<div className="vd-rot-input">
												<input
													className="vd-rot-url"
													onChange={(e) => patch(slot.uid, { model: e.target.value })}
													placeholder="Model id (e.g. qwen2.5-coder:7b)"
													value={slot.model ?? ""}
												/>
											</div>
										)}
										<div className="vd-rot-input">
											<VSCodeTextField
												className="flex-1"
												onInput={(e) => patch(slot.uid, { value: (e.target as HTMLInputElement).value })}
												placeholder={`Paste ${labelFor(slot.provider)} API key`}
												type="password"
												value={slot.value}
											/>
											<VSCodeButton
												disabled={busy || slot.pending || !canSave(slot)}
												onClick={() => void save(slot.uid)}>
												{slot.pending ? "Testing…" : "Save & test"}
											</VSCodeButton>
										</div>
									</div>
								)}

								{slot.message && (
									<div className={`vd-rot-msg ${ready ? "" : "vd-rot-msg--warn"}`}>{slot.message}</div>
								)}
							</div>

							<button
								aria-label="Remove from rotation"
								className="vd-rot-remove"
								onClick={() => void removeSlot(slot.uid)}
								title="Remove from rotation"
								type="button">
								<Trash2Icon className="size-3.5" />
							</button>
						</li>
					)
				})}
			</ol>

			<div className="vd-rot-foot">
				<button className="vd-rot-add" onClick={addSlot} type="button">
					<PlusIcon className="size-3.5" /> Add another key
				</button>
				<span className="vd-rot-hint">
					{hasKeyInput
						? "Unsaved keys are not part of the rotation yet."
						: "Blank rows are ignored until a key is saved."}
				</span>
			</div>

			<div className="vd-rot-legend">
				<ChevronDownIcon className="size-3" /> order shown here is the order used at runtime
			</div>
		</div>
	)
}

export default KeyRotationBoard
