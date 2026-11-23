/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import PROVIDERS from "@shared/providers/providers.json"
import { VSCodeButton, VSCodeDivider } from "@vscode/webview-ui-toolkit/react"
import { CloudIcon } from "lucide-react"
import { useState } from "react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import Section from "@/components/settings/Section"
import { normalizeApiConfiguration } from "@/components/settings/utils/providerUtils"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { UI_BRAND } from "@/custom/brand"
import { addonCredits, creditsForTopupUsd, formatCredits } from "@/custom/cloud/credits"
import { RoutingModeSelector } from "@/custom/cloud/RoutingModeSelector"
import { UsageMeter } from "@/custom/cloud/UsageMeter"
import { getAvailableModes, useCloud } from "@/custom/cloud/useCloud"

interface CloudSectionProps {
	renderSectionHeader?: (tabId: string) => JSX.Element | null
}

/** Settings → Plan & Usage: sign-in, quota and routing mode. */
export const CloudSection = ({ renderSectionHeader }: CloudSectionProps) => {
	const {
		state,
		plans,
		catalogStale,
		busy,
		error,
		startLogin,
		signOut,
		setRoutingMode,
		setManualModel,
		createCheckout,
		createPortal,
	} = useCloud()
	const login = state.login
	const plan = plans.find((candidate) => candidate.id === state.plan)
	const availableModes = getAvailableModes(state.plan, plan?.modes)
	const { apiConfiguration, mode, navigateToSettings } = useExtensionState()
	const [addonPack, setAddonPack] = useState(10)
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
								Server-side AI-AUTO + DEEP routing, quotas and provider failover. The free BYOK/local plan is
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

					{catalogStale && (
						<Alert
							className="mb-0"
							data-testid="cloud-catalog-stale"
							icon={<CloudIcon className="size-4" />}
							isDismissible={false}
							title="Cloud API update required"
							variant="warning">
							<AlertDescription>
								<p className="m-0 text-xs">
									This build expects the Pro-only Cloud catalog, but the API is still returning retired plans.
									Redeploy <strong>api.vdevai.com</strong> to enable the $7.99 Pro plan (AI-AUTO + DEEP) and
									credit packs.
								</p>
							</AlertDescription>
						</Alert>
					)}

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
									{state.plan !== "free" ? (
										<div className="text-description">1,000 VdevAI Credits / month</div>
									) : null}
									<div className="text-description">Prices exclude applicable VAT/sales tax.</div>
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
								<UsageMeter label="5-hour sprint" window={state.usage?.fiveHour} />
								<UsageMeter label="This month" window={state.usage?.monthly} />
								{state.plan !== "free" ? null : (
									<div className="text-[11px] text-description">Add-ons require an active Pro plan.</div>
								)}
								<div className="rounded-md border border-border-panel px-3 py-2 text-xs">
									<div className="flex items-center justify-between gap-2">
										<span className="font-medium">VdevAI Credits balance</span>
										<span className="font-mono">
											{formatCredits(creditsForTopupUsd(state.usage?.topupBalanceUsd))} Credits
										</span>
									</div>
									<p className="text-description mt-1 mb-0">
										Non-expiring add-ons, no sprint caps. An active Pro subscription is required.
									</p>
									<div className="mt-2 flex flex-col gap-1">
										<div className="flex items-center justify-between gap-2">
											<span className="text-description">${addonPack} pack</span>
											<span className="font-mono">+{formatCredits(addonCredits(addonPack))} Credits</span>
										</div>
										<input
											aria-label="VdevAI Credits pack amount"
											className="w-full accent-(--vscode-button-background)"
											disabled={state.plan === "free"}
											max={20}
											min={5}
											onChange={(event) => setAddonPack(Number(event.target.value))}
											step={5}
											type="range"
											value={addonPack}
										/>
									</div>
									<a
										className="mt-1 inline-block underline"
										href={
											state.plan === "free"
												? `${UI_BRAND.cloudAppUrl}/plans`
												: `${UI_BRAND.cloudAppUrl}/usage?pack=${addonPack}`
										}>
										{state.plan === "free"
											? "Choose Pro to buy credits"
											: `Buy $${addonPack} pack · +${formatCredits(addonCredits(addonPack))} Credits`}
									</a>
								</div>
								<p className="text-xs text-description m-0">
									If the cloud credits run out, your task continues on your free BYOK / Ollama rotation until
									the sprint resets.
								</p>
							</div>

							<VSCodeDivider />

							<div className="flex flex-col gap-2">
								<div className="font-medium text-sm">Routing mode</div>
								<RoutingModeSelector
									availableModes={availableModes}
									disabled={busy || catalogStale}
									onChange={(mode) => void setRoutingMode(mode)}
									value={state.routingMode || "auto"}
								/>
								{plan?.manualOverride && state.routingMode === "deep" && (
									<label className="flex flex-col gap-1">
										<span className="text-xs font-medium">Premium model override</span>
										<select
											className="w-full rounded border border-border-panel bg-(--vscode-dropdown-background) px-2 py-1.5 text-xs text-(--vscode-dropdown-foreground)"
											disabled={busy}
											onChange={(event) => void setManualModel(event.target.value)}
											value={state.manualModel ?? ""}>
											<option value="">Automatic (DEEP · DeepSeek V4 Pro)</option>
											{(state.manualModels ?? []).map((model) => (
												<option key={model.id} value={model.id}>
													{model.label}
													{model.quality ? ` · ${model.quality}` : ""}
												</option>
											))}
										</select>
										<span className="text-xs text-description">
											DEEP mode only. The server still enforces the premium allowlist.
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
													disabled={busy || catalogStale}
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
									Compare VdevAI Credits and add-ons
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
