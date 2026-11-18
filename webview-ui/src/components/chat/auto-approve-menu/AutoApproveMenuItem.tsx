import styled from "styled-components"
import { ActionMetadata } from "./types"

interface AutoApproveMenuItemProps {
	action: ActionMetadata
	isChecked: (action: ActionMetadata) => boolean
	onToggle: (action: ActionMetadata, checked: boolean) => Promise<void>
	showIcon?: boolean
	disabled?: boolean
}

const SubOptionAnimateIn = styled.div<{ show: boolean; inert?: string }>`
  position: relative;
  transform: ${(props) => (props.show ? "scaleY(1)" : "scaleY(0)")};
  transform-origin: top;
  padding-left: 24px;
  opacity: ${(props) => (props.show ? "1" : "0")};
  height: ${(props) => (props.show ? "auto" : "0")}; /* Manage height for layout */
  overflow: visible; /* Allow tooltips to escape */
  transition: transform 0.2s ease-in-out;
`

const AutoApproveMenuItem = ({ action, isChecked, onToggle, showIcon = true, disabled = false }: AutoApproveMenuItemProps) => {
	const checked = isChecked(action)

	const onChange = async (e: React.MouseEvent) => {
		if (disabled) {
			return
		}
		e.stopPropagation()
		await onToggle(action, !checked)
	}

	const content = (
		<div className="w-full" style={{ opacity: disabled ? 0.5 : 1 }}>
			<button
				aria-checked={checked}
				className={`vd-approve-row ${checked ? "vd-approve-row--on" : ""}`}
				disabled={disabled}
				onClick={onChange}
				role="switch"
				type="button">
				{showIcon && (
					<span className="vd-approve-icon">
						<span className={`codicon ${action.icon}`} />
					</span>
				)}
				<span className="vd-approve-label">{action.label}</span>
				<span aria-hidden className="vd-switch">
					<span className="vd-switch-knob" />
				</span>
			</button>
			{action.subAction && (
				<SubOptionAnimateIn inert={!checked ? "" : undefined} show={checked}>
					<AutoApproveMenuItem action={action.subAction} isChecked={isChecked} onToggle={onToggle} />
				</SubOptionAnimateIn>
			)}
		</div>
	)

	return content
}

export default AutoApproveMenuItem
