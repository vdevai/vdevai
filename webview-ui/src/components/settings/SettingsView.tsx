import type { ExtensionMessage } from "@shared/ExtensionMessage"
import { ResetStateRequest } from "@shared/proto/cline/state"
import { UserOrganization } from "@shared/proto/index.cline"
import {
	Cloud,
	FlaskConical,
	HardDriveDownload,
	Info,
	type LucideIcon,
	Network,
	ServerIcon,
	SlidersHorizontal,
	Wrench,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { useEvent } from "react-use"
import { useClineAuth } from "@/context/ClineAuthContext"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { useCloud } from "@/custom/cloud/useCloud"
import { McpShortcutSection } from "@/custom/McpShortcutSection"
import { StateServiceClient } from "@/services/grpc-client"
import { isAdminOrOwner } from "../account/helpers"
import { Tab, TabContent, TabList, TabTrigger } from "../common/Tab"
import AboutSection from "./sections/AboutSection"
import ApiConfigurationSection from "./sections/ApiConfigurationSection"
import { CloudSection } from "./sections/CloudSection"
import DebugSection from "./sections/DebugSection"
import { OmniRouteSection } from "./sections/OmniRouteSection"
import { OtherSettingsSection } from "./sections/OtherSettingsSection"
import { RemoteConfigSection } from "./sections/RemoteConfigSection"

const IS_DEV = process.env.IS_DEV

// Tab definitions
type SettingsTabID = "cloud" | "omniroute" | "api-config" | "mcp" | "other" | "about" | "debug" | "remote-config"
interface SettingsTab {
	id: SettingsTabID
	name: string
	tooltipText: string
	headerText: string
	icon: LucideIcon
	hidden?: (params?: { activeOrganization: UserOrganization | null }) => boolean
}

export const SETTINGS_TABS: SettingsTab[] = [
	{
		id: "cloud",
		name: "Plan & Usage",
		tooltipText: "VdevAI Cloud plan, usage and AI-AUTO/DEEP routing",
		headerText: "Plan & Usage",
		icon: Cloud,
	},
	{
		id: "api-config",
		name: "AI Providers",
		tooltipText: "AI provider configuration",
		headerText: "AI Providers",
		icon: SlidersHorizontal,
	},
	{
		id: "omniroute",
		name: "AI Key Rotation",
		tooltipText: "Your API key failover order, keys and Pro license",
		headerText: "AI Key Rotation",
		icon: Network,
	},
	{
		id: "mcp",
		name: "MCP Settings",
		tooltipText: "Model Context Protocol servers",
		headerText: "MCP Settings",
		icon: ServerIcon,
	},
	{
		id: "other",
		name: "Other",
		tooltipText: "Features, browser, terminal, general and rules",
		headerText: "Other",
		icon: Wrench,
	},
	{
		id: "remote-config",
		name: "Remote Config",
		tooltipText: "Remotely configured fields",
		headerText: "Remote Config",
		icon: HardDriveDownload,
		hidden: ({ activeOrganization } = { activeOrganization: null }) =>
			!activeOrganization || !isAdminOrOwner(activeOrganization),
	},
	{
		id: "about",
		name: "About",
		tooltipText: "About VdevAI",
		headerText: "About",
		icon: Info,
	},
	// Only show in dev mode
	{
		id: "debug",
		name: "Debug",
		tooltipText: "Debug Tools",
		headerText: "Debug",
		icon: FlaskConical,
		hidden: () => !IS_DEV,
	},
]

type SettingsViewProps = {
	onDone: () => void
	targetSection?: string
}

// The active tab's icon/title/purpose is rendered once in the header band above
// the nav (see .vd-settings-head), so per-section headers would duplicate it.
const renderSectionHeader = (_tabId: string): JSX.Element | null => null

const TAB_ALIASES: Record<string, string> = {
	features: "other",
	browser: "other",
	terminal: "other",
	general: "other",
}

const normalizeTab = (tabId?: string): string => {
	const normalized = TAB_ALIASES[tabId ?? ""] ?? tabId ?? "cloud"
	return SETTINGS_TABS.some((tab) => tab.id === normalized) ? normalized : "cloud"
}

const SettingsView = ({ targetSection }: SettingsViewProps) => {
	// Memoize to avoid recreation
	const TAB_CONTENT_MAP: Record<SettingsTabID, React.FC<any>> = useMemo(
		() => ({
			"api-config": ApiConfigurationSection,
			omniroute: OmniRouteSection,
			cloud: CloudSection,
			mcp: McpShortcutSection,
			other: OtherSettingsSection,
			"remote-config": RemoteConfigSection,
			about: AboutSection,
			debug: DebugSection,
		}),
		[],
	) // Empty deps - these imports never change

	const { version, settingsInitialModelTab } = useExtensionState()
	const { activeOrganization } = useClineAuth()
	const { state: cloudState, plans: cloudPlans } = useCloud()

	const [activeTab, setActiveTab] = useState<string>(normalizeTab(targetSection))

	// Optimized message handler with early returns
	const handleMessage = useCallback((event: MessageEvent) => {
		const message: ExtensionMessage = event.data
		if (message.type !== "grpc_response") {
			return
		}

		const grpcMessage = message.grpc_response?.message
		if (grpcMessage?.key !== "scrollToSettings") {
			return
		}

		const tabId = grpcMessage.value
		if (!tabId) {
			return
		}

		// Check if valid tab ID (old Features/Browser/Terminal/General map to Other)
		const normalizedTab = TAB_ALIASES[tabId] ?? tabId
		if (SETTINGS_TABS.some((tab) => tab.id === normalizedTab)) {
			setActiveTab(normalizedTab)
			return
		}

		// Fallback to element scrolling
		requestAnimationFrame(() => {
			const element = document.getElementById(tabId)
			if (!element) {
				return
			}

			element.scrollIntoView({ behavior: "smooth" })
			element.style.transition = "background-color 0.5s ease"
			element.style.backgroundColor = "var(--vscode-textPreformat-background)"

			setTimeout(() => {
				element.style.backgroundColor = "transparent"
			}, 1200)
		})
	}, [])

	useEvent("message", handleMessage)

	// Memoized reset state handler
	const handleResetState = useCallback(async (resetGlobalState?: boolean) => {
		try {
			await StateServiceClient.resetState(ResetStateRequest.create({ global: resetGlobalState }))
		} catch (error) {
			console.error("Failed to reset state:", error)
		}
	}, [])

	// Update active tab when targetSection changes
	useEffect(() => {
		if (targetSection) {
			setActiveTab(normalizeTab(targetSection))
		}
	}, [targetSection])

	// Memoized tab item renderer
	const renderTabItem = useCallback(
		(tab: (typeof SETTINGS_TABS)[0]) => {
			return (
				<TabTrigger
					className="vd-settings-pill"
					data-active={activeTab === tab.id}
					data-testid={`tab-${tab.id}`}
					key={tab.id}
					value={tab.id}>
					<tab.icon className="w-3.5 h-3.5 shrink-0" />
					<span>{tab.name}</span>
				</TabTrigger>
			)
		},
		[activeTab],
	)

	// Memoized active content component
	const renderSection = useCallback(
		(id: string) => {
			const Component = TAB_CONTENT_MAP[id as keyof typeof TAB_CONTENT_MAP]
			if (!Component) {
				return null
			}

			// Special props for specific components
			const props: any = { renderSectionHeader }
			if (id === "debug") {
				props.onResetState = handleResetState
			} else if (id === "about") {
				props.version = version
			} else if (id === "api-config") {
				props.initialModelTab = settingsInitialModelTab
			}

			return <Component {...props} />
		},
		[TAB_CONTENT_MAP, handleResetState, renderSectionHeader, settingsInitialModelTab, version],
	)

	const ActiveContent = useMemo(() => renderSection(activeTab), [activeTab, renderSection])

	// Header band styled like the settings popup: gradient icon tile + title + one-line purpose.
	const activeMeta = SETTINGS_TABS.find((tab) => tab.id === activeTab)
	const ActiveIcon = activeMeta?.icon
	const cloudPlan = cloudPlans.find((plan) => plan.id === cloudState.plan)
	const isPaidPlan = cloudState.plan !== "free"
	// "No Login Required" is a marketing claim for the signed-out state; once a
	// user is signed in it reads as a contradiction next to their email.
	const planLabel = isPaidPlan
		? (cloudPlan?.label ?? `${cloudState.plan.charAt(0).toUpperCase()}${cloudState.plan.slice(1)}`)
		: cloudState.signedIn
			? "Free · BYOK"
			: "Free Forever · No Login Required"
	const priceLabel = isPaidPlan && cloudPlan ? `$${cloudPlan.priceUsd.toFixed(2)}/mo` : ""

	return (
		<Tab data-vd="settings">
			<div className="vd-settings-hero">
				<div className="vd-settings-hero-main">
					<span className="vd-settings-hero-icon">{ActiveIcon && <ActiveIcon className="size-4" />}</span>
					<div className="min-w-0">
						<div className="vd-settings-breadcrumb">
							<span className="vd-settings-crumb">SETTINGS</span>
							<span className="vd-settings-crumb-sep">/</span>
							<h2 className="vd-settings-hero-title">{activeMeta?.headerText ?? "Settings"}</h2>
						</div>
						{activeMeta?.tooltipText && <p className="vd-settings-hero-sub">{activeMeta.tooltipText}</p>}
					</div>
				</div>
				<div className="vd-settings-plan-pill">
					<span className={`h-2 w-2 rounded-full ${cloudState.signedIn ? "bg-emerald-500" : "bg-slate-400"}`} />
					<span className="font-semibold">{planLabel}</span>
					{priceLabel && (
						<>
							<span className="opacity-40">·</span>
							<span className="font-mono tabular-nums">{priceLabel}</span>
						</>
					)}
				</div>
			</div>

			<div className="flex flex-col flex-1 overflow-hidden">
				<div className="vd-settings-dock">
					<TabList className="vd-settings-nav shrink-0" onValueChange={setActiveTab} value={activeTab}>
						{SETTINGS_TABS.filter((tab) => !tab.hidden?.({ activeOrganization })).map(renderTabItem)}
					</TabList>
				</div>

				<TabContent className="flex-1 overflow-auto">{ActiveContent}</TabContent>
			</div>
		</Tab>
	)
}

export default SettingsView
