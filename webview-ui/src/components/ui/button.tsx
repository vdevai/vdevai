import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import * as React from "react"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 cursor-pointer [&_svg]:size-2 overflow-hidden",
	{
		variants: {
			variant: {
				// VdevAI theme: indigo→cyan commit button, everywhere.
				default:
					"bg-[linear-gradient(135deg,#6366f1,#06b6d4)] text-white border-0 shadow-[0_2px_10px_rgba(99,102,241,0.32)] hover:brightness-110 active:brightness-95",
				secondary:
					"bg-[color-mix(in_srgb,var(--vscode-foreground)_7%,transparent)] text-foreground border border-[var(--vd-hairline)] hover:bg-[color-mix(in_srgb,var(--vscode-foreground)_13%,transparent)] hover:border-[rgba(99,102,241,0.45)] shadow-none",
				error: "bg-[#e11d48] text-white hover:bg-[#f43f5e] shadow-[0_2px_10px_rgba(225,29,72,0.28)]",
				outline: "border border-[rgba(99,102,241,0.45)] text-foreground hover:bg-[rgba(99,102,241,0.12)] shadow-none",
				"outline-primary":
					"!bg-transparent !border-[var(--vscode-button-background)] !border-[1px] !border-solid !text-[var(--vscode-button-background)] !hover:bg-[color-mix(in_srgb,var(--vscode-button-background)_15%,transparent)] !active:bg-[color-mix(in_srgb,var(--vscode-button-background)_25%,transparent)]",
				ghost: "hover:bg-accent/10",
				link: "text-link underline-offset-4 hover:underline p-0 m-0 cursor-text select-text hover:text-link-hover",
				text: "text-foreground cursor-text select-text p-0 m-0",
				icon: "hover:opacity-80 p-0 m-0 border-0 cursor-pointer hover:shadow-none focus:ring-0 focus:ring-offset-0",
				cline: "bg-[linear-gradient(135deg,#6366f1,#06b6d4)] text-white border-0",
				success:
					"bg-[linear-gradient(135deg,#10b981,#06b6d4)] text-white border-0 hover:brightness-110 shadow-[0_2px_10px_rgba(16,185,129,0.28)]",
				danger: "bg-[linear-gradient(135deg,#f43f5e,#e11d48)] text-white border-0 hover:brightness-110 shadow-[0_2px_10px_rgba(244,63,94,0.3)] disabled:opacity-45",
			},
			size: {
				default: "py-1.5 px-4 [&_svg]:size-3",
				sm: "py-1 px-3 text-sm [&_svg]:size-2",
				xs: "p-1 text-xs [&_svg]:size-2",
				lg: "py-4 px-8 [&_svg]:size-4 font-medium",
				icon: "px-0.5 m-0 [&_svg]:size-2",
				header: "py-1 px-4 [&_svg]:size-2.5",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
)

// The variants name of buttonVariants
export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"]

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
	asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
	({ className, variant, size, asChild = false, ...props }, ref) => {
		const Comp = asChild ? Slot : "button"
		return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
	},
)
Button.displayName = "Button"

export { Button, buttonVariants }
