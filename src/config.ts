import { Environment, type EnvironmentConfig } from "./shared/config-types"
import { Logger } from "./shared/services/Logger"

export { Environment, type EnvironmentConfig }

/**
 * Local-only endpoint configuration.
 *
 * VdevAI never loads upstream `endpoints.json` files. A side-by-side Cline
 * install can leave `~/.cline/endpoints.json` behind, and reading it would
 * silently re-point the extension at a hosted service. All cloud features are
 * therefore disabled by returning empty base URLs and `selfHosted`.
 */
class ClineEndpoint {
	private static _instance: ClineEndpoint | null = null
	private static _initialized = false

	private constructor() {}

	/** Initializes the singleton. Idempotent. */
	public static async initialize(_extensionFsPath: string): Promise<void> {
		if (ClineEndpoint._initialized) {
			return
		}
		ClineEndpoint._instance = new ClineEndpoint()
		ClineEndpoint._initialized = true
		Logger.log("VdevAI running in local-only mode (hosted endpoints disabled)")
	}

	public static isInitialized(): boolean {
		return ClineEndpoint._initialized
	}

	/** VdevAI is always local-only; the name is kept for call-site compatibility. */
	public static isSelfHosted(): boolean {
		return true
	}

	/** No bundled enterprise endpoints exist in VdevAI. */
	public static isBundledConfig(): boolean {
		return false
	}

	public static get instance(): ClineEndpoint {
		if (!ClineEndpoint._initialized || !ClineEndpoint._instance) {
			throw new Error("ClineEndpoint not initialized. Call ClineEndpoint.initialize() first.")
		}
		return ClineEndpoint._instance
	}

	public static get config(): EnvironmentConfig {
		return ClineEndpoint.instance.config()
	}

	public config(): EnvironmentConfig {
		return this.getEnvironment()
	}

	/** Environments cannot be switched; legacy callers are intentionally ignored. */
	public setEnvironment(_env: string): void {}

	public getEnvironment(): EnvironmentConfig {
		return {
			environment: Environment.selfHosted,
			appBaseUrl: "",
			apiBaseUrl: "",
			mcpBaseUrl: "",
		}
	}
}

/**
 * Singleton accessor kept for compatibility with existing call sites.
 * `ClineEnv.setEnvironment()` is a no-op in VdevAI.
 */
export const ClineEnv = {
	config: () => ClineEndpoint.config,
	setEnvironment: (env: string) => ClineEndpoint.instance.setEnvironment(env),
	getEnvironment: () => ClineEndpoint.instance.getEnvironment(),
}

export { ClineEndpoint }
