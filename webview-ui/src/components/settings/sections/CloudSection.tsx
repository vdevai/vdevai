/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import PROVIDERS from "@shared/providers/providers.json"
import { VSCodeButton, VSCodeDivider } from "@vscode/webview-ui-toolkit/react"
import { CloudIcon } from "lucide-react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import Section from "@/components/settings/Section"
import { normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UI_BRAND } from "@/custom/brand"
import { RoutingModeSelector } from "@/custom/cloud/RoutingModeSelector"
import { UsageMeter } from "@/custom/cloud/UsageMeter"
import { estimateHoursRemaining, PLAN_MODES, useCloud } from "@/custom/cloud/useCloud"

interface CloudSectionProps {
	renderSectionHeader?: (tabId: string) => JSX.Element | null
}

/** Settings → Plan & Usage: sign-in, quota and routing mode. */
export const CloudSection = ({ renderSectionHeader }: CloudSectionProps) => {
	const { state, plans, busy, error, startLogin, signOut, setRoutingMode, setManualModel, createCheckout, createPortal } =
		useCloud()
	const login = state.login
	const plan = plans.find((candidate) => candidate.id === state.plan)
	const availableModes = plan?.modes ?? PLAN_MODES[state.plan] ?? []
	const { apiConfiguration, mode, navigateToSettings } = useExtensionState()
	const { selectedProvider } = normalizeApiConfiguration(apiConfiguration, mode)
	const selectedProviderLabel =
		PROVIDERS.list.find((provider) => provider.value === selectedProvider)?.label ?? selectedProvider
	const usingAnotherProvider = state.signedIn && selectedProvider !== "vdevai-cloud"

	return (
		<div>
			{renderSectionHeader?.("cloud")}
			<Section>
				<div className="flex flex-col gap-4 px-1">
					<div className="flex items-start justify-between gap-3">
						<div>
							<div className="font-medium">VdevAI Cloud</div>
							<p className="text-xs text-description mt-1 mb-0">
								Server-side AUTO / DEEP routing, quotas and provider failover. The free BYOK/local plan is
								unchanged.
							</p>
						</div>
						{state.signedIn && (
							<span className="rounded-full border border-border-panel px-2 py-0.5 text-xs whitespace-nowrap">
								{plan?.label ?? state.plan}
							</span>
						)}
					</div>

					{usingAnotherProvider && (
						<Alert
							className="mb-0"
							data-testid="cloud-plan-not-using-cloud"
							icon={<CloudIcon className="size-4" />}
							isDismissible={false}
							title="Your Cloud plan is not active for tasks"
							variant="default">
							<AlertDescription>
								<p className="m-0 text-xs">
									You are signed in to VdevAI Cloud, but the selected API provider is{" "}
									<strong>{selectedProviderLabel}</strong>. Tasks will use {selectedProviderLabel}, not your
									Cloud plan.
								</p>
								<div className="mt-2">
									<VSCodeButton appearance="secondary" onClick={() => navigateToSettings("api-config")}>
										Open AI Providers
									</VSCodeButton>
								</div>
							</AlertDescription>
						</Alert>
					)}

					{error && <p className="text-xs text-red-400 m-0">{error}</p>}

					{!state.signedIn && (
						<div className="flex flex-col gap-3">
							{login ? (
								<>
									<p className="text-xs text-description m-0">
										Enter this code on the sign-in page, or open it directly:
									</p>
									<div className="rounded-md border border-border-panel bg-white/2 px-4 py-3 text-center">
										<div className="font-mono text-2xl tracking-[0.25em]">{login.userCode}</div>
									</div>
									<VSCodeButtonLink href={login.verificationUriComplete || login.verificationUri}>
										Open sign-in page
									</VSCodeButtonLink>
									<p className="text-xs text-description m-0">Waiting for approval…</p>
								</>
							) : (
								<>
									<VSCodeButton disabled={busy} onClick={() => void startLogin()}>
										Sign in to VdevAI Cloud
									</VSCodeButton>
									<p className="text-xs text-description m-0">
										A browser window opens; approve the device, then return here. No password is stored in the
										extension.
									</p>
								</>
							)}
						</div>
					)}

					{state.signedIn && (
						<>
							<div className="flex items-center justify-between gap-3">
								<div className="text-xs">
									<div className="font-medium">{state.email || state.name || "Signed in"}</div>
									<div className="text-description">
										Plan: {plan?.label ?? state.plan}
										{plan?.priceUsd ? ` · $${plan.priceUsd.toFixed(2)}/mo` : ""}
									</div>
								</div>
								<button
									className="vdev-secondary-btn px-3 py-1.5 text-xs font-semibold"
									disabled={busy}
									onClick={() => void signOut()}
									type="button">
									Sign out
								</button>
							</div>

							<VSCodeDivider />

							<div className="flex flex-col gap-3">
								<div className="font-medium text-sm">Usage</div>
								<UsageMeter
									hoursRemaining={estimateHoursRemaining(state.usage?.fiveHour?.remainingUsd, state.plan, 5)}
									label="5-hour window"
									window={state.usage?.fiveHour}
								/>
								<UsageMeter
									hoursRemaining={estimateHoursRemaining(state.usage?.monthly?.remainingUsd, state.plan)}
									label="This month"
									window={state.usage?.monthly}
								/>
								<p className="text-xs text-description m-0">
									If the cloud allowance runs out, your task continues on your free BYOK / Ollama rotation until
									the window resets.
								</p>
							</div>

							<VSCodeDivider />

							<div className="flex flex-col gap-2">
								<div className="font-medium text-sm">Routing mode</div>
								<RoutingModeSelector
									availableModes={availableModes}
									disabled={busy}
									onChange={(mode) => void setRoutingMode(mode)}
									value={state.routingMode || "auto"}
								/>
								{plan?.manualOverride && (
									<label className="flex flex-col gap-1">
										<span className="text-xs font-medium">Manual model override</span>
										<select
											className="w-full rounded border border-border-panel bg-(--vscode-dropdown-background) px-2 py-1.5 text-xs text-(--vscode-dropdown-foreground)"
											disabled={busy}
											onChange={(event) => void setManualModel(event.target.value)}
											value={state.manualModel ?? ""}>
											<option value="">Automatic ({state.routingMode.toUpperCase()})</option>
											{(state.manualModels ?? []).map((model) => (
												<option key={model.id} value={model.id}>
													{model.label}
													{model.quality ? ` · ${model.quality}` : ""}
												</option>
											))}
										</select>
										<span className="text-xs text-description">
											Overrides the routing mode for every request. Max only; the server still enforces the
											allowlist.
										</span>
									</label>
								)}
							</div>

							<VSCodeDivider />

							<div className="flex flex-col gap-2">
								<p className="text-xs text-description m-0">
									Prompts and completions are never stored by VdevAI Cloud. To use your plan, select{" "}
									<strong>VdevAI Cloud (paid plans)</strong> in Settings → AI Providers.
								</p>
								{state.plan === "free" ? (
									<div className="flex flex-wrap gap-2">
										{plans
											.filter((candidate) => candidate.id !== "free")
											.map((candidate) => (
												<VSCodeButton
													appearance="secondary"
													disabled={busy}
													key={candidate.id}
													onClick={() => void createCheckout(candidate.id)}>
													{candidate.label} ${candidate.priceUsd.toFixed(2)}
												</VSCodeButton>
											))}
									</div>
								) : (
									<div className="flex flex-wrap gap-2">
										<button
											className="vdev-brand-btn flex-1 px-4 py-2 text-xs font-semibold"
											disabled={busy}
											onClick={() => void createPortal()}
											type="button">
											Manage billing
										</button>
										<VSCodeButtonLink href={`${UI_BRAND.cloudAppUrl}/plans`}>Change plan</VSCodeButtonLink>
									</div>
								)}
								<a className="text-xs text-description underline" href={`${UI_BRAND.cloudAppUrl}/plans`}>
									Compare monthly budgets and estimated hours
								</a>
							</div>
						</>
					)}
				</div>
			</Section>
		</div>
	)
}

export default CloudSection
