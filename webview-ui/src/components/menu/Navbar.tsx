import { HistoryIcon, PlusIcon, SettingsIcon, UserCircleIcon } from "lucide-react"
import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { openSettingsWindow } from "@/custom/extMessage"
import { TaskServiceClient } from "@/services/grpc-client"
import { useExtensionState } from "../../context/ExtensionStateContext"

export const Navbar = () => {
	const { navigateToHistory, navigateToAccount, navigateToChat } = useExtensionState()

	// VdevAI: "New Task" lives next to the actions; Account is pinned to the left edge
	// of the row and MCP is gone (it is reachable from Settings → MCP Servers).
	const PRIMARY_TABS = useMemo(
		() => [
			{
				id: "chat",
				name: "Chat",
				tooltip: "New Task",
				icon: PlusIcon,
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
				id: "history",
				name: "History",
				tooltip: "History",
				icon: HistoryIcon,
				navigate: navigateToHistory,
			},
			{
				id: "settings",
				name: "Settings",
				tooltip: "Settings (opens in a window)",
				icon: SettingsIcon,
				// Opens the settings popout in the editor area — the sidebar is too
				// narrow for a full settings screen.
				navigate: openSettingsWindow,
			},
		],
		[navigateToChat, navigateToHistory],
	)

	const renderTab = (tab: (typeof PRIMARY_TABS)[number], keyPrefix: string) => (
		<Tooltip key={`${keyPrefix}-tooltip-${tab.id}`}>
			<TooltipContent side="bottom">{tab.tooltip}</TooltipContent>
			<TooltipTrigger asChild>
				<Button
					aria-label={tab.tooltip}
					className="p-0 h-7"
					data-testid={`tab-${tab.id}`}
					onClick={() => tab.navigate()}
					size="icon"
					variant="icon">
					<tab.icon className="stroke-1 [svg]:size-4" size={18} />
				</Button>
			</TooltipTrigger>
		</Tooltip>
	)

	return (
		<nav
			className="vd-navbar flex-none inline-flex w-full justify-between bg-transparent gap-2 mb-1 z-10 border-none items-center px-2"
			id="cline-navbar-container">
			<Tooltip>
				<TooltipContent side="bottom">Account</TooltipContent>
				<TooltipTrigger asChild>
					<Button
						aria-label="Account"
						className="vd-navbar-account p-0 h-7 rounded-full"
						data-testid="tab-account"
						onClick={() => navigateToAccount()}
						size="icon"
						variant="icon">
						<UserCircleIcon className="stroke-1 [svg]:size-4" size={18} />
					</Button>
				</TooltipTrigger>
			</Tooltip>
			<div className="flex items-center gap-1.5">{PRIMARY_TABS.map((tab) => renderTab(tab, "navbar"))}</div>
		</nav>
	)
}
