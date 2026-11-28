import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./main.css"
import "./index.css"
import { SettingsWindow } from "@/custom/SettingsWindow"
import App from "./App.tsx"
// VdevAI: applies the persisted "show cost" choice to <body> before first paint.
import "@/custom/useShowCost"

declare global {
	interface Window {
		/** Injected by the extension host when the webview is the settings popout. */
		__VD_VIEW__?: string
		/** Initial settings tab requested by the sidebar (for example "api-config"). */
		__VD_SETTINGS_TARGET__?: string
		/** True when the chat is maximized in an editor panel, so the sidebar renders a card instead. */
		__VD_CHAT_PANEL_OPEN__?: boolean
	}
}

// The same bundle serves two surfaces: the sidebar chat and the settings popout.
const isSettingsWindow = window.__VD_VIEW__ === "settings"

createRoot(document.getElementById("root")!).render(
	<StrictMode>
		{isSettingsWindow ? <SettingsWindow initialTargetSection={window.__VD_SETTINGS_TARGET__} /> : <App />}
	</StrictMode>,
)
