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
						A zero-login AI coding agent that can use your own provider keys, a local key-rotation pool, or VdevAI
						Cloud. It can create and edit files, explore large projects, use a browser and execute terminal commands
						(after you grant permission) — this needs a <strong>tool-capable</strong> model; some keyless routes are
						chat-only. There is no mandatory account or signup: prompts leave this machine only when you use a remote
						provider or VdevAI Cloud.
					</p>

					<h3 className="text-md font-semibold">Plans</h3>
					<p>
						The free plan includes unlimited BYOK keys, key-rotation ordering, local Ollama and the local savings
						view. VdevAI Cloud adds hosted AI-AUTO + DEEP routing on Pro and a monthly plan. There is no separate
						offline Pro license.
					</p>

					<h3 className="text-md font-semibold">Attribution</h3>
					<p>
						VdevAI is built on an Apache-2.0 licensed upstream; the LICENSE is preserved verbatim and the NOTICE file
						records the modifications. See <VSCodeLink href="https://vdevai.com/docs">Documentation</VSCodeLink> for
						details.
					</p>
				</div>
			</Section>
		</div>
	)
}

export default AboutSection
