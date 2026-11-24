/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import {
	CloudManualModel,
	CloudPlan,
	CloudPlans,
	CloudState,
	CloudUsage,
	CloudUsageWindow,
	DeviceLoginChallenge,
} from "@shared/proto/cline/cloud"
import type { CloudStateView } from "@/custom/cloud/CloudAuthManager"
import type { CloudPlanView, CloudUsageWindowView, DeviceChallengeView } from "@/custom/cloud/cloudApi"

export const SIGNED_OUT_STATE: CloudStateView = {
	signedIn: false,
	plan: "free",
	routingMode: "auto",
}

export function toCloudState(view: CloudStateView): CloudState {
	return CloudState.create({
		signedIn: view.signedIn,
		plan: view.plan,
		routingMode: view.routingMode,
		...(view.email ? { email: view.email } : {}),
		...(view.name ? { name: view.name } : {}),
		...(view.error ? { error: view.error } : {}),
		...(view.usage
			? {
					usage: CloudUsage.create({
						plan: view.usage.plan,
						fiveHour: toWindow(view.usage.fiveHour),
						...(view.usage.weekly ? { weekly: toWindow(view.usage.weekly) } : {}),
						monthly: toWindow(view.usage.monthly),
						topupBalanceUsd: view.usage.topupBalanceUsd,
						topupPurchasedUsd: view.usage.topupPurchasedUsd,
						topupUsedUsd: view.usage.topupUsedUsd,
						trialEnabled: Boolean(view.trial?.enabled),
						trialClaimed: Boolean(view.trial?.claimed),
						trialGrantedCredits: view.trial?.grantedCredits ?? 0,
						trialRemainingCredits: view.trial?.remainingCredits ?? 0,
						trialDailyRemainingUsd: view.trial?.dailyRemainingUsd ?? 0,
						trialContextCapTokens: view.trial?.contextCapTokens ?? 0,
					}),
				}
			: {}),
		...(view.login ? { login: toDeviceChallenge(view.login) } : {}),
		manualModel: view.manualModel ?? "",
		manualModels: (view.manualModels ?? []).map((model) =>
			CloudManualModel.create({ id: model.id, label: model.label, quality: model.quality }),
		),
	})
}

export function toDeviceChallenge(challenge: DeviceChallengeView): DeviceLoginChallenge {
	return DeviceLoginChallenge.create({
		deviceCode: challenge.deviceCode,
		userCode: challenge.userCode,
		verificationUri: challenge.verificationUri,
		verificationUriComplete: challenge.verificationUriComplete,
		expiresIn: challenge.expiresIn,
		interval: challenge.interval,
	})
}

export function toCloudPlans(plans: CloudPlanView[]): CloudPlans {
	return CloudPlans.create({
		currency: plans[0]?.currency ?? "USD",
		plans: plans.map((plan) =>
			CloudPlan.create({
				id: plan.id,
				label: plan.label,
				priceUsd: plan.priceUsd,
				modes: plan.modes,
				manualOverride: plan.manualOverride,
				devices: plan.devices,
				concurrency: plan.concurrency,
				contextCapTokens: plan.contextCapTokens,
			}),
		),
	})
}

function toWindow(window: CloudUsageWindowView): CloudUsageWindow {
	return CloudUsageWindow.create({
		usedUsd: window.usedUsd,
		limitUsd: window.limitUsd,
		remainingUsd: window.remainingUsd,
		resetAt: window.resetAt,
		requests: window.requests,
		percent: window.percent,
	})
}
