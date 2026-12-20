/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Copy shown in the milestone promo popup. Each milestone has a distinct
 * headline/body so users don't see the same message twice. Milestones beyond
 * the seeded list (25, 30, ...) use the generic "every 5 tasks" variant.
 */
export interface MilestonePromoCopy {
	milestoneLabel: string
	title: string
	body: string
}

const COPIES: Record<number, MilestonePromoCopy> = {
	3: {
		milestoneLabel: "3 tasks",
		title: "You've completed 3 tasks 🎉",
		body: "Nice momentum! Claim 10 free VdevAI Cloud credits with one-click GitHub sign-in — a safety net for when your own API keys hit their limits.",
	},
	5: {
		milestoneLabel: "5 tasks",
		title: "5 tasks down — you're flying 🚀",
		body: "Claim 10 free VdevAI Cloud credits with one-click GitHub sign-in. Keeping a cloud backup means a rate-limited key never stops your work.",
	},
	10: {
		milestoneLabel: "10 tasks",
		title: "10 tasks completed — that's a habit ✅",
		body: "Grab 10 free VdevAI Cloud credits via one-click GitHub sign-in. It's a fallback when your keys run out — plus access to our frontier models.",
	},
	15: {
		milestoneLabel: "15 tasks",
		title: "15 tasks and counting 💪",
		body: "You've clearly made VdevAI part of your workflow. Claim 10 free Cloud credits with one-click GitHub sign-in and unlock frontier models as a backup.",
	},
	20: {
		milestoneLabel: "20 tasks",
		title: "20 tasks completed — power user territory 🔥",
		body: "Serious usage! Claim 10 free VdevAI Cloud credits with one-click GitHub sign-in — a reliable backup for when your keys hit limits.",
	},
}

/** Generic copy for every milestone beyond the seeded set (25, 30, 35, ...). */
function genericCopy(milestone: number): MilestonePromoCopy {
	return {
		milestoneLabel: `${milestone} tasks`,
		title: `${milestone} tasks completed 🎉`,
		body: "Keep the streak going. Claim 10 free VdevAI Cloud credits with one-click GitHub sign-in — a backup for when your API keys hit limits.",
	}
}

export function getMilestonePromoCopy(milestone: number): MilestonePromoCopy {
	return COPIES[milestone] ?? genericCopy(milestone)
}

/** Shown under the CTA to reassure users without a GitHub account. */
export const NO_GITHUB_NOTE =
	"No GitHub? That's fine — you can still sign in with email to use VdevAI Cloud and its frontier models."
