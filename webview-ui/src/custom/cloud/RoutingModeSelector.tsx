/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

interface RoutingModeSelectorProps {
	value: string
	availableModes: string[]
	disabled?: boolean
	onChange: (mode: string) => void
}

const MODES = [
	{
		id: "auto",
		label: "AI-AUTO",
		description: "Hosted smart routing on Pro: stronger planner, fast cached edits, best credit efficiency.",
	},
	{ id: "deep", label: "DEEP", description: "DeepSeek V4 Pro plus the premium frontier model picker. Included in Pro." },
] as const

export const RoutingModeSelector = ({ value, availableModes, disabled, onChange }: RoutingModeSelectorProps) => (
	<div className="flex flex-col gap-2">
		<div className="flex gap-1 rounded-md border border-border-panel bg-white/2 p-1">
			{MODES.map((mode) => {
				const enabled = availableModes.includes(mode.id)
				const selected = value === mode.id
				return (
					<button
						aria-pressed={selected}
						className={`flex-1 rounded px-2 py-1.5 text-xs font-semibold transition-colors ${
							selected ? "vdev-mode-active" : "text-description hover:bg-list-background-hover"
						} ${!enabled ? "cursor-not-allowed opacity-35" : "cursor-pointer"}`}
						disabled={!enabled || disabled}
						key={mode.id}
						onClick={() => onChange(mode.id)}
						title={enabled ? mode.description : `${mode.label} is not available on your plan`}
						type="button">
						{mode.label}
					</button>
				)
			})}
		</div>
		<p className="text-xs text-description">
			{MODES.find((mode) => mode.id === value)?.description ?? "Choose how VdevAI routes each step."}
		</p>
	</div>
)
