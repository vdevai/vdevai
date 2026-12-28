/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { ArrowRight, Gift } from "lucide-react"

/**
 * First name for the welcome line, falling back to the email local-part so a
 * GitHub profile without a display name still greets the user by identity.
 */
export function welcomeDisplayName(name?: string, email?: string): string | undefined {
	const trimmed = (name ?? "").trim()
	if (trimmed) {
		return trimmed.split(/\s+/)[0]
	}
	const local = (email ?? "").trim().split("@")[0]
	return local || undefined
}

interface WelcomeIdentityProps {
	signedIn: boolean
	name?: string
	email?: string
	/** Human plan label, e.g. "Free" or "Pro". */
	plan?: string
	/**
	 * Opens VdevAI Cloud sign-in (Settings → Plan & Usage). When provided, the
	 * signed-out line renders "Sign in" as a link.
	 */
	onSignIn?: () => void
}

/**
 * Home-page identity line.
 *
 * The empty chat used to give no signal about the cloud session at all, so users
 * could not tell whether they were signed in. This always answers that question:
 * a greeting with the account identity when signed in, and an explicit
 * "not signed in" hint otherwise, promoting the 10 free cloud credits.
 */
export const WelcomeIdentity = ({ signedIn, name, email, plan, onSignIn }: WelcomeIdentityProps) => {
	if (!signedIn) {
		return (
			<div className="vd-welcome-credits-card" data-testid="welcome-identity-signed-out">
				<div className="vd-welcome-credits-head">
					<span aria-hidden className="vd-welcome-credits-badge">
						<Gift size={18} strokeWidth={2.25} />
					</span>
					<div className="vd-welcome-credits-body">
						<span className="vd-welcome-credits-pill">
							<span className="vd-welcome-credits-dot" data-tone="off" />
							Not signed in
						</span>
						<p className="vd-welcome-credits-headline">Claim your 10 free credits</p>
						<p className="vd-welcome-credits-sub">
							Get 10 free credits — GitHub accounts (30+ days old) unlock them instantly, or sign up by email for
							activation instructions.
						</p>
						<button className="vd-welcome-credits-cta" onClick={onSignIn} type="button">
							Sign in
							<ArrowRight size={14} strokeWidth={2.5} />
						</button>
					</div>
				</div>
			</div>
		)
	}

	const display = welcomeDisplayName(name, email)
	return (
		<div className="vd-welcome-identity" data-testid="welcome-identity">
			<span className="vd-welcome-identity-dot" data-tone="on" />
			<span className="vd-welcome-identity-title">
				Welcome{display ? `, ${display}` : " back"}
				{plan ? <span className="vd-welcome-identity-plan">{plan}</span> : null}
			</span>
			{email ? <span className="vd-welcome-identity-sub">Signed in as {email}</span> : null}
		</div>
	)
}

export default WelcomeIdentity
