import { HeroUIProvider } from "@heroui/react"
import { type ReactNode } from "react"
import { ClineAuthProvider } from "./context/ClineAuthContext"
import { ExtensionStateContextProvider } from "./context/ExtensionStateContext"
import { PlatformProvider } from "./context/PlatformContext"

/**
 * VdevAI fork: the upstream PostHog provider was removed, so the webview
 * bundle no longer contains analytics code and cannot emit click/event data.
 */
export function Providers({ children }: { children: ReactNode }) {
	return (
		<PlatformProvider>
			<ExtensionStateContextProvider>
				<ClineAuthProvider>
					<HeroUIProvider>{children}</HeroUIProvider>
				</ClineAuthProvider>
			</ExtensionStateContextProvider>
		</PlatformProvider>
	)
}
