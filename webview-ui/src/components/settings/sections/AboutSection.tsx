/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { VSCodeLink } from "@vscode/webview-ui-toolkit/react"
import Section from "../Section"

interface AboutSectionProps {
	version: string
	renderSectionHeader: (tabId: string) => JSX.Element | null
}
const AboutSection = ({ version, renderSectionHeader }: AboutSectionProps) => {
	return (
		<div>
			{renderSectionHeader("about")}
			<Section>
				<div className="flex px-4 flex-col gap-2">
					<h2 className="text-lg font-semibold">VdevAI v{version}</h2>
					<p>
						A non-stop AI coding agent powered by Automatic AI Key Rotation, Project Intelligence, and VdevAI Cloud
						plans. Use your own provider keys, local models, or hosted cloud routing so your agent plans, edits,
						tests, debugs, and deploys without hitting quota walls or re-learning your repo.
					</p>
					<p>
						Explore features on the <VSCodeLink href="https://www.vdevai.com">VdevAI</VSCodeLink> or view{" "}
						<VSCodeLink href="https://www.vdevai.com/pricing/">cloud plans & pricing</VSCodeLink>.
					</p>

					<h3 className="text-md font-semibold">Attribution</h3>
					<p>
						VdevAI is built on an Apache-2.0 licensed upstream; the LICENSE is preserved verbatim and the NOTICE file
						records all modifications. See <VSCodeLink href="https://vdevai.com/docs">Documentation</VSCodeLink> for
						details.
					</p>
				</div>
			</Section>
		</div>
	)
}

export default AboutSection
