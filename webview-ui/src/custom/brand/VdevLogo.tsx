import type { CSSProperties } from "react"

/**
 * VdevAI mark — `</>` : the code tag. Reads at 16px, means "developer tool",
 * and needs no metaphor.
 *
 * - default      → white brackets + cyan slash, for the badge
 * - `monochrome` → single-colour (currentColor), for the activity bar
 */
export const VdevGlyph = ({
	className = "",
	style,
	monochrome = false,
}: {
	className?: string
	style?: CSSProperties
	monochrome?: boolean
}) => (
	<svg
		aria-hidden
		className={`vd-glyph ${className}`.trim()}
		fill="none"
		style={style}
		viewBox="0 0 24 24"
		xmlns="http://www.w3.org/2000/svg">
		<g strokeLinecap="round" strokeLinejoin="round">
			<path d="M8 6.5 2.5 12 8 17.5" stroke={monochrome ? "currentColor" : "#ffffff"} strokeWidth="2.1" />
			<path d="M16 6.5 21.5 12 16 17.5" stroke={monochrome ? "currentColor" : "#ffffff"} strokeWidth="2.1" />
			<path d="M10.8 18.4 14.2 5.6" stroke={monochrome ? "currentColor" : "#22d3ee"} strokeWidth="1.95" />
		</g>
	</svg>
)

type VdevLogoProps = {
	/** Outer tile size in pixels (the rounded-square badge). */
	size?: number
	/** Extra classes for the tile. */
	className?: string
	/** Accessible label; pass "" when the logo is decorative next to text. */
	title?: string
	/** Drop the badge and render a single-colour glyph (activity bar, inline). */
	monochrome?: boolean
}

/**
 * VdevAI logo: dark navy rounded-square badge with the `</>` mark.
 * Radius is 24% of the size, app-icon proportions.
 */
export const VdevLogo = ({ size = 32, className = "", title = "VdevAI", monochrome = false }: VdevLogoProps) => {
	const radius = Math.round(size * 0.24)
	const glyphSize = Math.round(size * 0.56)

	return (
		<span
			aria-label={title || undefined}
			className={`vd-logo ${monochrome ? "vd-logo--bare" : ""} ${className}`.trim()}
			role={title ? "img" : undefined}
			style={{ width: size, height: size, borderRadius: radius }}>
			<VdevGlyph monochrome={monochrome} style={{ width: glyphSize, height: glyphSize }} />
		</span>
	)
}

/**
 * Text lockup: **Vdev**AI ();  — "Vdev" inherits the text colour, "AI" is the brand
 * cyan, and the call signature stays muted.
 */
export const VdevWordmark = ({ className = "", size = 20 }: { className?: string; size?: number }) => (
	<span className={`vd-wordmark ${className}`.trim()} style={{ fontSize: size }}>
		Vdev<span className="vd-wordmark-ai">AI</span>
		<span className="vd-wordmark-call">();</span>
	</span>
)

export default VdevLogo
