import { HistoryIcon, PlusIcon, SettingsIcon, UserCircleIcon } from "lucide-react"
import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { openSettingsWindow, toggleChatWindow } from "@/custom/extMessage"
import { TaskServiceClient } from "@/services/grpc-client"
import { useExtensionState } from "../../context/ExtensionStateContext"

export const Navbar = () => {
	const { navigateToHistory, navigateToAccount, navigateToChat } = useExtensionState()

	// VdevAI: one compact, grouped control pill. New-look layout (matches the
	// mock): [+ New] [maximize] [history] [account] [settings]. The account icon
	// now sits inside the group — historically it was pinned to the far-left edge,
	// which left the actions stranded on the right and split the toolbar in two.
	const TABS = useMemo(
		() => [
			{
				id: "chat",
				label: "New Task",
				icon: PlusIcon,
				primary: true,
				navigate: () => {
					// Close the current task, then navigate to the chat view
					TaskServiceClient.clearTask({})
						.catch((error) => {
							console.error("Failed to clear task:", error)
						})
						.finally(() => navigateToChat())
				},
			},
			{
				id: "maximize",
				label: "Maximize Chat",
				icon: (props: { className?: string; size?: number }) => (
					<svg
						aria-hidden="true"
						className={props.className}
						fill="none"
						height={props.size ?? 18}
						stroke="currentColor"
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth={1.6}
						viewBox="0 0 24 24"
						width={props.size ?? 18}>
						{/* four corner brackets = "expand → editor" */}
						<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
					</svg>
				),
				navigate: toggleChatWindow,
			},
			{
				id: "history",
				label: "History",
				icon: HistoryIcon,
				navigate: navigateToHistory,
			},
			{
				id: "account",
				label: "Account",
				icon: UserCircleIcon,
				// small "has updates / signed-in" dot, mirrors the mock
				dot: true,
				navigate: () => navigateToAccount(),
			},
			{
				id: "settings",
				label: "Settings (opens in a window)",
				icon: SettingsIcon,
				// Opens the settings popout in the editor area — the sidebar is too
				// narrow for a full settings screen.
				navigate: openSettingsWindow,
			},
		],
		[navigateToChat, navigateToHistory, navigateToAccount],
	)

	return (
		<nav
			aria-label="VdevAI actions"
			className="vd-navbar flex-none inline-flex w-full justify-end bg-transparent gap-2 mb-1 z-10 border-none items-center px-2"
			id="cline-navbar-container">
			<div className="vd-navbar-group" role="toolbar">
				{TABS.map((tab) => (
					<Tooltip key={`navbar-tooltip-${tab.id}`}>
						<TooltipContent side="bottom">{tab.label}</TooltipContent>
						<TooltipTrigger asChild>
							<Button
								aria-label={tab.label}
								className={`vd-navbar-tab p-0 h-7${tab.primary ? " vd-navbar-tab--primary" : ""}`}
								data-testid={`tab-${tab.id}`}
								onClick={() => tab.navigate()}
								size="icon"
								variant="icon">
								<tab.icon className="stroke-1 [svg]:size-4" size={18} />
								{tab.dot ? <span aria-hidden className="vd-navbar-dot" /> : null}
							</Button>
						</TooltipTrigger>
					</Tooltip>
				))}
			</div>
		</nav>
	)
}
