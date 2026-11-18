/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import PreferredLanguageSetting from "../PreferredLanguageSetting"
import Section from "../Section"

interface GeneralSettingsSectionProps {
	renderSectionHeader: (tabId: string) => JSX.Element | null
}

const GeneralSettingsSection = ({ renderSectionHeader }: GeneralSettingsSectionProps) => {
	// VdevAI: the upstream telemetry/error-reporting opt-in was removed. This
	// fork has no analytics, no crash reporting and no hosted backend, so there is
	// nothing to consent to and no toggle to show.
	return (
		<div>
			{renderSectionHeader("general")}
			<Section>
				<PreferredLanguageSetting />
				<div className="mb-[5px]">
					<p className="text-sm mt-[5px] text-description">
						VdevAI runs locally by default: no usage data or error reports are sent anywhere. Model traffic goes only
						to the provider you configure, or to VdevAI Cloud if you select it.
					</p>
				</div>
			</Section>
		</div>
	)
}

export default GeneralSettingsSection
