/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { CreditCardIcon, ExternalLinkIcon, LogOutIcon, ShieldCheckIcon } from "lucide-react"
import { UI_BRAND } from "@/custom/brand"
import { creditsForTopupUsd, creditsFromUsd, formatCredits } from "@/custom/cloud/credits"
import { TrialUsageMeter } from "@/custom/cloud/TrialUsageMeter"
import { summarizeTrial } from "@/custom/cloud/trial"
import { useCloud } from "@/custom/cloud/useCloud"

function formatDate(value: string | undefined): string {
	if (!value) return "—"
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString()
}

function UsageRow({
	label,
	window,
	tone,
}: {
	label: string
	window?: { percent: number; requests: number; resetAt: string; usedUsd: number; limitUsd: number; remainingUsd: number }
	tone: "indigo" | "emerald" | "sky"
}) {
	const percent = Math.min(100, Math.max(0, Number(window?.percent ?? 0)))
	const used = creditsFromUsd(window?.usedUsd)
	const limit = creditsFromUsd(window?.limitUsd)
	return (
		<div className="vd-account-usage-row">
			<div className="vd-account-usage-head">
				<span>{label}</span>
				<span className="vd-account-mono">
					{formatCredits(used)} / {formatCredits(limit)} Credits
				</span>
			</div>
			<div className="vd-account-usage-track">
				<div className={`vd-account-usage-fill vd-account-usage-fill--${tone}`} style={{ width: `${percent}%` }} />
			</div>
			<div className="vd-account-usage-reset">
				Resets {formatDate(window?.resetAt)} · {percent}% used
			</div>
		</div>
	)
}

export const CloudAccountView = () => {
	const { state, plans, busy, error, startLogin, signOut, createPortal, claimTrial } = useCloud()
	const plan = plans.find((candidate) => candidate.id === state.plan)
	const trial = summarizeTrial(state.usage)
	const login = state.login
	const initials = (state.name || state.email || "V")
		.split(/[\s@.]+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((part) => part[0]?.toUpperCase())
		.join("")

	return (
		<div className="vd-account">
			<header className="vd-account-topbar">
				<span className="vd-account-wordmark">VDEVAI</span>
				<span className="vd-account-nav-icons">
					<span className="vd-account-nav-icon is-active" title="Account">
						<ShieldCheckIcon className="size-3.5" />
					</span>
				</span>
			</header>

			<div className="vd-account-scroll">
				{state.signedIn ? (
					<>
						<section className="vd-account-hero">
							<div className="vd-account-hero-top">
								<span className="vd-account-eyebrow">ACCOUNT · CONNECTED</span>
								<span className="vd-account-plan-pill">
									<span className="vd-account-dot" />
									{plan?.label ?? state.plan}
									{plan?.priceUsd ? ` · $${plan.priceUsd.toFixed(2)}/mo` : ""}
								</span>
							</div>
							{state.plan !== "free" ? (
								<div className="vd-account-sub">1,000 VdevAI Credits / month · 0–100% usage meter</div>
							) : null}
							<div className="vd-account-identity">
								<span className="vd-account-avatar">{initials || "V"}</span>
								<div className="min-w-0">
									<div className="vd-account-email">{state.email || state.name || "VdevAI Cloud account"}</div>
									<div className="vd-account-sub">VdevAI Cloud · AI-AUTO + DEEP routing</div>
								</div>
							</div>
						</section>

						<div className="vd-account-body">
							{error ? <div className="vd-account-error">{error}</div> : null}
							<section className="vd-account-card">
								<div className="vd-account-card-head">
									<div>
										<h2>Cloud Usage</h2>
										<p>0–100% VdevAI Credits usage</p>
									</div>
									<span className="vd-account-healthy">Active</span>
								</div>
								{state.plan === "free" ? (
									trial ? (
										<>
											<TrialUsageMeter trial={trial} />
											{trial.claimed && trial.remaining <= 0 ? (
												<div className="vd-account-usage-reset" data-testid="trial-used-up">
													All {trial.granted} free credits are used up. Upgrade to Pro to keep using
													AI-AUTO/DEEP, or switch back to your own keys.
												</div>
											) : null}
										</>
									) : (
										<div className="vd-account-usage-reset">
											No free trial credits on this account. Your own keys keep working either way.
										</div>
									)
								) : (
									<>
										<UsageRow label="5-hour sprint" tone="indigo" window={state.usage?.fiveHour} />
										<UsageRow label="This month" tone="sky" window={state.usage?.monthly} />
									</>
								)}
								{state.plan !== "free" ? (
									<div className="vd-account-usage-reset">
										VdevAI Credits balance: {formatCredits(creditsForTopupUsd(state.usage?.topupBalanceUsd))}{" "}
										Credits (non-expiring) · <a href={`${UI_BRAND.cloudAppUrl}/usage`}>Buy credits</a>
									</div>
								) : null}
							</section>

							{state.plan === "free" && trial ? (
								<section className="vd-account-card" data-testid="account-trial-card">
									<div className="vd-account-card-head">
										<div>
											<h2>Free trial credits</h2>
											<p>One-time · AI-AUTO · 64k context</p>
										</div>
										<span className="vd-account-healthy">{trial.remaining} left</span>
									</div>
									<div className="vd-account-usage-reset">
										{trial.claimed
											? "Credits never reset · AI-AUTO only · 64k context."
											: "GitHub accounts (30+ days old) unlock 10 free credits instantly. Signed up with email? Check your inbox for activation instructions. Your own keys keep working either way."}
									</div>
									{trial.claimed && trial.dailyRemainingUsd <= 0 ? (
										<div className="vd-account-usage-reset">Free pool busy · unlocks at 00:00 UTC.</div>
									) : null}
									{!trial.claimed ? (
										<div className="vd-account-actions">
											<button
												className="vd-account-btn vd-account-btn--primary"
												disabled={busy}
												onClick={() => void claimTrial()}
												type="button">
												Claim 10 free credits
											</button>
										</div>
									) : null}
								</section>
							) : null}

							<div className="vd-account-actions">
								{state.plan === "free" ? (
									<a className="vd-account-btn vd-account-btn--primary" href={`${UI_BRAND.cloudAppUrl}/plans`}>
										<CreditCardIcon className="size-3.5" /> View plans
									</a>
								) : (
									<button
										className="vd-account-btn vd-account-btn--primary"
										disabled={busy}
										onClick={() => void createPortal()}
										type="button">
										<CreditCardIcon className="size-3.5" /> Manage billing
									</button>
								)}
								<button
									className="vd-account-btn vd-account-btn--secondary"
									disabled={busy}
									onClick={() => void signOut()}
									type="button">
									<LogOutIcon className="size-3.5" /> Sign out
								</button>
							</div>

							<a className="vd-account-dashboard-link" href={UI_BRAND.cloudAppUrl} rel="noreferrer" target="_blank">
								Open the VdevAI Cloud dashboard <ExternalLinkIcon className="size-3" />
							</a>
						</div>
					</>
				) : (
					<>
						<section className="vd-account-hero vd-account-hero--signed-out">
							<span className="vd-account-eyebrow">
								<span className="vd-account-dot" /> VDEVAI CLOUD · NOT CONNECTED
							</span>
							<div className="vd-account-brand-mark">
								<span>&lt;/&gt;</span>
							</div>
							<h1>Account</h1>
							<p>Connect VdevAI Cloud to unlock managed routing</p>
						</section>

						<div className="vd-account-body">
							{error ? <div className="vd-account-error">{error}</div> : null}
							<section className="vd-account-card vd-account-signup-card">
								<p>
									Sign up for an account to get access to the latest models, billing dashboard to view usage and
									credits, and get 10 FREE AI credits.
								</p>

								{login ? (
									<div className="vd-account-login">
										<div className="vd-account-login-code">{login.userCode}</div>
										<p>Open the sign-in page to approve this device — the code is already filled in.</p>
										<a
											className="vd-account-btn vd-account-btn--primary"
											href={login.verificationUriComplete || login.verificationUri}>
											Open sign-in page
										</a>
									</div>
								) : (
									<div className="vd-account-signup-actions">
										<button
											className="vd-account-btn vd-account-btn--primary"
											disabled={busy}
											onClick={() => void startLogin()}
											type="button">
											Sign up with VdevAI
										</button>
										<button
											className="vd-account-btn vd-account-btn--secondary"
											disabled={busy}
											onClick={() => void startLogin()}
											type="button">
											Sign in with existing account
										</button>
									</div>
								)}

								<p className="vd-account-legal">
									By continuing, you agree to the <a href="https://vdevai.com/terms">Terms of Service</a> and{" "}
									<a href="https://vdevai.com/privacy">Privacy Policy</a> and{" "}
									<a href="https://vdevai.com/refund">Refund Policy</a>.
								</p>
							</section>
						</div>
					</>
				)}
			</div>
		</div>
	)
}

export default CloudAccountView
