/**
 * List of email domains that are considered trusted testers for VdevAI.
 */
const CLINE_TRUSTED_TESTER_DOMAINS = ["fibilabs.tech"]

/**
 * Checks if the given email belongs to a VdevAI bot user.
 * E.g. Emails ending with @vdevai.local
 */
export function isClineBotUser(email: string): boolean {
	return email.endsWith("@vdevai.local")
}

export function isClineInternalTester(email: string): boolean {
	return isClineBotUser(email) || CLINE_TRUSTED_TESTER_DOMAINS.some((d) => email.endsWith(`@${d}`))
}
