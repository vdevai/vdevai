import { CoinsIcon } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { setShowCost, useShowCost } from "./useShowCost"

/**
 * VdevAI: settings row that gates every monetary readout in the UI.
 * Off by default — tokens/time stay visible, dollars stay out of the way.
 */
export const ShowCostRow = () => {
	const showCost = useShowCost()

	return (
		<div className="vd-toggle-row" data-on={showCost}>
			<span className="vd-toggle-icon">
				<CoinsIcon className="size-3.5" />
			</span>
			<div className="vd-toggle-copy">
				<div className="vd-toggle-title">Show cost & spending</div>
				<div className="vd-toggle-desc">
					Reveal dollar amounts ($ per task, per request, and savings) across the app. Off by default — usage is still
					tracked.
				</div>
			</div>
			<Switch checked={showCost} onCheckedChange={(checked) => setShowCost(checked)} />
		</div>
	)
}

export default ShowCostRow
