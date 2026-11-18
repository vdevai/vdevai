#!/usr/bin/env node
/*
 * Copyright 2026 OmniAgent contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * VENDOR-SIDE license issuer (never ship the private key with the extension).
 *
 *   OMNIAGENT_LICENSE_PRIVATE_KEY_PATH=~/.omniagent-license-private.pem \
 *     node scripts/issue-license.mjs --email buyer@example.com [--days 365] [--kid omni-2026-01]
 *
 * Outputs an `OMNI-<payload>.<sig>` key that verifies fully offline against the
 * public key embedded in src/custom/licensing/publicKey.ts.
 */
import { createPrivateKey, sign } from "node:crypto"
import { readFileSync } from "node:fs"
import { homedir } from "node:os"
import { resolve } from "node:path"

function arg(flag, fallback) {
	const index = process.argv.indexOf(flag)
	return index > -1 ? process.argv[index + 1] : fallback
}

const email = arg("--email")
if (!email) {
	console.error("Usage: node scripts/issue-license.mjs --email <buyer@example.com> [--days 365] [--kid omni-2026-01]")
	process.exit(1)
}

const days = Number(arg("--days", "0"))
const kid = arg("--kid", "omni-2026-01")
const keyPath = resolve(
	(process.env.OMNIAGENT_LICENSE_PRIVATE_KEY_PATH ?? resolve(homedir(), ".omniagent-license-private.pem")).replace(
		"~",
		homedir(),
	),
)

const privateKey = createPrivateKey(readFileSync(keyPath, "utf8"))
const now = Math.floor(Date.now() / 1000)
const claims = { kid, sub: email, email, tier: "pro", iat: now }
if (days > 0) {
	claims.exp = now + days * 86_400
}

const payload = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url")
const signature = sign(null, Buffer.from(payload, "utf8"), privateKey).toString("base64url")

console.log(`OMNI-${payload}.${signature}`)
