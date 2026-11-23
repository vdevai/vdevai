/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { StringRequest } from "@shared/proto/cline/common"
import { BrainIcon, FileTextIcon, RefreshCwIcon, SparklesIcon } from "lucide-react"
import { updateSetting } from "@/components/settings/utils/settingsHandlers"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { FileServiceClient } from "@/services/grpc-client"
import { useProjectIntelligence } from "./useProjectIntelligence"

const TONE: Record<string, string> = {
	active: "border-(--vscode-charts-green)/60 text-(--vscode-charts-green)",
	indexing: "border-(--vscode-charts-blue)/60 text-(--vscode-charts-blue)",
	not_initialized: "border-(--vscode-charts-yellow)/60 text-(--vscode-charts-yellow)",
	off: "border-menu-foreground/20 text-description",
}

/**
 * Compact `PI` status pill for the chat input bar. Opens quick actions:
 * Initialize / Refresh / View files / Toggle, plus a link to Settings.
 */
export const PiStatusBadge = () => {
	const { navigateToSettings } = useExtensionState()
	const { state, label, enabled, initialized, loading, error, initialize, refresh } = useProjectIntelligence()

	const openFile = (fileName: string) => {
		FileServiceClient.openFileRelativePath(StringRequest.create({ value: `.project-ai/${fileName}` })).catch((openError) =>
			console.error("Failed to open Project Intelligence file:", openError),
		)
	}

	return (
		<Popover>
			<PopoverTrigger asChild>
				<button
					aria-label="Project Intelligence"
					className={`inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[10px] font-medium ${TONE[state]}`}
					data-testid="pi-badge"
					title="Project Intelligence: repository facts injected once per task"
					type="button">
					<BrainIcon className="size-3" />
					{loading ? "PI…" : label}
				</button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-64 p-2 text-xs" side="top">
				<div className="px-1 pb-1 font-medium text-foreground">Project Intelligence</div>
				<p className="m-0 px-1 pb-2 text-description">
					{enabled
						? initialized
							? "`.project-ai/` is injected once per task (cache-safe) and updated locally when tasks finish."
							: "Index this repository into `.project-ai/` for faster, lower-token tasks."
						: "Project Intelligence is off. Turn it on to inject `.project-ai/` on the first turn."}
				</p>

				{error && <p className="m-0 px-1 pb-2 text-error">{error}</p>}

				<div className="flex flex-col gap-1">
					<button
						className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
						disabled={!enabled || state === "indexing"}
						onClick={() => void initialize({ refresh: initialized })}
						type="button">
						<SparklesIcon className="size-3.5" />
						{initialized ? "Refresh index" : "Initialize"}
					</button>
					<button
						className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
						disabled={loading}
						onClick={() => void refresh()}
						type="button">
						<RefreshCwIcon className="size-3.5" />
						Re-check status
					</button>
					{initialized && (
						<div className="flex flex-col gap-1 border-menu-foreground/10 border-t pt-1">
							<button
								className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
								onClick={() => openFile("overview.md")}
								type="button">
								<FileTextIcon className="size-3.5" />
								View overview.md
							</button>
							<button
								className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
								onClick={() => openFile("patterns.md")}
								type="button">
								<FileTextIcon className="size-3.5" />
								View patterns.md
							</button>
							<button
								className="flex items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
								onClick={() => openFile("progress.md")}
								type="button">
								<FileTextIcon className="size-3.5" />
								View progress.md
							</button>
						</div>
					)}
					<div className="flex flex-col gap-1 border-menu-foreground/10 border-t pt-1">
						<button
							className="rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
							onClick={() => updateSetting("projectIntelligenceEnabled", !enabled)}
							type="button">
							{enabled ? "Turn off" : "Turn on"}
						</button>
						<button
							className="rounded px-2 py-1.5 text-left hover:bg-(--vscode-toolbar-hoverBackground)"
							onClick={() => navigateToSettings("features")}
							type="button">
							Open settings
						</button>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	)
}

export default PiStatusBadge
