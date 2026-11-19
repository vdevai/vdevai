/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { CloudPlan, CloudState } from "@shared/proto/cline/cloud"
import { EmptyRequest, StringRequest } from "@shared/proto/cline/common"
import { useCallback, useEffect, useRef, useState } from "react"
import { CloudServiceClient } from "@/services/grpc-client"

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

export const PLAN_MODES: Record<string, string[]> = {
	free: [],
	starter: ["auto"],
	pro: ["auto", "deep"],
	max: ["auto", "deep"],
}

/**
 * Mirrors the server's conservative cost-per-active-hour assumptions so the
 * sidebar can show "hours left" next to the precise USD meter. The server is
 * authoritative; this is display-only and deliberately under-promises.
 */
export const PLAN_HOURLY_COST_USD: Record<string, number> = {
	free: 0,
	starter: 0.06,
	pro: 0.065,
	max: 0.065,
}

export function estimateHoursRemaining(
	remainingUsd: number | undefined,
	plan: string,
	capHours = Number.POSITIVE_INFINITY,
): number {
	const hourly = PLAN_HOURLY_COST_USD[plan] ?? 0
	if (hourly <= 0 || !remainingUsd || remainingUsd <= 0) {
		return 0
	}
	return Math.min(capHours, Math.round((remainingUsd / hourly) * 10) / 10)
}

export function useCloud(options: { autoRefresh?: boolean } = {}) {
	const [state, setState] = useState<CloudState>(EMPTY_STATE)
	const [plans, setPlans] = useState<CloudPlan[]>([])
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
			setPlans(result.plans ?? [])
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
