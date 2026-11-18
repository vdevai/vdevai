import { VSCodeButton } from "@vscode/webview-ui-toolkit/react"

interface SuccessButtonTWProps extends React.ComponentProps<typeof VSCodeButton> {}

/** VdevAI completion action: brand gradient instead of the upstream green. */
const SuccessButtonTW: React.FC<SuccessButtonTWProps> = (props) => (
	<VSCodeButton {...props} className={`vd-success-btn ${props.className || ""}`.trim()} />
)

export default SuccessButtonTW
