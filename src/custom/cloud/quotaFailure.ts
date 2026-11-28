/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { CLOUD_QUOTA_MESSAGE, formatCloudQuotaMessage } from "@shared/cloud/quotaMessage"

export type CloudQuotaCode = "QUOTA_EXCEEDED" | "TRIAL_DAILY_CAP"

/**
 * Failure shape for a spent Cloud ledger or an exhausted shared trial pool.
 *
 * `nonRetryable` is load-bearing: retrying cannot refill a one-time grant, so
 * the Task must skip its 2s/4s/8s retry ladder and show the upgrade card
 * immediately. Before this existed the error was rethrown as a plain `Error`,
 * so the UI retried three times, the `api_req_started` row never got a
 * terminal marker, and the HUD sat on "Waiting for the AI model" for minutes.
 */
export interface CloudQuotaFailure extends Error {
	status: 402 | 429
	code: CloudQuotaCode
	nonRetryable: true
	/** Lets the UI pick the upgrade card over a generic retry card. */
	cloudQuotaExhausted: true
}

export function createCloudQuotaFailure(input: { code: CloudQuotaCode; message: string }): CloudQuotaFailure {
	const failure = new Error(input.message) as CloudQuotaFailure
	failure.name = "CloudQuotaExhausted"
	failure.status = input.code === "TRIAL_DAILY_CAP" ? 429 : 402
	failure.code = input.code
	failure.nonRetryable = true
	failure.cloudQuotaExhausted = true
	return failure
}

/** Narrowing helper for callers that only have an `unknown`. */
export function isCloudQuotaFailure(error: unknown): error is CloudQuotaFailure {
	return Boolean((error as CloudQuotaFailure | undefined)?.cloudQuotaExhausted)
}

/**
 * Human-readable reason for a Cloud 402/429.
 *
 * Only a genuine free-trial failure gets the trial upsell. Pro window errors are
 * already user-facing ("5-hour sprint usage limit reached"); prefixing them with
 * "Your 10 free VdevAI Credits are used up" made a successful upgrade look
 * broken. A verbatim server echo of the trial sentence is still de-duplicated.
 */
export function quotaReason(error: unknown): string {
	const candidate = error as { error?: { message?: string }; message?: string }
	const detail = candidate?.error?.message ?? candidate?.message
	const text = (detail ?? "").trim()
	if (/VdevAI Credits|free trial/i.test(text)) {
		return formatCloudQuotaMessage(text)
	}
	return text || CLOUD_QUOTA_MESSAGE
}
