/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { type CloudPlan, type CloudState } from "@shared/proto/cline/cloud"
import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import { useCallback, useEffect, useRef, useState } from "react"
import { CloudServiceClient } from "@/services/grpc-client"
import { PLAN_MODES, reconcileCloudPlans } from "./planModes"

const EMPTY_STATE: CloudState = {
	signedIn: false,
	plan: "free",
	routingMode: "auto",
	manualModels: [],
	manualModel: "",
}

const CLOUD_STATE_EVENT = "vdevai:cloud-state"

const publishCloudState = (next: CloudState) => {
	if (typeof window !== "undefined") {
		window.dispatchEvent(new CustomEvent<CloudState>(CLOUD_STATE_EVENT, { detail: next }))
	}
}

/**
 * Routing modes included per plan: AI-AUTO and DEEP on Pro. DEEP also unlocks
 * the premium model picker. Re-exported from `./planModes` so existing imports
 * keep working.
 */
export { getAvailableModes, PLAN_MODES } from "./planModes"

/**
 * Mirrors the server's cost-per-active-hour assumptions so the sidebar can show
 * "hours left" next to the precise USD meter. AUTO is the logged 160k-capped
 * burn rate; DEEP is DeepSeek V4 Pro at the 128k client context.
 */
export const PLAN_HOURLY_COST_USD: Record<string, { auto: number; deep?: number }> = {
	free: { auto: 0 },
	pro: { auto: 0.106, deep: 0.24 },
	// Retired ids: normalized to Pro, kept for cached profiles.
	starter: { auto: 0.106 },
	max: { auto: 0.106, deep: 0.24 },
}

export function estimateHoursRemaining(
	remainingUsd: number | undefined,
	plan: string,
	capHours = Number.POSITIVE_INFINITY,
	mode = "auto",
): number {
	const costs = PLAN_HOURLY_COST_USD[plan]
	const normalized = mode === "deep" ? "deep" : "auto"
	const hourly = normalized === "deep" ? (costs?.deep ?? costs?.auto ?? 0) : (costs?.auto ?? 0)
	if (hourly <= 0 || !remainingUsd || remainingUsd <= 0) {
		return 0
	}
	return Math.min(capHours, Math.round((remainingUsd / hourly) * 10) / 10)
}

export function useCloud(options: { autoRefresh?: boolean } = {}) {
	const [state, setState] = useState<CloudState>(EMPTY_STATE)
	const [plans, setPlans] = useState<CloudPlan[]>([])
	const [catalogStale, setCatalogStale] = useState(false)
	const [busy, setBusy] = useState(false)
	const [ready, setReady] = useState(false)
	const [error, setError] = useState<string | undefined>()
	const pollRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined)

	// Keep every useCloud() instance in sync (settings header + welcome + section)
	// so a Pro sign-in updates the plan pill immediately, not on the next poll.
	useEffect(() => {
		const handler = (event: Event) => {
			const next = (event as CustomEvent<CloudState>).detail
			if (next) {
				setState(next)
				setError(next.error)
			}
		}
		window.addEventListener(CLOUD_STATE_EVENT, handler)
		return () => window.removeEventListener(CLOUD_STATE_EVENT, handler)
	}, [])

	const refresh = useCallback(async () => {
		try {
			const next = await CloudServiceClient.getCloudState(EmptyRequest.create())
			setState(next)
			setError(next.error)
			publishCloudState(next)
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
		} finally {
			setReady(true)
		}
	}, [])

	const loadPlans = useCallback(async () => {
		try {
			const result = await CloudServiceClient.getCloudPlans(EmptyRequest.create())
			const reconciled = reconcileCloudPlans(result.plans ?? [])
			setPlans(reconciled.plans as CloudPlan[])
			setCatalogStale(reconciled.stale)
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
		}
	}, [])

	useEffect(() => {
		void refresh()
		void loadPlans()
		if (options.autoRefresh === false) {
			return
		}
		const timer = setInterval(() => void refresh(), 15_000)
		return () => clearInterval(timer)
	}, [refresh, loadPlans, options.autoRefresh])

	const run = useCallback(async (action: () => Promise<CloudState>) => {
		setBusy(true)
		try {
			const next = await action()
			setState(next)
			setError(next.error)
			publishCloudState(next)
			return next
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
			return undefined
		} finally {
			setBusy(false)
		}
	}, [])

	const startLogin = useCallback(async () => {
		setBusy(true)
		try {
			const challenge = await CloudServiceClient.startDeviceLogin(EmptyRequest.create())
			setState((previous) => ({ ...previous, login: challenge }))
			setError(undefined)
			return challenge
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
			return undefined
		} finally {
			setBusy(false)
		}
	}, [])

	// Poll only while a challenge is outstanding and the account is signed out.
	useEffect(() => {
		const challenge = state.login
		if (!challenge?.deviceCode || state.signedIn) {
			if (pollRef.current) {
				clearInterval(pollRef.current)
				pollRef.current = undefined
			}
			return
		}

		const interval = Math.max(3, Number(challenge.interval || 5)) * 1000
		pollRef.current = setInterval(async () => {
			try {
				const next = await CloudServiceClient.pollDeviceLogin(StringRequest.create({ value: challenge.deviceCode }))
				setState(next)
				setError(next.error)
				publishCloudState(next)
			} catch (e) {
				setError(e instanceof Error ? e.message : String(e))
			}
		}, interval)

		return () => {
			if (pollRef.current) {
				clearInterval(pollRef.current)
				pollRef.current = undefined
			}
		}
	}, [state.login, state.signedIn])

	const signOut = useCallback(
		() =>
			run(async () => {
				const next = await CloudServiceClient.signOut(EmptyRequest.create())
				return next
			}),
		[run],
	)

	const setRoutingMode = useCallback(
		(mode: string) => run(async () => CloudServiceClient.setRoutingMode(StringRequest.create({ value: mode }))),
		[run],
	)

	// Keep the selected mode inside the plan entitlement: a downgrade (or a
	// stale DEEP selection) must fall back to AI-AUTO instead of sending a mode
	// the plan does not include.
	useEffect(() => {
		if (!state.signedIn) {
			return
		}
		const allowed = PLAN_MODES[state.plan] ?? []
		if (state.routingMode !== "auto" && !allowed.includes(state.routingMode)) {
			void setRoutingMode("auto")
		}
	}, [state.signedIn, state.plan, state.routingMode, setRoutingMode])

	const setManualModel = useCallback(
		(modelId: string) => run(async () => CloudServiceClient.setManualModel(StringRequest.create({ value: modelId }))),
		[run],
	)

	const createCheckout = useCallback(async (plan: string) => {
		setBusy(true)
		try {
			const result = await CloudServiceClient.createCheckout(StringRequest.create({ value: plan }))
			setError(undefined)
			return result.value
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
			return undefined
		} finally {
			setBusy(false)
		}
	}, [])

	const createPortal = useCallback(async () => {
		setBusy(true)
		try {
			const result = await CloudServiceClient.createPortal(EmptyRequest.create())
			setError(undefined)
			return result.value
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e))
			return undefined
		} finally {
			setBusy(false)
		}
	}, [])

	return {
		state,
		plans,
		catalogStale,
		busy,
		ready,
		error,
		refresh,
		loadPlans,
		startLogin,
		signOut,
		setRoutingMode,
		setManualModel,
		createCheckout,
		createPortal,
	}
}
