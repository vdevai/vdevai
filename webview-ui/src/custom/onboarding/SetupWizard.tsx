/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { BooleanRequest } from "@shared/proto/cline/common"
import {
	ArrowRightIcon,
	CheckCircle2Icon,
	CloudIcon,
	GiftIcon,
	MailIcon,
	MonitorIcon,
	RefreshCwIcon,
	SparklesIcon,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import { updateSetting } from "@/components/settings/utils/settingsHandlers"
import { useApiConfigurationHandlers } from "@/components/settings/utils/useApiConfigurationHandlers"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { DEFAULT_KEY_ROTATION_PROVIDERS, getProviderPreset, UI_BRAND } from "@/custom/brand"
import { VdevHeroCard } from "@/custom/brand/VdevHeroCard"
import { summarizeTrial } from "@/custom/cloud/trial"
import { useCloud } from "@/custom/cloud/useCloud"
import { useOmniRoute } from "@/custom/omniroute/useOmniRoute"
import { KeyRotationBoard } from "@/custom/onboarding/KeyRotationBoard"
import { StateServiceClient } from "@/services/grpc-client"
import "./onboarding.css"

type OllamaStatus = "idle" | "testing" | "ok" | "error"
const SPINNER_FRAMES = ["-", "\\", "|", "/"]

const GitHubMark = () => (
	<svg aria-hidden="true" className="vd-onb-credits-gh" fill="currentColor" viewBox="0 0 24 24">
		<path d="M12 .5a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49.99.11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.34-5.47-5.94 0-1.31.47-2.39 1.24-3.23-.12-.31-.54-1.53.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.18.77.84 1.24 1.92 1.24 3.23 0 4.61-2.8 5.63-5.48 5.93.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
	</svg>
)

export const SetupWizard = () => {
	const { keys, refresh } = useOmniRoute()
	const cloud = useCloud({ autoRefresh: false })
	const { ollamaEnabled, failoverRetryCount, apiConfiguration } = useExtensionState()
	const { handleFieldsChange } = useApiConfigurationHandlers()
	const [step, setStep] = useState(0)
	const [saving, setSaving] = useState(false)
	const [useOllama, setUseOllama] = useState(ollamaEnabled === true)
	const [retryCount, setRetryCount] = useState(Number(failoverRetryCount ?? 3))
	const [ollamaUrl, setOllamaUrl] = useState<string>(apiConfiguration?.ollamaBaseUrl ?? "http://127.0.0.1:11434")
	const [ollamaModel, setOllamaModel] = useState<string>(
		apiConfiguration?.planModeOllamaModelId ?? apiConfiguration?.actModeOllamaModelId ?? "qwen2.5-coder:7b",
	)
	const [ollamaStatus, setOllamaStatus] = useState<OllamaStatus>("idle")
	const [spinnerFrame, setSpinnerFrame] = useState(0)

	useEffect(() => {
		const timer = setInterval(() => setSpinnerFrame((frame) => (frame + 1) % SPINNER_FRAMES.length), 180)
		return () => clearInterval(timer)
	}, [])

	useEffect(() => {
		setUseOllama(ollamaEnabled === true)
	}, [ollamaEnabled])

	useEffect(() => {
		const next = Number(failoverRetryCount ?? 3)
		if (Number.isFinite(next)) setRetryCount(Math.max(1, Math.min(3, Math.round(next))))
	}, [failoverRetryCount])

	useEffect(() => {
		if (step > 0) void refresh()
	}, [step, refresh])

	// First run with no keys of their own: signing in with GitHub gives hosted
	// AI-AUTO on the 10 free credits, so make Cloud the active provider once.
	const trial = summarizeTrial(cloud.state.usage)
	const autoSelectedCloud = useRef(false)
	useEffect(() => {
		if (!cloud.state.signedIn || keys.length > 0 || autoSelectedCloud.current) return
		autoSelectedCloud.current = true
		handleFieldsChange({ planModeApiProvider: "vdevai-cloud", actModeApiProvider: "vdevai-cloud" })
	}, [cloud.state.signedIn, keys.length, handleFieldsChange])

	useEffect(() => {
		if (apiConfiguration?.ollamaBaseUrl) setOllamaUrl(apiConfiguration.ollamaBaseUrl)
		const savedModel = apiConfiguration?.planModeOllamaModelId ?? apiConfiguration?.actModeOllamaModelId
		if (savedModel) setOllamaModel(savedModel)
	}, [apiConfiguration?.ollamaBaseUrl, apiConfiguration?.planModeOllamaModelId, apiConfiguration?.actModeOllamaModelId])

	const finish = async () => {
		setSaving(true)
		try {
			await StateServiceClient.setWelcomeViewCompleted(BooleanRequest.create({ value: true }))
		} finally {
			setSaving(false)
		}
	}

	const saveOllamaSettings = () => {
		void handleFieldsChange({
			ollamaBaseUrl: ollamaUrl.trim(),
			planModeOllamaModelId: ollamaModel.trim(),
			actModeOllamaModelId: ollamaModel.trim(),
		})
	}

	const testOllama = async () => {
		setOllamaStatus("testing")
		const root = ollamaUrl.trim().replace(/\/$/, "")
		const endpoints = root.endsWith("/v1") ? [`${root}/models`] : [`${root}/v1/models`, `${root}/models`, `${root}/api/tags`]
		try {
			for (const endpoint of endpoints) {
				try {
					const response = await fetch(endpoint, { signal: AbortSignal.timeout(3_000) })
					if (response.ok) {
						setOllamaStatus("ok")
						return
					}
				} catch {
					// try the next Ollama endpoint shape
				}
			}
			setOllamaStatus("error")
		} catch {
			setOllamaStatus("error")
		}
	}

	const readyCount = keys.length
	const keyLabel = (provider: string) => getProviderPreset(provider)?.label ?? provider

	return (
		<div className="vd-onb">
			<header className="vd-onb-topbar">
				<span className="vd-onb-wordmark">VDEVAI</span>
				<span className="vd-onb-top-badge">
					{readyCount > 0 ? `${readyCount} KEY${readyCount === 1 ? "" : "S"} READY` : "FREE FOREVER"}
				</span>
			</header>

			<div className="vd-onb-scroll">
				{step === 0 && (
					<div className="vd-onb-step">
						<VdevHeroCard />

						<div className="vd-onb-card vd-onb-card--highlight">
							<div className="vd-onb-feature">
								<span className="vd-onb-feature-icon">
									<RefreshCwIcon className="size-3.5" />
								</span>
								<div>
									<h3>Automatic multi-key rotation</h3>
									<p>
										Chain 40+ providers including Groq, Gemini, OpenRouter, DeepSeek, Bedrock, Vertex,
										Copilot, Claude Code and ChatGPT etc.). VdevAI auto-hops to the next key the instant one
										hits a rate limit.
									</p>
								</div>
							</div>
						</div>

						<div className="vd-onb-card">
							<div className="vd-onb-feature">
								<span className="vd-onb-feature-icon vd-onb-feature-icon--green">
									<MonitorIcon className="size-3.5" />
								</span>
								<div>
									<h3>Ollama, LM Studio &amp; 40+ providers</h3>
									<p>
										Run fully offline with local Ollama models, or keep one as a private fallback. Nothing
										leaves your machine.
									</p>
								</div>
							</div>
						</div>

						<p className="vd-onb-caption">Zero account signup · Configure or change anytime in Settings</p>

						<div className="vd-onb-actions vd-onb-actions--column">
							<button className="vd-onb-primary" onClick={() => setStep(1)} type="button">
								Begin Setup <ArrowRightIcon className="size-3.5" />
							</button>
							<button className="vd-onb-link" disabled={saving} onClick={() => void finish()} type="button">
								Skip for now — configure later in Settings
							</button>
						</div>

						<div className="vd-onb-pro-hint">
							<span className="vd-onb-pill vd-onb-pill--indigo">Pro Hint</span> Prefer zero key setup?{" "}
							<strong>VdevAI Cloud</strong> adds hosted AI-AUTO and DEEP routing from $7.99/mo.
						</div>
					</div>
				)}

				{step === 1 && (
					<div className="vd-onb-step">
						<div className="vd-onb-step-head">
							<div>
								<h2>VdevAI setup</h2>
								<p>Free forever, no login required. Add multiple free provider keys to prevent interruptions.</p>
							</div>
							<span className="vd-onb-step-count">Step 1 of 3</span>
						</div>

						{/* Free credits hint — surfaced first so users know hosted credits exist before adding keys */}
						<div className="vd-onb-card vd-onb-cloud vd-onb-credits" data-testid="onboarding-free-credits">
							{!cloud.state.signedIn ? (
								<>
									<div className="vd-onb-credits-head">
										<span className="vd-onb-credits-icon">
											<GiftIcon className="size-4" />
										</span>
										<div className="vd-onb-credits-heading">
											<h3>
												Sign in to get 10 free credits <SparklesIcon className="vd-onb-credits-spark" />
											</h3>
											<p>Hosted AI-AUTO on us — no keys, no card needed.</p>
										</div>
									</div>
									<ul className="vd-onb-credits-list">
										<li>
											<CheckCircle2Icon className="vd-onb-credits-tick" />
											<span>
												<strong>GitHub accounts (30+ days old)</strong> unlock them instantly.
											</span>
										</li>
										<li>
											<MailIcon className="vd-onb-credits-tick vd-onb-credits-tick--mail" />
											<span>
												Signed up with <strong>email</strong>? We'll send activation instructions.
											</span>
										</li>
									</ul>
									{cloud.state.error && <p className="vd-onb-caption text-red-400">{cloud.state.error}</p>}
									<div className="vd-onb-actions">
										<button
											className="vd-onb-primary vd-onb-credits-cta"
											disabled={cloud.busy}
											onClick={() => void cloud.startLogin()}
											type="button">
											{cloud.busy ? (
												"Waiting for sign-in…"
											) : (
												<>
													<GitHubMark /> Sign in · get 10 credits
												</>
											)}
										</button>

										{cloud.state.login && (
											<span className="vd-onb-caption">
												Code: <strong className="font-mono">{cloud.state.login.userCode}</strong>
											</span>
										)}
									</div>
								</>
							) : (cloud.state.usage?.trialRemainingCredits ?? 0) > 0 ? (
								<div className="vd-onb-actions">
									<span className="vd-onb-pill vd-onb-pill--green">
										{cloud.state.usage?.trialRemainingCredits} / {cloud.state.usage?.trialGrantedCredits}{" "}
										Credits · AUTO only
									</span>
									{!cloud.state.usage?.trialClaimed && (
										<button
											className="vd-onb-primary"
											disabled={cloud.busy}
											onClick={() => void cloud.claimTrial()}
											type="button">
											Claim 10 free credits
										</button>
									)}
									{cloud.state.usage && cloud.state.usage.trialDailyRemainingUsd <= 0 && (
										<span className="vd-onb-caption">
											Today's shared free pool is full — credits unlock at 00:00 UTC.
										</span>
									)}
								</div>
							) : (
								<div className="vd-onb-actions">
									<span className="vd-onb-caption">
										Free credits used up. Upgrade for 1,000 monthly credits + DEEP, or keep using your own
										keys.
									</span>
									<VSCodeButtonLink href={`${UI_BRAND.cloudAppUrl}/plans`}>See Pro</VSCodeButtonLink>
								</div>
							)}
						</div>

						<div className="vd-onb-card vd-onb-card--highlight">
							<div className="vd-onb-card-head">
								<span className="vd-onb-pill vd-onb-pill--indigo">Unlimited AI Key Rotation</span>
								<span className="vd-onb-pill vd-onb-pill--green">
									{readyCount}/{Math.max(DEFAULT_KEY_ROTATION_PROVIDERS.length, readyCount)} ready
								</span>
							</div>
							<p>
								<strong>You control the failover order.</strong> Add all your AI API keys — VdevAI hops to the
								next key automatically on rate limits.
							</p>
						</div>

						<div className="vd-onb-keyboard">
							<KeyRotationBoard onChange={() => void refresh()} />
						</div>

						{cloud.state.usage?.trialEnabled && (
							<div className="vd-onb-card" data-testid="onboarding-trial-card">
								<div className="vd-onb-feature">
									<span className="vd-onb-feature-icon vd-onb-feature-icon--green">
										<CheckCircle2Icon className="size-3.5" />
									</span>
									<div>
										<h3>Sign in to get 10 free credits</h3>
										<p>
											GitHub accounts (30+ days old) unlock <strong>10 one-time VdevAI Credits</strong>{" "}
											(AI-AUTO) instantly. Signed up with email? You'll get instructions to activate. Or
											skip and keep using your own keys.
										</p>
									</div>
								</div>

								{cloud.state.error && <p className="vd-onb-caption text-red-400">{cloud.state.error}</p>}

								{!cloud.state.signedIn ? (
									<div className="vd-onb-actions">
										<button
											className="vd-onb-primary"
											disabled={cloud.busy}
											onClick={() => void cloud.startLogin()}
											type="button">
											{cloud.busy ? "Waiting for sign-in…" : "Sign in · get 10 credits"}
										</button>
										{cloud.state.login && (
											<span className="vd-onb-caption">
												Code: <strong className="font-mono">{cloud.state.login.userCode}</strong>
											</span>
										)}
									</div>
								) : (cloud.state.usage?.trialRemainingCredits ?? 0) > 0 ? (
									<div className="vd-onb-actions">
										<span className="vd-onb-pill vd-onb-pill--green">
											{cloud.state.usage?.trialRemainingCredits} / {cloud.state.usage?.trialGrantedCredits}{" "}
											Credits · AUTO only
										</span>
										{!cloud.state.usage?.trialClaimed && (
											<button
												className="vd-onb-primary"
												disabled={cloud.busy}
												onClick={() => void cloud.claimTrial()}
												type="button">
												Claim 10 free credits
											</button>
										)}
										{cloud.state.usage && cloud.state.usage.trialDailyRemainingUsd <= 0 && (
											<span className="vd-onb-caption">
												Today&apos;s shared free pool is full — credits unlock at 00:00 UTC.
											</span>
										)}
									</div>
								) : (
									<div className="vd-onb-actions">
										<span className="vd-onb-caption">
											Free credits used up. Upgrade for 1,000 monthly credits + DEEP, or keep using your own
											keys.
										</span>
										<VSCodeButtonLink href={`${UI_BRAND.cloudAppUrl}/plans`}>See Pro</VSCodeButtonLink>
									</div>
								)}
							</div>
						)}

						<p className="vd-onb-caption">
							Configure or reorder anytime in <strong>Settings → AI Key Rotation</strong>.
						</p>

						<div className="vd-onb-actions">
							<button className="vd-onb-secondary" onClick={() => setStep(0)} type="button">
								Back
							</button>
							<button className="vd-onb-primary" onClick={() => setStep(2)} type="button">
								Next: Failover &amp; Ollama <ArrowRightIcon className="size-3.5" />
							</button>
						</div>
					</div>
				)}
				{step === 2 && (
					<div className="vd-onb-step">
						<div className="vd-onb-step-head">
							<div>
								<h2>Failover &amp; Local Ollama</h2>
								<p>Combine free cloud keys with local Ollama so your agent never stalls.</p>
							</div>
							<span className="vd-onb-step-count">Step 2 of 3</span>
						</div>

						{/* No keys yet → hosted free credits (first-run shortcut) */}
						<div className="vd-onb-card vd-onb-cloud" data-testid="onb-cloud-credits">
							{cloud.state.signedIn ? (
								<div className="vd-onb-feature">
									<span className="vd-onb-feature-icon">
										<CheckCircle2Icon className="size-3.5" />
									</span>
									<div>
										<h3>VdevAI Cloud is ready</h3>
										<p>
											Signed in as {cloud.state.email ?? "your account"}
											{trial ? ` · ${trial.remaining} of ${trial.granted} free credits left` : ""} · AI-AUTO
											runs on our side, no API keys needed.
										</p>
									</div>
								</div>
							) : (
								<>
									<div className="vd-onb-feature">
										<span className="vd-onb-feature-icon">
											<CloudIcon className="size-3.5" />
										</span>
										<div>
											<h3>Sign in to get 10 free credits</h3>
											<p>
												GitHub accounts (30+ days old) unlock <strong>10 one-time VdevAI Credits</strong>{" "}
												(AI-AUTO) instantly and VdevAI Cloud runs it for you — no keys, no card. Signed up
												with email? You'll get instructions to activate.
											</p>
										</div>
									</div>
									{cloud.state.login ? (
										<p className="vd-onb-caption">
											Enter code <strong>{cloud.state.login.userCode}</strong> at{" "}
											<a
												href={
													cloud.state.login.verificationUriComplete || cloud.state.login.verificationUri
												}
												rel="noreferrer"
												target="_blank">
												{cloud.state.login.verificationUri}
											</a>{" "}
											— this step finishes automatically.
										</p>
									) : (
										<button
											className="vd-onb-primary"
											disabled={cloud.busy}
											onClick={() => void cloud.startLogin()}
											type="button">
											{cloud.busy ? "Waiting for sign-in…" : "Sign in · get 10 credits"}
										</button>
									)}
									{cloud.error ? <p className="vd-onb-caption">{cloud.error}</p> : null}
								</>
							)}
						</div>

						<div className="vd-onb-card">
							<div className="vd-onb-feature">
								<span className="vd-onb-feature-icon">
									<RefreshCwIcon className="size-3.5" />
								</span>
								<div>
									<h3>Auto-failover is always on</h3>
									<p>
										When a key hits a rate limit or times out, VdevAI immediately moves to the next ready key
										in your priority list.
									</p>
								</div>
							</div>
							<label className="vd-onb-retry">
								<span>Attempts per key before switching</span>
								<select
									onChange={(e) => {
										const value = Number(e.target.value)
										setRetryCount(value)
										updateSetting("failoverRetryCount" as never, value)
									}}
									value={retryCount}>
									<option value={1}>1 — switch immediately</option>
									<option value={2}>2 — one retry</option>
									<option value={3}>3 — two retries</option>
								</select>
							</label>
							<p className="vd-onb-caption">
								This limit is per key. If every key fails, the whole request is retried up to 3 times.
							</p>
						</div>

						<div className="vd-onb-card">
							<label className="vd-onb-check">
								<input
									checked={useOllama}
									onChange={(e) => {
										setUseOllama(e.target.checked)
										updateSetting("ollamaEnabled" as never, e.target.checked)
									}}
									type="checkbox"
								/>
								<div>
									<h3>Use Local Ollama (offline or last fallback)</h3>
									<p>
										Connect to local or remote Ollama with zero cloud dependency. Ollama is never used before
										your cloud keys.
									</p>
								</div>
							</label>

							{useOllama && (
								<div className="vd-onb-ollama">
									<label>
										<span>Ollama Base URL</span>
										<input
											onBlur={saveOllamaSettings}
											onChange={(e) => setOllamaUrl(e.target.value)}
											value={ollamaUrl}
										/>
									</label>
									<label>
										<span>Model</span>
										<div className="vd-onb-inline">
											<input
												onBlur={saveOllamaSettings}
												onChange={(e) => setOllamaModel(e.target.value)}
												value={ollamaModel}
											/>
											<button className="vd-onb-small" onClick={() => void testOllama()} type="button">
												{ollamaStatus === "testing" ? "Pinging…" : "Test connection"}
											</button>
										</div>
									</label>
									{ollamaStatus === "ok" && (
										<p className="vd-onb-success">
											<CheckCircle2Icon className="size-3" /> Connected — {ollamaModel} is reachable.
										</p>
									)}
									{ollamaStatus === "error" && (
										<p className="vd-onb-error">
											Could not reach Ollama. Check the URL and that Ollama is running.
										</p>
									)}
									<p className="vd-onb-caption">
										Tip: set the context window to 8192+ in Settings → AI Providers.
									</p>
								</div>
							)}
						</div>

						<div className="vd-onb-pro-hint">
							<strong>Pro Plan Note:</strong> Prefer zero key setup? Upgrade anytime in{" "}
							<strong>Settings → Plan &amp; Usage</strong> for managed AI-AUTO and DEEP models.
						</div>

						<div className="vd-onb-actions">
							<button className="vd-onb-secondary" onClick={() => setStep(1)} type="button">
								Back
							</button>
							<button className="vd-onb-primary" onClick={() => setStep(3)} type="button">
								Finish Setup <ArrowRightIcon className="size-3.5" />
							</button>
						</div>
					</div>
				)}

				{step === 3 && (
					<div className="vd-onb-step">
						<div className="vd-onb-step-head">
							<span className="vd-onb-pill vd-onb-pill--green">Setup Complete</span>
							<span className="vd-onb-step-count">Step 3 of 3</span>
						</div>

						<div className="vd-onb-finale">
							<div className="vd-onb-halo" />
							<div className="vd-onb-logo">
								<span className="vd-onb-logo-mark">
									<span className="vd-onb-bracket vd-onb-bracket--left">&lt;</span>
									<span className="vd-onb-slash">{SPINNER_FRAMES[spinnerFrame]}</span>
									<span className="vd-onb-bracket vd-onb-bracket--right">&gt;</span>
								</span>
								<span>Armed &amp; Ready</span>
							</div>
							<p>
								Your zero-downtime AI coding engine is live. Ask VdevAI to edit files, write tests, or run
								commands.
							</p>
						</div>

						<div className="vd-onb-chain-label">
							Live Failover Chain ({keys.length + (useOllama ? 1 : 0)} engines)
						</div>
						<div className="vd-onb-chain">
							{keys.map((key, index) => (
								<div className="vd-onb-chain-item" key={key.id}>
									<span>
										<strong>
											#{index + 1} {keyLabel(key.provider)}
										</strong>{" "}
										<em>{index === 0 ? "(Primary)" : "(Auto-Hop)"}</em>
									</span>
									<span className="vd-onb-pill vd-onb-pill--green">● ACTIVE</span>
								</div>
							))}
							{useOllama && (
								<div className="vd-onb-chain-item vd-onb-chain-item--standby">
									<span>
										<strong>Local Ollama</strong> <em>({ollamaModel})</em>
									</span>
									<span className="vd-onb-pill vd-onb-pill--indigo">● OFFLINE NET</span>
								</div>
							)}
							{keys.length === 0 && !useOllama && (
								<div className="vd-onb-chain-item vd-onb-chain-item--standby">
									<span>No keys yet — configure later in Settings.</span>
								</div>
							)}
						</div>

						<div className="vd-onb-pills">
							<span className="vd-onb-pill vd-onb-pill--muted">{keys.length} keys active</span>
							<span className="vd-onb-pill vd-onb-pill--muted">0ms rotation ready</span>
							<span className="vd-onb-pill vd-onb-pill--muted">Free forever</span>
						</div>

						<div className="vd-onb-actions">
							<button className="vd-onb-secondary" onClick={() => setStep(2)} type="button">
								Back
							</button>
							<button className="vd-onb-primary" disabled={saving} onClick={() => void finish()} type="button">
								&lt;/&gt; Start Coding
							</button>
						</div>
					</div>
				)}
			</div>
		</div>
	)
}

export default SetupWizard
