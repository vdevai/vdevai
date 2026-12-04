/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

function pad(value: number): string {
	return String(value).padStart(2, "0")
}

/** `+05:30`, `-04:00`, `+00:00` — never `5.5:00`. */
export function formatUtcOffset(utcOffsetMinutes: number): string {
	const sign = utcOffsetMinutes >= 0 ? "+" : "-"
	const absolute = Math.abs(utcOffsetMinutes)
	return `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
}

/**
 * Renders the environment's current time for the prompt.
 *
 * The date is written as ISO-8601 on purpose. A locale-formatted date such as
 * `4/12/2026` is read as April 12 by most models (and by US readers) even when
 * the machine meant 4 December — which produced confidently wrong answers about
 * "today" and would corrupt any date the agent writes into a changelog.
 */
export function formatCurrentTime(now: Date, timeZone: string, utcOffsetMinutes: number): string {
	const isoDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
	const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(now)
	const time = new Intl.DateTimeFormat("en-GB", {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	}).format(now)
	return `${isoDate} (${weekday}) ${time} (${timeZone}, UTC${formatUtcOffset(utcOffsetMinutes)})`
}
