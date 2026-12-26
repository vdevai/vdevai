import { expect } from "chai"
import { HostRegistryInfo } from "@/registry"
import * as distinctId from "@/services/logging/distinctId"
import { getInstallDistinctId } from "../InstallReportService"

/**
 * `getInstallDistinctId` must give each editor on one machine its own stable
 * row key, so VS Code and VSCodium (which share the machine id and the
 * `~/.vdevai/data/globalState.json` state file) do not collapse onto a single
 * `install_events` row via the server's distinct_id upsert.
 */
describe("getInstallDistinctId", () => {
	const originalGet = distinctId.getAnonymousInstallId
	const originalPlatformGet = HostRegistryInfo.get

	afterEach(() => {
		;(distinctId as any).getAnonymousInstallId = originalGet
		HostRegistryInfo.get = originalPlatformGet
	})

	it("returns a stable 64-char hash per (machine, editor) pair", () => {
		;(distinctId as any).getAnonymousInstallId = () => "machine-abc"
		HostRegistryInfo.get = () => ({ platform: "Visual Studio Code" }) as any

		const first = getInstallDistinctId()
		const second = getInstallDistinctId()
		expect(first).to.equal(second)
		expect(first).to.match(/^[0-9a-f]{64}$/)
	})

	it("differs between editors on the same machine", () => {
		;(distinctId as any).getAnonymousInstallId = () => "machine-abc"

		HostRegistryInfo.get = () => ({ platform: "Visual Studio Code" }) as any
		const vscode = getInstallDistinctId()

		HostRegistryInfo.get = () => ({ platform: "VSCodium" }) as any
		const vscodium = getInstallDistinctId()

		expect(vscode).to.not.equal(vscodium)
	})
})
