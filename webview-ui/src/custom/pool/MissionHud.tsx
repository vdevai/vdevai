/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 */

import { isCloudCreditsExhausted } from "@shared/cloud/quotaMessage"
import { ChevronDownIcon } from "lucide-react"
import type { ReactNode } from "react"
import { useEffect, useMemo, useState } from "react"
import ContextWindow from "@/components/chat/task-header/ContextWindow"
import { useExtensionState } from "@/context/ExtensionStateContext"
import { CloudHudBar } from "@/custom/cloud/CloudHudBar"
import { VdevLogo } from "../brand/VdevLogo"
import { PoolActivityStrip } from "./PoolActivityStrip"

type Msg = { ts?: number; say?: string; ask?: string; text?: string; partial?: boolean; commandCompleted?: boolean }
type Tone = "idle" | "work" | "done" | "warn"

/**
 * Terminal chatter: a running command streams `command` / `command_output`
 * asks, and a background one keeps doing so after the turn ends. Those must not
 * drive the task state — otherwise a finished task flips back to "Waiting for
 * your input" while its last command is still printing.
 */
const isTerminalOutput = (message?: Msg): boolean => {
	if (!message) return false
	if (message.ask === "command_output" || message.say === "command_output") return true
	return message.say === "command" && !message.commandCompleted
}

/** Tool name from a `say: "tool"` row (`{"tool":"summarizeTask", …}`). */
const toolNameOf = (message?: Msg): string | undefined => {
	if (message?.say !== "tool" || !message.text) return undefined
	try {
		const parsed = JSON.parse(message.text) as { tool?: unknown }
		return typeof parsed?.tool === "string" ? parsed.tool : undefined
	} catch {
		return undefined
	}
}

interface MissionHudProps {
	poolActive?: boolean
	tokensIn?: number
	tokensOut?: number
	cacheWrites?: number
	cacheReads?: number
	contextWindow?: number
	lastApiReqTotalTokens?: number
	onSendMessage?: (command: string, files: string[], images: string[]) => void
	taskText?: string
	toolbar?: ReactNode
}

const FILE_RE = /([A-Za-z0-9_.@/-]+\.(?:py|ts|tsx|js|jsx|json|md|css|html|sh|yml|yaml|txt))/i

/**
 * Live status line: one sentence describing what VdevAI is doing right now,
 * plus the brand chip, a working timer and the pool telemetry. Replaces the
 * previous Scan/Edit/Run/Done chip row.
 */
export const MissionHud = ({
	poolActive = true,
	tokensIn,
	tokensOut,
	cacheWrites,
	cacheReads,
	contextWindow,
	lastApiReqTotalTokens,
	onSendMessage,
	taskText,
	toolbar,
}: MissionHudProps) => {
	const { clineMessages, useAutoCondense } = useExtensionState() as {
		clineMessages?: Msg[]
		useAutoCondense?: boolean
	}
	const messages = clineMessages ?? []
	const [now, setNow] = useState(() => Date.now())
	const [collapsed, setCollapsed] = useState<boolean>(() => {
		try {
			return localStorage.getItem("vdevai.hudCollapsed") === "true"
		} catch {
			return false
		}
	})

	const apiReq = useMemo(() => [...messages].reverse().find((m) => m.say === "api_req_started"), [messages])

	const isWorking = useMemo(() => {
		if (!apiReq?.text) return false
		try {
			const info = JSON.parse(apiReq.text) as {
				cost?: number
				cancelReason?: string
				streamingFailedMessage?: string
			}
			// A failed request is finished. `cost` is never written on the error
			// path, so without this the HUD kept counting "Waiting for the AI
			// model · 200s" long after the turn had surfaced an error.
			if (info.streamingFailedMessage || info.cancelReason) return false
			return typeof info.cost !== "number"
		} catch {
			return false
		}
	}, [apiReq])

	useEffect(() => {
		if (!isWorking) return
		const timer = setInterval(() => setNow(Date.now()), 1000)
		return () => clearInterval(timer)
	}, [isWorking])

	const elapsed = isWorking && apiReq?.ts ? Math.max(0, Math.round((now - apiReq.ts) / 1000)) : 0

	const toggleCollapsed = () => {
		setCollapsed((value) => {
			try {
				localStorage.setItem("vdevai.hudCollapsed", String(!value))
			} catch {
				/* ignore */
			}
			return !value
		})
	}

	const providerLabel = useMemo(() => {
		for (let i = messages.length - 1; i >= 0; i--) {
			const m = messages[i]
			if (m.say !== "provider_trace" || !m.text) continue
			try {
				const trace = JSON.parse(m.text) as { events?: Array<{ kind?: string; provider?: string }> }
				const success = trace.events?.find((e) => e.kind === "success")
				const provider = success?.provider ?? trace.events?.[trace.events.length - 1]?.provider
				if (provider) return provider
			} catch {
				/* ignore malformed trace */
			}
		}
		return "the AI model"
	}, [messages])

	const completed = useMemo(() => {
		// A task can finish, then the user can keep chatting, and terminal output
		// can keep arriving from a background command. Only the latest *meaningful*
		// message decides whether we are still in the completed state.
		const last = [...messages].reverse().find((m) => !isTerminalOutput(m))
		return last?.say === "completion_result" || last?.ask === "completion_result"
	}, [messages])

	// A trailing `ask` means the turn is blocked on the user (approval, follow-up,
	// tool confirmation). Terminal output is *not* a user decision — the
	// "Proceed While Running" button is optional, so a running command must not
	// read as "Waiting for your input".
	const awaitingUser = useMemo(() => {
		const last = messages[messages.length - 1]
		if (!last?.ask || isTerminalOutput(last)) return false
		return last.ask !== "completion_result"
	}, [messages])

	// "You can proceed" is only true while the optional "Proceed While Running"
	// affordance exists (a pending `command_output` ask). A bare `say: command`
	// row with no exit status is the agent still waiting, so the copy must not
	// promise something the UI does not offer.
	const canProceed = useMemo(() => {
		const last = messages[messages.length - 1]
		return last?.ask === "command_output"
	}, [messages])

	const wasCancelled = useMemo(
		() => messages.some((m) => m.say === "task_cancelled" || /cancel+ed|aborted/i.test(m.text ?? "")),
		[messages],
	)

	const { status, tone } = useMemo<{ status: string; tone: Tone }>(() => {
		const last = messages[messages.length - 1]
		if (!last) return { status: "Ready when you are", tone: "idle" }
		if (completed) return { status: "All done — task complete", tone: "done" }
		// A command that is still printing is work, not a prompt: the optional
		// "Proceed While Running" button must not turn into "Waiting for your input".
		if (isTerminalOutput(last)) return { status: "Running a command", tone: "work" }
		if (awaitingUser) return { status: "Waiting for your input", tone: "warn" }
		if (wasCancelled) return { status: "Task stopped", tone: "idle" }
		// Ignore trailing terminal chatter so the last real step drives the label.
		const signal = [...messages].reverse().find((m) => !isTerminalOutput(m)) ?? last
		// Tool rows are authoritative: the summarizer's payload is a summary of the
		// conversation and mentions read_file/write_to_file, and
		// `api_req_started` embeds the whole formatted request (including previous
		// tool results such as "[attempt_completion] Result: Done"). Sniffing that
		// text produced wrong labels ("Reading …" while condensing, "Wrapping up"
		// on a brand-new follow-up turn).
		const tool = toolNameOf(signal)
		if (tool === "summarizeTask") return { status: "Condensing the conversation", tone: "work" }
		if (tool === "attempt_completion") return { status: "Wrapping up", tone: "work" }
		if (signal.say === "api_req_started") {
			return isWorking
				? { status: `Waiting for ${providerLabel}`, tone: "work" }
				: { status: "Ready when you are", tone: "idle" }
		}
		const text = signal.text ?? ""
		const lower = text.toLowerCase()
		const file = FILE_RE.exec(text)?.[1]
		if (lower.includes("write_to_file") || lower.includes("replace_in_file"))
			return { status: `Updating ${file ?? "a file"}`, tone: "work" }
		if (lower.includes("read_file")) return { status: `Reading ${file ?? "a file"}`, tone: "work" }
		if (lower.includes("execute_command")) return { status: "Running a command", tone: "work" }
		if (lower.includes("search_files") || lower.includes("list_files"))
			return { status: "Scanning the project", tone: "work" }
		if (signal.say === "reasoning" && signal.partial) return { status: "Thinking it through", tone: "work" }
		if (signal.say === "error_retry") {
			let failed = false
			let nonRetryable = false
			let detail = ""
			try {
				const info = JSON.parse(signal.text ?? "{}") as {
					failed?: boolean
					nonRetryable?: boolean
					errorMessage?: string
				}
				failed = info?.failed === true
				nonRetryable = info?.nonRetryable === true
				detail = String(info?.errorMessage ?? "")
			} catch {
				detail = signal.text ?? ""
			}
			// Cloud credits (including the one-time trial) are spent: the honest
			// status is "upgrade", not "retrying" — retrying cannot refill it.
			if (isCloudCreditsExhausted(detail)) {
				return { status: failed ? "Free credits used up" : "Free credits used up — retrying", tone: "warn" }
			}
			const rateLimited = /rate.?limit|429|too many requests|daily|quota/i.test(detail || (signal.text ?? ""))
			return {
				status: rateLimited
					? failed
						? "Rate limit reached"
						: "Rate limit reached — retrying"
					: failed
						? nonRetryable
							? "Request failed — pick an option"
							: "AI model unavailable"
						: "AI model hiccup — retrying",
				tone: "warn",
			}
		}
		if (isWorking) return { status: `Waiting for ${providerLabel}`, tone: "work" }
		return { status: "Ready when you are", tone: "idle" }
	}, [messages, completed, awaitingUser, wasCancelled, isWorking, providerLabel])

	// Compact activity rail: the last few tool actions, so the header shows *what*
	// happened without the chat transcript being the only source of truth.
	const recentSteps = useMemo(() => {
		type Step = { key: string; kind: "read" | "edit" | "run" | "scan" | "think"; label: string; target?: string }
		const out: Step[] = []
		const push = (step: Step) => {
			if (out.some((s) => s.label === step.label && s.target === step.target)) return
			out.push(step)
		}
		for (let i = messages.length - 1; i >= 0 && out.length < 3; i--) {
			const raw = messages[i].text ?? ""
			if (!raw) continue
			const file = FILE_RE.exec(raw)?.[1]
			const at = `step_${i}`
			if (/write_to_file|replace_in_file/.test(raw)) push({ key: at, kind: "edit", label: "edited", target: file })
			else if (/read_file/.test(raw)) push({ key: at, kind: "read", label: "read", target: file })
			else if (/execute_command/.test(raw)) push({ key: at, kind: "run", label: "ran", target: "command" })
			else if (/search_files|list_files/.test(raw)) push({ key: at, kind: "scan", label: "scanned", target: file })
			else if (messages[i].say === "reasoning") push({ key: at, kind: "think", label: "thinking" })
		}
		return out.reverse()
	}, [messages])

	// Short phase word rendered inside the spinner ring.
	const phaseWord = useMemo(() => {
		if (tone === "done") return "DONE"
		if (tone === "warn")
			return status.startsWith("Waiting for your input")
				? "INPUT"
				: status.startsWith("Free credits")
					? "LIMIT"
					: status.startsWith("Rate limit")
						? "LIMIT"
						: "RETRY"
		if (tone === "idle") return "IDLE"
		const s = status.toLowerCase()
		if (s.startsWith("waiting for your")) return "INPUT"
		if (s.startsWith("task stopped")) return "STOP"
		if (s.startsWith("waiting")) return "WAIT"
		if (s.startsWith("updating")) return "EDIT"
		if (s.startsWith("reading")) return "READ"
		if (s.startsWith("running")) return "RUN"
		if (s.startsWith("scanning")) return "SCAN"
		if (s.startsWith("thinking")) return "THINK"
		if (s.startsWith("condensing")) return "COMPACT"
		if (s.startsWith("wrapping")) return "FINISH"
		return "WORK"
	}, [status, tone])

	const statusMeta =
		tone === "work"
			? status === "Running a command"
				? `Command still running${elapsed > 0 ? ` · ${elapsed}s` : ""}${canProceed ? " · you can proceed" : ""}`
				: `${providerLabel}${elapsed > 0 ? ` · ${elapsed}s` : ""}`
			: tone === "done"
				? "Task finished — review the changes"
				: tone === "warn"
					? // A task blocked on the user is not "switching keys": the pool copy
						// used to win here and made pending approvals look like rotation.
						status.startsWith("Waiting for your input")
						? "Respond below to continue"
						: status.startsWith("Free credits")
							? "Upgrade to Pro or switch to your own keys"
							: poolActive
								? "Switching to the next key"
								: status === "Rate limit reached"
									? "Wait for the reset or switch models"
									: "Retrying the request"
					: "Idle — nothing running"

	return (
		<div
			className="vd-hud mt-1.5 overflow-hidden rounded-2xl border border-(--vscode-panel-border) bg-(--vscode-editorWidget-background)/70"
			data-collapsed={collapsed}>
			<div className="vd-hud-toolbar">
				<button
					aria-expanded={!collapsed}
					aria-label={collapsed ? "Expand status" : "Collapse status"}
					className="vd-hud-toggle"
					onClick={toggleCollapsed}
					title={collapsed ? "Expand status" : "Collapse status"}
					type="button">
					<ChevronDownIcon className="size-3.5" />
				</button>
				{!collapsed && toolbar ? <div className="vd-hud-toolbar-content">{toolbar}</div> : null}
			</div>
			<div className="vd-hud-main flex items-center gap-2" data-tone={tone}>
				<VdevLogo size={20} title="" />
				<span className="shrink-0 text-[11px] font-semibold tracking-wide">VdevAI</span>
				{collapsed ? (
					<span className="vd-hud-collapsed-title min-w-0 flex-1 truncate text-[12px] font-semibold">
						{taskText || status}
					</span>
				) : (
					<>
						<span className="vd-hud-spinner shrink-0" data-tone={tone} title={status}>
							<svg aria-hidden fill="none" viewBox="0 0 72 26">
								<title>{phaseWord} status</title>
								<rect
									className="vd-hud-spinner-track"
									height="24"
									rx="12"
									strokeWidth="1.2"
									width="70"
									x="1"
									y="1"
								/>
								<rect
									className="vd-hud-spinner-beam"
									height="24"
									rx="12"
									strokeWidth="1.8"
									width="70"
									x="1"
									y="1"
								/>
							</svg>
							<span className="vd-hud-spinner-label">{phaseWord}</span>
						</span>
						<div className="min-w-0 flex-1">
							<div className="vd-status-text">{status}</div>
							<div className="vd-status-meta">{statusMeta}</div>
						</div>
						{elapsed > 0 && (
							<span className="shrink-0 rounded-full bg-(--vscode-focusBorder)/12 px-1.5 py-0.5 font-mono text-[10px] text-(--vscode-textLink-foreground)">
								{elapsed}s
							</span>
						)}
					</>
				)}
			</div>

			{(recentSteps.length > 0 || contextWindow) && (
				<div className="vd-hud-sub flex items-center gap-2 px-2 pb-1.5">
					{recentSteps.length > 0 && (
						<div className="vd-step-rail min-w-0 flex-1">
							{recentSteps.map((step) => (
								<span className="vd-step" data-kind={step.kind} key={step.key} title={step.target}>
									<span className="vd-step-dot" />
									<span className="vd-step-label">{step.label}</span>
									{step.target && <span className="vd-step-target">{step.target}</span>}
								</span>
							))}
						</div>
					)}
					{contextWindow ? (
						<div className="vd-hud-context ml-auto">
							<ContextWindow
								cacheReads={cacheReads}
								cacheWrites={cacheWrites}
								contextWindow={contextWindow}
								lastApiReqTotalTokens={lastApiReqTotalTokens}
								onSendMessage={onSendMessage}
								tokensIn={tokensIn}
								tokensOut={tokensOut}
								useAutoCondense={useAutoCondense === true}
							/>
						</div>
					) : null}
				</div>
			)}

			<div className="vd-hud-cloud px-2 pb-1.5">
				<CloudHudBar />
			</div>

			{taskText ? (
				<div className="vd-hud-prompt px-2 pb-1.5">
					<p className="m-0 line-clamp-2 text-[12px] font-medium">{taskText}</p>
				</div>
			) : null}

			{poolActive && (
				<div className="vd-hud-pool border-t border-(--vscode-panel-border)/50 px-2 py-1">
					<PoolActivityStrip />
				</div>
			)}
		</div>
	)
}
