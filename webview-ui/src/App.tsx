import { nextUnshownMilestone } from "@shared/cline/milestonePromo"
import type { Boolean, EmptyRequest } from "@shared/proto/cline/common"
import { useCallback, useEffect, useState } from "react"
import AccountView from "./components/account/AccountView"
import ChatView from "./components/chat/ChatView"
import { MilestonePromoModal } from "./components/common/MilestonePromoModal"
import HistoryView from "./components/history/HistoryView"
import McpView from "./components/mcp/configuration/McpConfigurationView"
import { Navbar } from "./components/menu/Navbar"
import SettingsView from "./components/settings/SettingsView"
import WorktreesView from "./components/worktrees/WorktreesView"
import { useClineAuth } from "./context/ClineAuthContext"
import { useExtensionState } from "./context/ExtensionStateContext"
import { useShowNavbar } from "./context/PlatformContext"
import { SetupWizard } from "./custom/onboarding/SetupWizard"
import { Providers } from "./Providers"
import { UiServiceClient } from "./services/grpc-client"

// ----- TESTING ONLY -------------------------------------------------------
// Set to true to force the milestone promo to always appear (ignores the
// task-count gating, signed-in gating and dismissals). Set back to false
// (or delete this block + the usage below) to restore production behavior.
const FORCE_SHOW_MILESTONE_PROMO_FOR_TESTING = false
const FORCED_PROMO_MILESTONE = 10
// --------------------------------------------------------------------------

const AppContent = () => {
	const {
		didHydrateState,
		showWelcome,
		shouldShowAnnouncement,
		showMcp,
		mcpTab,
		showSettings,
		settingsTargetSection,
		showHistory,
		showAccount,
		showWorktrees,
		showAnnouncement,
		setShowAnnouncement,
		setShouldShowAnnouncement,
		closeMcpView,
		navigateToHistory,
		hideSettings,
		hideHistory,
		hideAccount,
		hideWorktrees,
		hideAnnouncement,
		completedTaskCount,
		lastShownMilestonePromo,
		clineMessages: messages,
	} = useExtensionState()
	const { clineUser, organizations, activeOrganization, authResolved } = useClineAuth()
	const showNavbar = useShowNavbar()

	// Dismiss milestone promos locally the moment the user acts, so the dialog
	// never lingers while the extension round-trips the state update.
	const [dismissedPromo, setDismissedPromo] = useState<number | undefined>(undefined)
	// The promo is only shown on the homepage (no active task). Once a task has
	// started the user is focused on the run/completion status and a celebratory
	// popup there is just noise, so we hold the promo until they return home.
	const isHomepage = messages.length === 0
	// Only pitch Cloud credits to signed-out users; a signed-in user already has
	// (or can reach) Cloud access, so the "claim free credits" promo is noise.
	//
	// The milestone is derived from the completed-task *count* alone — never from
	// "a task just finished". Any homepage visit after crossing a milestone shows
	// the promo, so it does not depend on a completion in this session and it
	// survives restarts.
	const activePromo = ((): number | undefined => {
		if (!isHomepage) return undefined
		if (FORCE_SHOW_MILESTONE_PROMO_FOR_TESTING) {
			return dismissedPromo === FORCED_PROMO_MILESTONE ? undefined : FORCED_PROMO_MILESTONE
		}
		// Only show once auth has hydrated: `clineUser` is `null` both when
		// signed out AND before the first auth update, so gating on `!clineUser`
		// alone popped the promo for signed-in users during the brief pre-hydrate
		// window on launch.
		if (!authResolved || clineUser) return undefined
		const milestone = nextUnshownMilestone(completedTaskCount ?? 0, lastShownMilestonePromo ?? 0)
		if (milestone === null || milestone === dismissedPromo) return undefined
		return milestone
	})()

	const showUpdateAnnouncementModal = useCallback(() => {
		setShowAnnouncement(true)
		UiServiceClient.onDidShowAnnouncement({} as EmptyRequest)
			.then((response: Boolean) => {
				setShouldShowAnnouncement(response.value)
			})
			.catch((error) => {
				console.error("Failed to acknowledge announcement:", error)
			})
	}, [setShouldShowAnnouncement, setShowAnnouncement])

	useEffect(() => {
		if (!didHydrateState || showWelcome || !shouldShowAnnouncement || showAnnouncement) {
			return
		}
		showUpdateAnnouncementModal()
	}, [didHydrateState, showWelcome, shouldShowAnnouncement, showAnnouncement, showUpdateAnnouncementModal])

	if (!didHydrateState) {
		return null
	}

	if (showWelcome) {
		return <SetupWizard />
	}

	return (
		<div className="flex h-screen w-full flex-col overflow-hidden">
			{/* Global action bar — rendered once at the app root so it appears on
			    every page (chat, history, settings, MCP, account, worktrees). It now
			    sits in normal document flow (sticky, first flex child) so it pins to
			    the top without overlapping the task card underneath. */}
			{showNavbar && <Navbar />}
			{showSettings && <SettingsView onDone={hideSettings} targetSection={settingsTargetSection} />}
			{showHistory && <HistoryView onDone={hideHistory} />}
			{showMcp && <McpView initialTab={mcpTab} onDone={closeMcpView} />}
			{showAccount && (
				<AccountView
					activeOrganization={activeOrganization}
					clineUser={clineUser}
					onDone={hideAccount}
					organizations={organizations}
				/>
			)}
			{showWorktrees && <WorktreesView onDone={hideWorktrees} />}
			{/* Do not conditionally load ChatView, it's expensive and there's state we don't want to lose (user input, disableInput, askResponse promise, etc.) */}
			<ChatView
				hideAnnouncement={hideAnnouncement}
				isHidden={showSettings || showHistory || showMcp || showAccount || showWorktrees}
				showAnnouncement={showAnnouncement}
				showHistoryView={navigateToHistory}
			/>
			{/* Milestone promo: celebrate N completed tasks and nudge unsigned users
			    toward 10 free Cloud credits. Hidden while the What's New modal is open
			    so the two dialogs never stack; reappears after it closes. */}
			{!showAnnouncement && (
				<MilestonePromoModal milestone={activePromo} onDismiss={() => setDismissedPromo(activePromo)} />
			)}
		</div>
	)
}

const App = () => {
	return (
		<Providers>
			<AppContent />
		</Providers>
	)
}

export default App
