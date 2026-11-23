/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import type { Mode } from "@shared/storage/types"
import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import { UI_BRAND } from "@/custom/brand"
import { useCloud } from "@/custom/cloud/useCloud"

interface VdevCloudProviderProps {
	currentMode: Mode
	isPopup?: boolean
	showModelOptions: boolean
}

/**
 * Provider form for paid plans. Sign-in and routing mode live in
 * Settings → Plan & Usage; this keeps the API dropdown compact.
 */
export const VdevCloudProvider = (_props: VdevCloudProviderProps) => {
	const { state, plans, busy, error, startLogin, signOut } = useCloud({ autoRefresh: false })
	const login = state.login
	const plan = plans.find((candidate) => candidate.id === state.plan)

	return (
		<div className="flex flex-col gap-3">
			{error && <p className="text-xs text-red-400 m-0">{error}</p>}

			{state.signedIn ? (
				<>
					<div className="text-xs">
						<div className="font-medium">{state.email || state.name || "Signed in"}</div>
						<div className="text-description">
							Plan: {plan?.label ?? state.plan} · routing: {state.routingMode.toUpperCase()}
							{plan?.contextCapTokens ? ` · ${Math.round(plan.contextCapTokens / 1000)}k context` : ""}
						</div>
					</div>
					<div className="flex gap-2">
						<button
							className="vdev-secondary-btn px-3 py-1.5 text-xs font-semibold"
							disabled={busy}
							onClick={() => void signOut()}
							type="button">
							Sign out
						</button>
						<a className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold" href={`${UI_BRAND.cloudAppUrl}/plans`}>
							Manage plan
						</a>
					</div>
					<p className="text-xs text-description m-0">
						AI-AUTO / DEEP and usage live in <strong>Settings → Plan & Usage</strong>.
					</p>
				</>
			) : login ? (
				<>
					<p className="text-xs text-description m-0">Enter this code on the sign-in page:</p>
					<div className="rounded-md border border-border-panel bg-white/2 px-3 py-2 text-center font-mono text-xl tracking-[0.2em]">
						{login.userCode}
					</div>
					<VSCodeButtonLink href={login.verificationUriComplete || login.verificationUri}>
						Open sign-in page
					</VSCodeButtonLink>
				</>
			) : (
				<>
					<VSCodeButton disabled={busy} onClick={() => void startLogin()}>
						Sign in to VdevAI Cloud
					</VSCodeButton>
					<p className="text-xs text-description m-0">
						Pro routes AI-AUTO and DEEP server-side, with a premium DEEP model picker. The free BYOK/local plan is
						unchanged.
					</p>
				</>
			)}
		</div>
	)
}

export default VdevCloudProvider
