/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import { AlertTriangleIcon, CloudIcon, SparklesIcon, XIcon } from "lucide-react"
import { useState } from "react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import { Alert, AlertDescription } from "@/components/ui/alert"
import type { CloudProviderState } from "./useCloudProviderState"
import "./CloudProviderNotice.css"

interface CloudProviderNoticeProps {
	cloud: CloudProviderState
	className?: string
	context?: "chat" | "settings"
}

const PLAN_LABELS: Record<string, string> = {
	free: "Free",
	pro: "Pro",
}

function planLabel(plan: string | undefined): string {
	if (!plan) return "Free"
	return PLAN_LABELS[plan] ?? plan.charAt(0).toUpperCase() + plan.slice(1)
}

/**
 * Explains the gap between the signed-in Cloud session and the selected API
 * provider. The copy depends on plan × provider:
 *
 *   free + Key Rotation  → Key Rotation works; upsell Cloud routing
 *   free + VdevAI Cloud  → ask to upgrade (Cloud routing requires Pro)
 *   paid + Key Rotation  → reminder that the paid plan is going unused
 *   paid + VdevAI Cloud  → nothing (aligned)
 *   signed out + Cloud   → sign in (blocking)
 *
 * The chat copy is dismissible; the settings copy is not, because that screen
 * owns the provider dropdown and the mismatch should stay visible there.
 */
export const CloudProviderNotice = ({ cloud, className, context = "chat" }: CloudProviderNoticeProps) => {
	const [dismissed, setDismissed] = useState(false)

	if (cloud.status === "checking" || cloud.status === "aligned") {
		return null
	}

	const dismissible = context === "chat"
	if (dismissible && dismissed) {
		return null
	}

	// `pr-8` reserves room for the absolutely positioned close button so long
	// body text never slides underneath it.
	const alertClassName = [className, "vd-cloud-notice", dismissible ? "pr-8" : ""].filter(Boolean).join(" ")
	const closeButton = dismissible ? (
		<button aria-label="Dismiss" className="vd-cloud-notice-close" onClick={() => setDismissed(true)} type="button">
			<XIcon className="size-3.5" />
		</button>
	) : null
	const emailSuffix = cloud.email ? ` as ${cloud.email}` : ""
	const isPaidPlan = Boolean(cloud.plan) && cloud.plan !== "free"

	if (cloud.status === "signin-required") {
		return (
			<Alert
				className={alertClassName}
				data-testid="cloud-provider-signin-required"
				icon={<AlertTriangleIcon className="size-4" />}
				isDismissible={false}
				title="Sign in or change your API provider"
				variant="warning">
				<AlertDescription>
					<p className="m-0 text-xs">
						<strong>VdevAI Cloud</strong> is selected, but you are not signed in.{" "}
						{context === "settings"
							? "Sign in, or choose a different API provider from the API Provider dropdown above."
							: "Sign in to VdevAI Cloud, or change your API provider under Settings → AI Providers."}{" "}
						Tasks cannot run until one of these is done.
					</p>
					{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
					{cloud.login ? (
						<div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
							<span>
								Code: <strong className="font-mono tracking-widest">{cloud.login.userCode}</strong>
							</span>
							<VSCodeButtonLink href={cloud.login.verificationUriComplete || cloud.login.verificationUri}>
								Open sign-in page
							</VSCodeButtonLink>
						</div>
					) : (
						<div className="mt-2 flex flex-wrap gap-2">
							<VSCodeButton disabled={cloud.busy} onClick={() => void cloud.startLogin()}>
								Sign in to VdevAI Cloud
							</VSCodeButton>
							{context === "chat" && (
								<VSCodeButton appearance="secondary" onClick={cloud.openProviderSettings}>
									Change API provider
								</VSCodeButton>
							)}
						</div>
					)}
				</AlertDescription>
				{closeButton}
			</Alert>
		)
	}

	// Free trial: signed in but the one-time GitHub grant has not been claimed.
	if (cloud.status === "trial-available") {
		return (
			<Alert
				className={alertClassName}
				data-testid="cloud-provider-trial-available"
				icon={<SparklesIcon className="size-4" />}
				isDismissible={false}
				title="Unlock 10 free VdevAI Credits"
				variant="warning">
				<AlertDescription>
					<p className="m-0 text-xs">
						GitHub accounts (30+ days old) unlock <strong>10 one-time VdevAI Credits</strong> (AI-AUTO only, 64k
						context) instantly. Signed up with email? You'll get instructions to activate. Or keep your own BYOK /
						local models — free forever.
					</p>

					{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
					<div className="mt-2 flex flex-wrap gap-2">
						<button
							className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
							disabled={cloud.busy}
							onClick={() => void cloud.claimTrial()}
							type="button">
							Claim 10 free credits
						</button>
						{context === "chat" && (
							<VSCodeButton appearance="secondary" onClick={cloud.openProviderSettings}>
								Use my own keys
							</VSCodeButton>
						)}
					</div>
				</AlertDescription>
				{closeButton}
			</Alert>
		)
	}

	// Free trial active: AUTO-only hosted routing while credits remain. Cloud is
	// already the selected provider here (that is why the status is trial-active),
	// so "Use VdevAI Cloud" used to re-write the same value and look dead — point
	// the user at the place that shows the credit balance instead.
	if (cloud.status === "trial-active") {
		const remaining = cloud.trial?.remainingCredits ?? 0
		const granted = cloud.trial?.grantedCredits ?? 0
		return (
			<Alert
				className={alertClassName}
				data-testid="cloud-provider-trial-active"
				icon={<CloudIcon className="size-4" />}
				isDismissible={false}
				title={`Free trial active — ${remaining} VdevAI Credits`}
				variant="default">
				<AlertDescription>
					<p className="m-0 text-xs">
						{remaining}
						{granted > 0 ? ` of ${granted}` : ""} credits left · AI-AUTO only · 64k context · credits never reset.{" "}
						{cloud.trialPoolBusy
							? "Today's shared free pool is full — your credits unlock at 00:00 UTC."
							: "Upgrade to Pro for 1,000 monthly credits and DEEP."}
					</p>
					{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
					<div className="mt-2 flex flex-wrap gap-2">
						<button
							className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
							onClick={cloud.openCloudSettings}
							type="button">
							Open Plan &amp; Usage
						</button>
						<VSCodeButton appearance="secondary" onClick={cloud.openUpgradePage}>
							Upgrade to Pro
						</VSCodeButton>
					</div>
				</AlertDescription>
				{closeButton}
			</Alert>
		)
	}

	// Free trial exhausted: keep BYOK/local, offer Pro.
	if (cloud.status === "trial-exhausted") {
		return (
			<Alert
				className={alertClassName}
				data-testid="cloud-provider-trial-exhausted"
				icon={<SparklesIcon className="size-4" />}
				isDismissible={false}
				title="Your 10 free VdevAI Credits are used up"
				variant="warning">
				<AlertDescription>
					<p className="m-0 text-xs">
						Upgrade to Pro ($7.99/mo for 1,000 VdevAI Credits + DEEP mode) or keep using your own BYOK / local models
						— that stays free forever.
					</p>
					<div className="mt-2 flex flex-wrap gap-2">
						<button
							className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
							onClick={cloud.openUpgradePage}
							type="button">
							See Pro
						</button>
						{context === "chat" && (
							<VSCodeButton appearance="secondary" onClick={cloud.openProviderSettings}>
								Use my own keys
							</VSCodeButton>
						)}
					</div>
				</AlertDescription>
				{closeButton}
			</Alert>
		)
	}

	// Cloud selected + signed in, but the account is still Free: cloud routing is
	// not included, so offer the upgrade instead of failing at request time.
	if (cloud.status === "cloud-needs-upgrade") {
		return (
			<Alert
				className={alertClassName}
				data-testid="cloud-provider-needs-upgrade"
				icon={<SparklesIcon className="size-4" />}
				isDismissible={false}
				title="VdevAI Cloud needs a paid plan"
				variant="warning">
				<AlertDescription>
					<p className="m-0 text-xs">
						<strong>VdevAI Cloud</strong> is selected{emailSuffix}, but this account is on the{" "}
						<strong>{planLabel(cloud.plan)}</strong> plan. AI-AUTO and DEEP routing require the <strong>Pro</strong>{" "}
						plan. Upgrade to route through Cloud, or switch to <strong>VdevAI Key Rotation</strong> to keep working
						with your own keys.
					</p>
					{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
					<div className="mt-2 flex flex-wrap gap-2">
						<button
							className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
							onClick={cloud.openUpgradePage}
							type="button">
							See plans &amp; upgrade
						</button>
						{context === "chat" && (
							<VSCodeButton appearance="secondary" onClick={cloud.openProviderSettings}>
								Change API provider
							</VSCodeButton>
						)}
					</div>
				</AlertDescription>
				{closeButton}
			</Alert>
		)
	}

	// Signed in, but a non-Cloud provider is selected.
	return (
		<Alert
			className={alertClassName}
			data-testid="cloud-provider-not-using-cloud"
			icon={<CloudIcon className="size-4" />}
			isDismissible={false}
			title={isPaidPlan ? "Signed in, but not using VdevAI Cloud" : "You're on the Free plan — Key Rotation is active"}
			variant="default">
			<AlertDescription>
				<p className="m-0 text-xs">
					{isPaidPlan ? (
						<>
							You are signed in to VdevAI Cloud{emailSuffix} on the <strong>{planLabel(cloud.plan)}</strong> plan,
							but the selected API provider is <strong>{cloud.selectedProviderLabel}</strong>. Tasks will use{" "}
							{cloud.selectedProviderLabel}, so your paid Cloud plan and AI-AUTO / DEEP routing are not being used.
						</>
					) : (
						<>
							You are signed in to VdevAI Cloud{emailSuffix} on the <strong>Free</strong> plan. Tasks will use{" "}
							<strong>{cloud.selectedProviderLabel}</strong> — that works and costs nothing. AI-AUTO / DEEP routing
							through VdevAI Cloud requires the <strong>Pro</strong> plan.
						</>
					)}
				</p>
				{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
				<div className="mt-2 flex flex-wrap gap-2">
					{isPaidPlan ? (
						<>
							<button
								className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
								disabled={cloud.busy}
								onClick={() => void cloud.switchToCloud()}
								type="button">
								Use VdevAI Cloud
							</button>
							<VSCodeButton appearance="secondary" onClick={cloud.openCloudSettings}>
								Plan &amp; Usage
							</VSCodeButton>
						</>
					) : (
						<>
							<button
								className="vdev-brand-btn px-3 py-1.5 text-xs font-semibold"
								onClick={cloud.openUpgradePage}
								type="button">
								Upgrade for Cloud routing
							</button>
							{context === "chat" && (
								<VSCodeButton appearance="secondary" onClick={cloud.openProviderSettings}>
									Change API provider
								</VSCodeButton>
							)}
						</>
					)}
				</div>
			</AlertDescription>
			{closeButton}
		</Alert>
	)
}

export default CloudProviderNotice
