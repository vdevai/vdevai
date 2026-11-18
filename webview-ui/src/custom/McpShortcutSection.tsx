import { ServerIcon } from "lucide-react"
import { useExtensionState } from "@/context/ExtensionStateContext"

/**
 * VdevAI: the MCP entry point lives in Settings (the chat header keeps only
 * New Task / History / Settings). Styled as the same tinted card as every other
 * settings section so the surface reads as one product.
 */
export const McpShortcutSection = () => {
	const { navigateToMcp } = useExtensionState()

	return (
		<div className="vd-card">
			<div className="vd-toggle-row" data-on="false">
				<span className="vd-toggle-icon">
					<ServerIcon className="size-3.5" />
				</span>
				<div className="vd-toggle-copy">
					<div className="vd-toggle-title">MCP Servers</div>
					<div className="vd-toggle-desc">
						Connect Model Context Protocol servers to give VdevAI extra tools, resources and prompts.
					</div>
				</div>
				<button className="vd-save-btn vd-save-btn--inline vdev-brand-btn" onClick={() => navigateToMcp()} type="button">
					Manage
				</button>
			</div>
			<p className="vd-card-note">
				Servers are stored in <code>vdevai_mcp_settings.json</code> and validated before they are enabled.
			</p>
		</div>
	)
}

export default McpShortcutSection
