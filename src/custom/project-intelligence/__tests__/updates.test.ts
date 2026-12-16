import { expect } from "chai"
import { describe, it } from "mocha"
import {
	deriveLocalUpdates,
	extractPiInit,
	extractPiUpdate,
	isProjectIntelligenceInitTask,
	parseSummaryForPi,
	stripPiUpdateFromPartial,
} from "../updates"

describe("Project Intelligence completion parsing", () => {
	it("strips and parses a well-formed <pi_update> block", () => {
		const result = `Implemented the feature.

<pi_update>
milestones:
- Added PI storage module
- Wired completion handler
decisions:
- Merge updates locally, never with an extra LLM call
patterns:
- Parse tool messages instead of re-reading files
next:
- Add webview badge
</pi_update>`

		const { text, update } = extractPiUpdate(result)
		expect(text).to.equal("Implemented the feature.")
		expect(update?.milestones).to.have.length(2)
		expect(update?.decisions[0]).to.contain("extra LLM call")
		expect(update?.patterns).to.have.length(1)
		expect(update?.next).to.deep.equal(["Add webview badge"])
	})

	it("keeps the result unchanged when there is no block", () => {
		const { text, update } = extractPiUpdate("Just a normal result")
		expect(text).to.equal("Just a normal result")
		expect(update).to.equal(undefined)
	})

	it("tolerates an unterminated block during streaming", () => {
		const { text, update } = extractPiUpdate("Done.\n<pi_update>\nmilestones:\n- partial")
		expect(text).to.equal("Done.")
		expect(update?.milestones).to.deep.equal(["partial"])
		expect(stripPiUpdateFromPartial("Done.\n<pi_update>\nmilestones:\n- par")).to.equal("Done.")
	})

	it("ignores bullets without a known group heading", () => {
		const { update } = extractPiUpdate("<pi_update>\n- orphan bullet\n</pi_update>")
		expect(update?.milestones).to.deep.equal([])
	})

	it("parses <pi_init> into three budget-capped files", () => {
		const result = `Indexed the repo.

<pi_init>
<overview>
# Overview
- Stack: TypeScript
</overview>
<patterns>
# Patterns
- Use tabs
</patterns>
<progress>
# Progress
- No active work
</progress>
</pi_init>`

		const { text, files } = extractPiInit(result)
		expect(text).to.equal("Indexed the repo.")
		expect(files?.overview).to.contain("TypeScript")
		expect(files?.patterns).to.contain("Use tabs")
		expect(files?.progress).to.contain("No active work")
	})

	it("detects the init task marker and the /init-pi command text", () => {
		expect(isProjectIntelligenceInitTask("[project-intelligence-init] Index the repo")).to.equal(true)
		expect(isProjectIntelligenceInitTask("/init-pi")).to.equal(true)
		expect(isProjectIntelligenceInitTask("please run /init-pi now")).to.equal(true)
		expect(isProjectIntelligenceInitTask("Fix the bug")).to.equal(false)
		expect(isProjectIntelligenceInitTask(undefined)).to.equal(false)
	})
})

describe("Project Intelligence local fallbacks", () => {
	it("derives milestones and next steps from the task_progress checklist", () => {
		const update = deriveLocalUpdates({
			taskProgress: "- [x] Added store\n- [x] Added tests\n- [ ] Wire badge",
			title: "irrelevant",
		})
		expect(update.milestones).to.deep.equal(["Added store", "Added tests"])
		expect(update.next).to.deep.equal(["Wire badge"])
	})

	it("falls back to the task title when there is no checklist", () => {
		const update = deriveLocalUpdates({ title: "Refactor the task loop" })
		expect(update.milestones).to.deep.equal(["Refactor the task loop"])
	})

	it("parses compaction summaries by numbered section", () => {
		const summary = `1. Primary Request and Intent:
   something
4. Problem Solving:
   - Fixed cache invalidation
   - Added bounded reads
5. Pending Tasks:
   - - [ ] Ship badge
7. Optional Next Step:
   - - [ ] Write docs`
		const parsed = parseSummaryForPi(summary)
		expect(parsed.milestones).to.include("Fixed cache invalidation")
		expect(parsed.next).to.include("Ship badge")
		expect(parsed.next).to.include("Write docs")
	})

	it("parses the three-section compaction schema", () => {
		const summary = `## COMPLETED & VERIFIED TASKS (DO NOT REPEAT)
- Fixed the token accounting in the context manager
- Verified the command row labels

## CURRENT ACTIVE REQUEST (EXECUTE ONLY THIS)
- Wire the new buttons into the pool HUD

## KEY TECHNICAL STATE
- Active progress: editing MissionHud.tsx
- Constraints: keep the plain mode layout`

		const parsed = parseSummaryForPi(summary)
		expect(parsed.milestones).to.include("Fixed the token accounting in the context manager")
		expect(parsed.next).to.include("Wire the new buttons into the pool HUD")
	})

	it("returns empty sections for an empty summary", () => {
		const parsed = parseSummaryForPi(undefined)
		expect(parsed.milestones).to.deep.equal([])
		expect(parsed.next).to.deep.equal([])
	})
})
