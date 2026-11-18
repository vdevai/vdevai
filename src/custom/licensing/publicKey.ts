/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

/**
 * Embedded Ed25519 public key used to verify Pro license keys entirely offline.
 *
 * The matching private key is held by VdevAI (never shipped). Rotate by
 * adding a new entry here and bumping `CURRENT_KEY_ID`; old keys keep verifying
 * as long as their entry stays in the list.
 */
export interface LicensePublicKey {
	id: string
	/** SPKI PEM. */
	pem: string
}

export const LICENSE_PUBLIC_KEYS: readonly LicensePublicKey[] = [
	{
		id: "omni-2026-01",
		pem: `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA3rhCn+wJFWC8TJfzJCV7apH04JbzF6g2q6Eskphd5U8=
-----END PUBLIC KEY-----`,
	},
]

/** Key id used when issuing new licenses. */
export const CURRENT_KEY_ID = "omni-2026-01"

export const LICENSE_KEY_PREFIX = "OMNI"
