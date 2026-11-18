/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { createPublicKey, verify as cryptoVerify } from "node:crypto"
import { LICENSE_KEY_PREFIX, LICENSE_PUBLIC_KEYS } from "./publicKey"

/**
 * Offline license key format (async-safe to copy/paste, no network needed):
 *
 *   OMNI-<base64url(payloadJson)>.<base64url(ed25519Signature)>
 *
 * `payloadJson` is `{ kid, sub, tier, iat, exp?, email? }` and the signature
 * covers the base64url payload text exactly as it appears in the key.
 */
export interface LicenseClaims {
	/** Key id, must match an entry in LICENSE_PUBLIC_KEYS. */
	kid: string
	/** Customer identifier (email or order id). */
	sub?: string
	email?: string
	tier: "pro"
	/** Issued-at, unix seconds. */
	iat?: number
	/** Expiry, unix seconds. Absent means perpetual. */
	exp?: number
}

export type VerifyResult = { valid: true; claims: LicenseClaims } | { valid: false; reason: string }

function base64UrlDecode(input: string): Buffer {
	const normalized = input.replace(/-/g, "+").replace(/_/g, "/")
	const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4)
	return Buffer.from(padded, "base64")
}

/** Parses the key without verifying it (used to show expiry in the UI). */
export function parseLicenseKey(raw: string): LicenseClaims | undefined {
	const trimmed = raw.trim()
	const [prefix, rest] = trimmed.split("-", 2)
	if (prefix !== LICENSE_KEY_PREFIX || !rest) {
		return undefined
	}
	const payloadText = rest.split(".", 1)[0]
	try {
		return JSON.parse(base64UrlDecode(payloadText).toString("utf8")) as LicenseClaims
	} catch {
		return undefined
	}
}

export function verifyLicenseKey(raw: string, now: number = Date.now()): VerifyResult {
	const trimmed = raw.trim()
	if (!trimmed) {
		return { valid: false, reason: "License key is empty" }
	}
	const dash = trimmed.indexOf("-")
	if (dash <= 0 || trimmed.slice(0, dash) !== LICENSE_KEY_PREFIX) {
		return { valid: false, reason: `License key must start with "${LICENSE_KEY_PREFIX}-"` }
	}
	const rest = trimmed.slice(dash + 1)
	const dot = rest.indexOf(".")
	if (dot <= 0 || dot === rest.length - 1) {
		return { valid: false, reason: "License key is malformed (missing payload or signature)" }
	}
	const payloadText = rest.slice(0, dot)
	const signatureText = rest.slice(dot + 1)

	let claims: LicenseClaims
	try {
		claims = JSON.parse(base64UrlDecode(payloadText).toString("utf8")) as LicenseClaims
	} catch {
		return { valid: false, reason: "License payload is not valid base64url JSON" }
	}

	if (claims.tier !== "pro") {
		return { valid: false, reason: "License is not a Pro license" }
	}
	const key = LICENSE_PUBLIC_KEYS.find((k) => k.id === claims.kid)
	if (!key) {
		return { valid: false, reason: `Unknown signing key "${claims.kid}"` }
	}

	let signatureValid = false
	try {
		signatureValid = cryptoVerify(
			null,
			Buffer.from(payloadText, "utf8"),
			createPublicKey(key.pem),
			base64UrlDecode(signatureText),
		)
	} catch {
		signatureValid = false
	}
	if (!signatureValid) {
		return { valid: false, reason: "License signature is invalid" }
	}

	if (typeof claims.exp === "number" && claims.exp * 1000 < now) {
		return { valid: false, reason: "License has expired" }
	}
	return { valid: true, claims }
}
