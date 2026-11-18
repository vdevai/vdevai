import { EmptyRequest } from "@shared/proto/cline/common"
import { VdevHeroCard } from "@/custom/brand/VdevHeroCard"
import { UiServiceClient } from "@/services/grpc-client"
import "./HomeHeader.css"

interface HomeHeaderProps {
	shouldShowQuickWins?: boolean
	planBadge?: string
}

const HomeHeader = ({ shouldShowQuickWins = false, planBadge }: HomeHeaderProps) => {
	const handleTakeATour = async () => {
		try {
			await UiServiceClient.openWalkthrough(EmptyRequest.create())
		} catch (error) {
			console.error("Error opening walkthrough:", error)
		}
	}

	return (
		<div className="vd-hero vd-welcome-top flex flex-col items-center">
			<VdevHeroCard badge={planBadge} />
			{shouldShowQuickWins && (
				<div className="mt-3">
					<button
						className="flex items-center gap-2 px-4 py-2 rounded-full border border-border-panel bg-white/2 hover:bg-list-background-hover transition-colors duration-150 ease-in-out text-code-foreground text-sm font-medium cursor-pointer"
						onClick={handleTakeATour}
						type="button">
						Take a Tour
						<span className="codicon codicon-play scale-90" />
					</button>
				</div>
			)}
		</div>
	)
}

export default HomeHeader
