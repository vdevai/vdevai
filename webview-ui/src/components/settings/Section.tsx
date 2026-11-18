import { HTMLAttributes } from "react"

type SectionProps = HTMLAttributes<HTMLDivElement>

/**
 * Settings panel card.
 *
 * All settings sections render through this component, so the VdevAI card look
 * (rounded, indigo-tinted gradient, hairline border) is applied everywhere in one
 * place instead of being re-implemented per section.
 */
export const Section = ({ className, ...props }: SectionProps) => (
	<div className={`vd-card flex flex-col gap-3 ${className || ""}`} {...props} />
)

export default Section
