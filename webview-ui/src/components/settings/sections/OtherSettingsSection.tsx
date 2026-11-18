/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import ClineRulesToggleModal from "@/components/cline-rules/ClineRulesToggleModal"
import BrowserSettingsSection from "./BrowserSettingsSection"
import FeatureSettingsSection from "./FeatureSettingsSection"
import GeneralSettingsSection from "./GeneralSettingsSection"
import TerminalSettingsSection from "./TerminalSettingsSection"

interface OtherSettingsSectionProps {
	renderSectionHeader: (tabId: string) => JSX.Element | null
}

const noSectionHeader = (_tabId: string): JSX.Element | null => null

const heading = "text-xs font-semibold uppercase tracking-wider text-description"

/**
 * Consolidated "Other" tab. Keeps feature flags, browser, terminal and general
 * preferences together, while preserving the old target ids via SettingsView's
 * alias mapping.
 */
export const OtherSettingsSection = ({ renderSectionHeader }: OtherSettingsSectionProps) => (
	<div className="flex flex-col gap-6 pb-6">
		{renderSectionHeader("other")}

		<section>
			<h3 className={heading}>Features</h3>
			<FeatureSettingsSection renderSectionHeader={noSectionHeader} />
		</section>

		<section>
			<h3 className={heading}>Rules &amp; Workflows</h3>
			<div className="flex items-center justify-between gap-3 px-4 py-2">
				<p className="m-0 text-xs text-description">
					Manage project rules, global rules and reusable workflows. The same editor opens from the chat toolbar.
				</p>
				<ClineRulesToggleModal />
			</div>
		</section>

		<section>
			<h3 className={heading}>Browser</h3>
			<BrowserSettingsSection renderSectionHeader={noSectionHeader} />
		</section>

		<section>
			<h3 className={heading}>Terminal</h3>
			<TerminalSettingsSection renderSectionHeader={noSectionHeader} />
		</section>

		<section>
			<h3 className={heading}>General</h3>
			<GeneralSettingsSection renderSectionHeader={noSectionHeader} />
		</section>
	</div>
)
