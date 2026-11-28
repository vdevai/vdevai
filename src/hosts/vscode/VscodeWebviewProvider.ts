import { sendShowWebviewEvent } from "@core/controller/ui/subscribeToShowWebview"
import { WebviewProvider } from "@core/webview"
import * as vscode from "vscode"
import { handleGrpcRequest, handleGrpcRequestCancel } from "@/core/controller/grpc-handler"
import { HostProvider } from "@/hosts/host-provider"
import { ExtensionRegistryInfo } from "@/registry"
import type { ExtensionMessage } from "@/shared/ExtensionMessage"
import { Logger } from "@/shared/services/Logger"
import { WebviewMessage } from "@/shared/WebviewMessage"

/*
https://github.com/microsoft/vscode-webview-ui-toolkit-samples/blob/main/default/weather-webview/src/providers/WeatherViewProvider.ts
https://github.com/KumarVariable/vscode-extension-sidebar-html/blob/master/src/customSidebarViewProvider.ts
*/

export class VscodeWebviewProvider extends WebviewProvider implements vscode.WebviewViewProvider {
	// Used in package.json as the view's id. This value cannot be changed due to how vscode caches
	// views based on their id, and updating the id would break existing instances of the extension.
	public static readonly SIDEBAR_ID = ExtensionRegistryInfo.views.Sidebar

	private webview?: vscode.WebviewView
	private disposables: vscode.Disposable[] = []
	/**
	 * Optional settings popout (a `WebviewPanel` in the editor area).
	 *
	 * The sidebar `WebviewView` is clipped to its own column, so a settings screen
	 * can never grow beyond the panel it lives in. A WebviewPanel is a normal
	 * editor tab, so it gets the full editor width. It shares this provider's
	 * Controller/gRPC bridge — only state + gRPC responses are broadcast to it,
	 * so chat streaming keeps going to the sidebar alone.
	 */
	private settingsPanel?: vscode.WebviewPanel
	/**
	 * Optional full-window chat panel (an editor-area `WebviewPanel`).
	 *
	 * Used by the title-bar Maximize / Restore commands: VS Code has no command to
	 * maximize the primary side bar, so the chat is re-rendered in a normal editor
	 * tab instead. It shares this provider's Controller/gRPC bridge and receives
	 * every broadcast, so the task keeps streaming into both renderers.
	 */
	private chatPanel?: vscode.WebviewPanel
	/** Set while generating HTML for a specific webview (panel), so csp/asset URLs resolve for it. */
	private htmlTarget?: vscode.Webview

	override getWebviewUrl(path: string) {
		const target = this.htmlTarget ?? this.webview?.webview
		if (!target) {
			throw new Error("Webview not initialized")
		}
		const uri = target.asWebviewUri(vscode.Uri.file(path))
		return uri.toString()
	}

	override getCspSource() {
		const target = this.htmlTarget ?? this.webview?.webview
		if (!target) {
			throw new Error("Webview not initialized")
		}
		return target.cspSource
	}

	override isVisible() {
		return this.webview?.visible || false
	}

	public getWebview(): vscode.WebviewView | undefined {
		return this.webview
	}

	/**
	 * Initializes and sets up the webview when it's first created.
	 *
	 * @param webviewView - The sidebar webview view instance to be resolved
	 * @returns A promise that resolves when the webview has been fully initialized
	 */
	public async resolveWebviewView(webviewView: vscode.WebviewView): Promise<void> {
		this.webview = webviewView

		webviewView.webview.options = {
			// Allow scripts in the webview
			enableScripts: true,
			localResourceRoots: [vscode.Uri.file(HostProvider.get().extensionFsPath)],
		}

		webviewView.webview.html =
			this.context.extensionMode === vscode.ExtensionMode.Development
				? await this.getHMRHtmlContent()
				: this.getHtmlContent(undefined, undefined, this.sidebarGlobals())

		// Sets up an event listener to listen for messages passed from the webview view context
		// and executes code based on the message that is received
		this.setWebviewMessageListener(webviewView.webview)

		// Logs show up in bottom panel > Debug Console
		//Logger.log("registering listener")

		// Listen for when the sidebar becomes visible
		// https://github.com/microsoft/vscode-discussions/discussions/840

		// onDidChangeVisibility is only available on the sidebar webview
		// Otherwise WebviewView and WebviewPanel have all the same properties except for this visibility listener
		// WebviewPanel is not currently used in the extension
		webviewView.onDidChangeVisibility(
			async () => {
				if (this.webview?.visible) {
					// View becoming visible should not steal editor focus.
					await sendShowWebviewEvent(true)
				}
			},
			null,
			this.disposables,
		)

		// Listen for when the view is disposed
		// This happens when the user closes the view or when the view is closed programmatically
		webviewView.onDidDispose(
			async () => {
				await this.dispose()
			},
			null,
			this.disposables,
		)

		// Listen for configuration changes
		vscode.workspace.onDidChangeConfiguration(
			async (e) => {
				if (e && e.affectsConfiguration("cline.mcpMarketplace.enabled")) {
					// Update state when marketplace tab setting changes
					await this.controller.postStateToWebview()
				}
			},
			null,
			this.disposables,
		)

		// if the extension is starting a new session, clear previous task state
		this.controller.clearTask()

		Logger.log("[VscodeWebviewProvider] Webview view resolved")

		// Title setting logic removed to allow VSCode to use the container title primarily.
	}

	/**
	 * Sets up an event listener to listen for messages passed from the webview context and
	 * executes code based on the message that is received.
	 *
	 * IMPORTANT: When passing methods as callbacks in JavaScript/TypeScript, the method's
	 * 'this' context can be lost. This happens because the method is passed as a
	 * standalone function reference, detached from its original object.
	 *
	 * The Problem:
	 * Doing: webview.onDidReceiveMessage(this.controller.handleWebviewMessage)
	 * Would cause 'this' inside handleWebviewMessage to be undefined or wrong,
	 * leading to "TypeError: this.setUserInfo is not a function"
	 *
	 * The Solution:
	 * We wrap the method call in an arrow function, which:
	 * 1. Preserves the lexical scope's 'this' binding
	 * 2. Ensures handleWebviewMessage is called as a method on the controller instance
	 * 3. Maintains access to all controller methods and properties
	 *
	 * Alternative solutions could use .bind() or making handleWebviewMessage an arrow
	 * function property, but this approach is clean and explicit.
	 *
	 * @param webview The webview instance to attach the message listener to
	 */
	private setWebviewMessageListener(webview: vscode.Webview) {
		webview.onDidReceiveMessage(
			(message) => {
				this.handleWebviewMessage(message)
			},
			null,
			this.disposables,
		)
	}

	/**
	 * Sets up an event listener to listen for messages passed from the webview context and
	 * executes code based on the message that is received.
	 *
	 * @param webview A reference to the extension webview
	 */
	async handleWebviewMessage(message: WebviewMessage) {
		const postMessageToWebview = (response: ExtensionMessage) => this.postMessageToWebview(response)

		switch (message.type) {
			case "grpc_request": {
				if (message.grpc_request) {
					await handleGrpcRequest(this.controller, postMessageToWebview, message.grpc_request)
				}
				break
			}
			case "grpc_request_cancel": {
				if (message.grpc_request_cancel) {
					await handleGrpcRequestCancel(postMessageToWebview, message.grpc_request_cancel)
				}
				break
			}
			case "openSettingsPanel": {
				await this.openSettingsPanel(message.targetSection)
				break
			}
			case "closeSettingsPanel": {
				this.closeSettingsPanel()
				break
			}
			case "toggleChatPanel": {
				await this.toggleChatPanel()
				break
			}
			default: {
				Logger.error("Received unhandled WebviewMessage type:", JSON.stringify(message))
			}
		}
	}

	/**
	 * Opens (or focuses) the settings popout in the editor area.
	 *
	 * Reuses this provider so every settings RPC keeps working unchanged; the
	 * panel is purely a second renderer of the same state.
	 */
	public async openSettingsPanel(targetSection?: string): Promise<void> {
		if (this.settingsPanel) {
			this.settingsPanel.reveal(vscode.ViewColumn.Active)
			if (targetSection) {
				void this.settingsPanel.webview.postMessage({
					type: "grpc_response",
					grpc_response: {
						message: { key: "scrollToSettings", value: targetSection },
						request_id: "settings-target",
					},
				} satisfies ExtensionMessage)
			}
			return
		}

		const panel = vscode.window.createWebviewPanel(
			"vdevai.settings",
			"VdevAI Settings",
			vscode.ViewColumn.Active ?? vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
				localResourceRoots: [vscode.Uri.file(HostProvider.get().extensionFsPath)],
			},
		)

		this.settingsPanel = panel
		this.htmlTarget = panel.webview
		try {
			panel.webview.html = this.getHtmlContent("settings", targetSection)
		} finally {
			this.htmlTarget = undefined
		}

		this.setWebviewMessageListener(panel.webview)
		panel.onDidDispose(
			() => {
				this.settingsPanel = undefined
			},
			null,
			this.disposables,
		)
	}

	private closeSettingsPanel(): void {
		this.settingsPanel?.dispose()
		this.settingsPanel = undefined
	}

	/**
	 * Maximize / restore the chat in the editor area.
	 *
	 * The sidebar `WebviewView` is clipped to its own narrow column, and VS Code
	 * exposes no "maximize primary side bar" command (microsoft/vscode#340915),
	 * so a maximized chat is a `WebviewPanel` — a normal editor tab with the full
	 * window width. Calling this again (the Restore icon) disposes it and the chat
	 * is back in the sidebar, unchanged.
	 *
	 * While the panel is open the sidebar renders a "chat is in the editor" card
	 * instead of a second copy of the chat, so there is one input box and one
	 * scroll position, not two competing ones.
	 */
	public async toggleChatPanel(): Promise<void> {
		if (this.chatPanel) {
			this.closeChatPanel()
			return
		}

		const panel = vscode.window.createWebviewPanel(
			"vdevai.chat",
			"VdevAI",
			vscode.ViewColumn.Active ?? vscode.ViewColumn.One,
			{
				enableScripts: true,
				retainContextWhenHidden: true,
				localResourceRoots: [vscode.Uri.file(HostProvider.get().extensionFsPath)],
			},
		)

		this.chatPanel = panel
		this.htmlTarget = panel.webview
		try {
			panel.webview.html = this.getHtmlContent("chat")
		} finally {
			this.htmlTarget = undefined
		}

		this.setWebviewMessageListener(panel.webview)
		// Not registered in `disposables`: the panel can be opened and closed many
		// times, and each listener would otherwise pile up until deactivate.
		panel.onDidDispose(
			() => {
				this.chatPanel = undefined
				void this.setChatPanelContext(false)
			},
			null,
			undefined,
		)

		await this.setChatPanelContext(true)
		// Hydrate the new renderer; later updates arrive through postMessageToWebview.
		await this.controller.postStateToWebview()
	}

	private closeChatPanel(): void {
		this.chatPanel?.dispose()
		this.chatPanel = undefined
		void this.setChatPanelContext(false)
	}

	private async setChatPanelContext(open: boolean): Promise<void> {
		await vscode.commands.executeCommand("setContext", "vdevai.chatPanelOpen", open)
		// Only the sidebar needs this flag: it swaps the chat for a
		// "chat is open in the editor" card while the panel is maximized.
		await this.webview?.webview.postMessage({ type: "chatPanelOpen", open })
	}

	/**
	 * Globals injected into the sidebar HTML so a re-created webview (hidden view,
	 * window reload) starts in the same maximize state instead of showing a
	 * duplicate chat next to the editor panel.
	 */
	private sidebarGlobals(): Record<string, unknown> | undefined {
		return this.chatPanel ? { __VD_CHAT_PANEL_OPEN__: true } : undefined
	}

	/**
	 * Sends a message from the extension to the webview.
	 *
	 * @param message - The message to send to the webview
	 * @returns A thenable that resolves to a boolean indicating success, or undefined if the webview is not available
	 */
	private async postMessageToWebview(message: ExtensionMessage): Promise<boolean | undefined> {
		const result = await this.webview?.webview.postMessage(message)

		// The settings popout only needs hydrated state and RPC responses.
		// Streaming chat messages stay in the sidebar so the panel is not woken per token.
		if (this.settingsPanel) {
			void this.settingsPanel.webview.postMessage(message)
		}

		// The maximized chat is the same renderer as the sidebar, so it needs every message.
		if (this.chatPanel) {
			void this.chatPanel.webview.postMessage(message)
		}

		return result
	}

	override async dispose() {
		// WebviewView doesn't have a dispose method, it's managed by VSCode
		// We just need to clean up our disposables
		while (this.disposables.length) {
			const x = this.disposables.pop()
			if (x) {
				x.dispose()
			}
		}
		super.dispose()
	}
}
