import { getEnvironmentColor } from "@/utils/environmentColors"
import type { Environment } from "../../../../src/shared/config-types"

const ENV_DISPLAY_NAMES: Record<Environment, string> = {
	production: "Production",
	staging: "Staging",
	local: "Local",
	selfHosted: "Self-hosted",
}

type ViewHeaderProps = {
	title: string
	onDone?: () => void
	showEnvironmentSuffix?: boolean
	environment?: Environment
	/** Kept for callers; the header no longer renders a dismiss button. */
	doneLabel?: string
}

/**
 * VdevAI view header: title centered, environment suffix. The VS Code tab close
 * control is the only dismiss affordance; no duplicate in-page Close button.
 */
const ViewHeader = ({ title, showEnvironmentSuffix, environment }: ViewHeaderProps) => {
	const showSubtext = showEnvironmentSuffix && environment && environment !== "production"
	const capitalizedEnv = environment ? ENV_DISPLAY_NAMES[environment] : ""
	const titleColor = getEnvironmentColor(environment)

	return (
		<div className="vd-view-header">
			<div className="vd-view-header-title relative">
				<h3 className="m-0 text-base font-semibold tracking-tight" style={{ color: titleColor }}>
					{title}
				</h3>
				{showSubtext && (
					<span className="absolute left-1/2 -translate-x-1/2 top-6 text-[10px] uppercase tracking-wider text-description whitespace-nowrap">
						{capitalizedEnv} environment
					</span>
				)}
			</div>
		</div>
	)
}

export default ViewHeader
