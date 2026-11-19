/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"
import { AlertTriangleIcon, CloudIcon } from "lucide-react"
import VSCodeButtonLink from "@/components/common/VSCodeButtonLink"
import { Alert, AlertDescription } from "@/components/ui/alert"
import type { CloudProviderState } from "./useCloudProviderState"

interface CloudProviderNoticeProps {
	cloud: CloudProviderState
	className?: string
	context?: "chat" | "settings"
}

/**
 * Persistent alignment notice. It intentionally has no dismiss button: the
 * mismatch is a state, not an announcement, and should disappear only when the
 * provider/session pair is corrected.
 */
export const CloudProviderNotice = ({ cloud, className, context = "chat" }: CloudProviderNoticeProps) => {
	if (cloud.status === "checking" || cloud.status === "aligned") {
		return null
	}

	if (cloud.status === "signin-required") {
		return (
			<Alert
				className={className}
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
			</Alert>
		)
	}

	return (
		<Alert
			className={className}
			data-testid="cloud-provider-not-using-cloud"
			icon={<CloudIcon className="size-4" />}
			isDismissible={false}
			title="Signed in, but not using VdevAI Cloud"
			variant="default">
			<AlertDescription>
				<p className="m-0 text-xs">
					You are signed in to VdevAI Cloud{cloud.email ? ` as ${cloud.email}` : ""}, but the selected API provider is{" "}
					<strong>{cloud.selectedProviderLabel}</strong>. Tasks will use {cloud.selectedProviderLabel}, so your Cloud
					plan and routing are not being used.
				</p>
				{cloud.error && <p className="m-0 mt-1 text-xs text-red-400">{cloud.error}</p>}
				<div className="mt-2 flex flex-wrap gap-2">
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
				</div>
			</AlertDescription>
		</Alert>
	)
}

export default CloudProviderNotice
