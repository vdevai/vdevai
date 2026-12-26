import { EmptyRequest } from "@shared/proto/cline/common"
import * as vscode from "vscode"
import { detectEditorName } from "@/hosts/vscode/env/vscodeEditor"
import { ExtensionRegistryInfo } from "@/registry"
import { ClineClient } from "@/shared/cline"
import { GetHostVersionResponse } from "@/shared/proto/index.host"

export async function getHostVersion(_: EmptyRequest): Promise<GetHostVersionResponse> {
	return {
		// Resolve the real editor so VS Code forks (Cursor, Windsurf, VSCodium,
		// Trae, …) are not all reported as "Visual Studio Code". For genuine
		// VS Code this is identical to `vscode.env.appName`.
		platform: detectEditorName(),
		version: vscode.version,
		clineType: ClineClient.VSCode,
		clineVersion: ExtensionRegistryInfo.version,
		// vscode.env.remoteName is a non-empty string when connected to a remote workspace
		// (e.g. "ssh-remote", "dev-container", "codespaces") and undefined otherwise.
		// We coerce falsy values (undefined, null, "") to undefined so the proto optional
		// field is absent for local workspaces. An empty string is treated as local — the
		// safe direction (false negative rather than false positive).
		remoteName: vscode.env.remoteName || undefined,
	}
}
