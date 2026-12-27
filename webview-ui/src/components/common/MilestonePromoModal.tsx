/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { StringRequest } from "@shared/proto/cline/common"
import type { TrackBannerEventRequest } from "@shared/proto/cline/state"
import React, { useCallback, useEffect, useRef, useState } from "react"
import GitHubIcon from "@/assets/GitHubIcon"
import { getMilestonePromoCopy, NO_GITHUB_NOTE } from "@/components/common/milestonePromoCopy"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent } from "@/components/ui/dialog"
import { useCloud } from "@/custom/cloud/useCloud"
import { StateServiceClient, UiServiceClient } from "@/services/grpc-client"

const PROMO_BANNER_ID = "milestone-promo"

interface MilestonePromoModalProps {
	/** Milestone crossed by the latest task; when undefined the modal is closed. */
	milestone?: number
	/** Called once the promo has been shown/clicked/closed. */
	onDismiss: () => void
}

/**
 * Recognizes a milestone promo in the webview: fires the funnel `shown` event
 * once, wires the "Sign in" CTA (with telemetry) and the close action.
 *
 * Sign-in uses the VdevAI Cloud **device-login** flow (the same one the Cloud
 * section uses), not the legacy `accountLoginClicked` RPC — that RPC builds its
 * authorize URL from `ClineEnv.config().apiBaseUrl`, which VdevAI leaves empty,
 * so it throws and never starts a login. `startLogin()` builds the URL from the
 * build-flavor cloud base URL (`https://api.vdevai.com`) and opens the browser.
 */
export const MilestonePromoModal: React.FC<MilestonePromoModalProps> = ({ milestone, onDismiss }) => {
	const open = typeof milestone === "number" && milestone > 0
	const shownRef = useRef<number | null>(null)
	const [isLoginLoading, setIsLoginLoading] = useState(false)
	const [authUrl, setAuthUrl] = useState<string | undefined>(undefined)
	const [loginError, setLoginError] = useState<string | undefined>(undefined)

	// Cloud hook handles the device-login start + background polling so the
	// account flips to signed-in automatically; the promo then hides because it
	// is only shown to signed-out users.
	const { startLogin } = useCloud({ autoRefresh: false })

	const handleSignIn = useCallback(async () => {
		setLoginError(undefined)
		setIsLoginLoading(true)
		try {
			const challenge = await startLogin()
			const url = challenge?.verificationUriComplete || challenge?.verificationUri
			if (url && /^https?:\/\//i.test(url)) {
				setAuthUrl(url)
			} else if (!challenge) {
				setLoginError("Sign-in could not be started. Please try again.")
			}
		} catch (error) {
			console.error("Failed to start sign-in:", error)
			setLoginError("Sign-in could not be started. Please try again.")
		} finally {
			setIsLoginLoading(false)
		}
	}, [startLogin])

	const track = useCallback((action: "shown" | "clicked_signin" | "closed", value: number) => {
		StateServiceClient.trackBannerEvent({
			bannerId: PROMO_BANNER_ID,
			eventType: `${action}:${value}`,
		} as TrackBannerEventRequest).catch(console.error)
	}, [])

	// Record the funnel "shown" event exactly once per milestone.
	useEffect(() => {
		if (open && shownRef.current !== milestone) {
			shownRef.current = milestone
			track("shown", milestone)
		}
	}, [open, milestone, track])

	const close = useCallback(
		(countedAsClose: boolean) => {
			if (!open) return
			if (countedAsClose) {
				track("closed", milestone)
			}
			// Persist: clear pending + record lastShown so it's never shown again.
			StateServiceClient.dismissBanner({ value: `milestone-promo:${milestone}` }).catch(console.error)
			onDismiss()
		},
		[open, milestone, track, onDismiss],
	)

	const handleSignInClick = useCallback(() => {
		if (!open || isLoginLoading) return
		track("clicked_signin", milestone)
		void handleSignIn()
		// Keep the modal open so the user sees a "check your browser" state and a
		// manual-open fallback. It is acknowledged when they sign in (the promo is
		// hidden for signed-in users) or when they close it.
	}, [open, isLoginLoading, milestone, track, handleSignIn])

	if (!open) {
		return null
	}

	const copy = getMilestonePromoCopy(milestone)

	return (
		<Dialog onOpenChange={(isOpen) => !isOpen && close(true)} open={open}>
			<DialogContent
				aria-describedby="milestone-promo-description"
				aria-labelledby="milestone-promo-title"
				className="pt-5 px-5 pb-4 gap-0">
				<div id="milestone-promo-description">
					<div className="flex items-center gap-2 mb-3">
						<span aria-hidden="true" className="text-2xl">
							🎉
						</span>
						<h2
							className="text-lg font-semibold pr-6"
							id="milestone-promo-title"
							style={{ color: "var(--vscode-editor-foreground)" }}>
							{copy.title}
						</h2>
					</div>

					<p className="text-sm leading-relaxed mb-4" style={{ color: "var(--vscode-descriptionForeground)" }}>
						{copy.body}
					</p>

					<div className="flex flex-col gap-2">
						<Button
							className="w-full"
							disabled={isLoginLoading}
							onClick={handleSignInClick}
							size="lg"
							variant="default">
							{/* CTA supports both paths; the note below explains GitHub vs email. */}
							<span className="inline-flex items-center justify-center gap-2">
								<GitHubIcon />
								{isLoginLoading ? "Opening sign-in…" : "Sign in to get 10 free credits"}
							</span>
						</Button>
						<Button className="w-full" onClick={() => close(true)} size="sm" variant="secondary">
							Close
						</Button>
					</div>

					{loginError && (
						<p className="text-xs text-center mt-3" role="alert" style={{ color: "var(--vscode-errorForeground)" }}>
							{loginError}
						</p>
					)}

					{/* Once the auth flow has started, give the user a reliable manual
					    fallback in case the browser didn't open (e.g. Remote-SSH). */}
					{authUrl && !loginError && (
						<p className="text-xs text-center mt-3" style={{ color: "var(--vscode-descriptionForeground)" }}>
							Check your browser to finish signing in.{" "}
							<button
								className="underline cursor-pointer bg-transparent border-0 p-0"
								onClick={() => {
									UiServiceClient.openUrl(StringRequest.create({ value: authUrl })).catch(console.error)
								}}
								style={{ color: "var(--vscode-textLink-foreground)" }}
								type="button">
								Open the sign-in page
							</button>{" "}
							if it didn't open.
						</p>
					)}

					<p className="text-xs text-center mt-3" style={{ color: "var(--vscode-descriptionForeground)" }}>
						{NO_GITHUB_NOTE}
					</p>
				</div>
			</DialogContent>
		</Dialog>
	)
}

export default MilestonePromoModal
