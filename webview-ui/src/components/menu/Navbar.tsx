import { HistoryIcon, PlusIcon, SettingsIcon, UserCircleIcon } from "lucide-react"
import { useCallback, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { VdevLogo } from "@/custom/brand/VdevLogo"
import { openSettingsWindow, toggleChatWindow } from "@/custom/extMessage"
import { TaskServiceClient } from "@/services/grpc-client"
import { useExtensionState } from "../../context/ExtensionStateContext"

export const Navbar = () => {
	const { navigateToHistory, navigateToAccount, navigateToChat, showHistory, showAccount, showSettings } = useExtensionState()

	// Which page is currently visible — used to highlight the matching tab.
	// When none of the overlay views are open, the chat/home is active.
	const activePage = showHistory ? "history" : showAccount ? "account" : showSettings ? "settings" : "chat"

	// "New task" action, shared by the left brand logo and the [+ New] tab.
	const startNewTask = useCallback(() => {
		// Close the current task, then navigate to the chat view
		TaskServiceClient.clearTask({})
			.catch((error) => {
				console.error("Failed to clear task:", error)
			})
			.finally(() => navigateToChat())
	}, [navigateToChat])

	// VdevAI: full-length, thin (28px) top bar. Left: brand logo (acts as New).
	// Right: flat control group [+ New] [maximize] [history] [account] [settings].
	const TABS = useMemo(
		() => [
			{
				id: "chat",
				label: "New Task",
				icon: PlusIcon,
				navigate: startNewTask,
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
		[startNewTask, navigateToHistory, navigateToAccount],
	)

	return (
		<nav aria-label="VdevAI actions" className="vd-globalbar" id="cline-navbar-container">
			{/* Left: brand logo — clicking it starts a new task (same as [+ New]). */}
			<button aria-label="New Task" className="vd-globalbar-brand" onClick={startNewTask} type="button">
				<VdevLogo monochrome size={24} title="" />
				<span className="vd-globalbar-brand-label">
					Vdev<span className="vd-globalbar-brand-ai">AI</span>
					<span className="vd-globalbar-brand-call">();</span>
				</span>
			</button>
			<div className="vd-navbar-group" role="toolbar">
				{TABS.map((tab) => {
					// "chat" and "settings" highlight; maximize is momentary so it never does.
					const isActive = tab.id === activePage
					return (
						<Tooltip key={`navbar-tooltip-${tab.id}`}>
							<TooltipContent side="bottom">{tab.label}</TooltipContent>
							<TooltipTrigger asChild>
								<Button
									aria-current={isActive ? "page" : undefined}
									aria-label={tab.label}
									className={`vd-navbar-tab h-7 gap-1.5 px-2.5${isActive ? " vd-navbar-tab--active" : ""}`}
									data-active={isActive ? "true" : undefined}
									data-testid={`tab-${tab.id}`}
									onClick={() => tab.navigate()}
									size="sm"
									variant="icon">
									<tab.icon className="stroke-1 [svg]:size-3.5" size={16} />
									<span className="vd-navbar-label">{tab.label.split(" ")[0]}</span>
									{tab.dot ? <span aria-hidden className="vd-navbar-dot" /> : null}
								</Button>
							</TooltipTrigger>
						</Tooltip>
					)
				})}
			</div>
		</nav>
	)
}
