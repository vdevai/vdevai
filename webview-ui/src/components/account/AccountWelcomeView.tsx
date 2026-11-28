import { VSCodeLink } from "@vscode/webview-ui-toolkit/react"
import { UI_BRAND } from "@/custom/brand"
import { VdevLogo } from "@/custom/brand/VdevLogo"

/**
 * Legacy welcome card. The sidebar account surface now renders CloudAccountView,
 * but this remains as a lightweight entry point for hosts that still mount it.
 */
export const AccountWelcomeView = () => (
	<div className="flex flex-col items-center gap-2.5">
		<VdevLogo className="mb-4" size={64} title="VdevAI" />

		<p>
			The free plan works with your own provider keys or local models. Open VdevAI Cloud to manage a paid plan, usage
			windows and approved devices.
		</p>

		<VSCodeLink href={UI_BRAND.cloudAppUrl}>Open VdevAI Cloud</VSCodeLink>

		<p className="text-(--vscode-descriptionForeground) text-xs text-center m-0">
			By continuing, you agree to the <VSCodeLink href="https://vdevai.com/terms">Terms of Service</VSCodeLink> and{" "}
			<VSCodeLink href="https://vdevai.com/privacy">Privacy Policy</VSCodeLink> and <VSCodeLink href="https://vdevai.com/refund">Refund Policy</VSCodeLink>.
		</p>
	</div>
)

export default AccountWelcomeView
