#!/usr/bin/env node
/*
 * Copyright 2026 VdevAI contributors
 * Licensed under the Apache License, Version 2.0. See LICENSE.
 *
 * Mock OpenAI-compatible provider.
 *
 * The API key selects the behaviour, so one server can stand in for every
 * provider/scenario we care about:
 *
 *   mock-ok        streamed tool_calls (write_to_file) + usage
 *   mock-429       429 + Retry-After
 *   mock-503       503 overloaded (text body)
 *   mock-413       Groq-style TPM error with real numbers
 *   mock-401       401 invalid key
 *   mock-403       403 key limit exceeded (OpenRouter wording)
 *   mock-402       402 insufficient balance
 *   mock-404       404 retired model
 *   mock-badjson   malformed SSE chunk mid-stream
 *   mock-silent    accepts, never responds (watchdog test)
 *   mock-slow      first token after 3s
 *
 * Usage: node scripts/mock-provider.mjs [port]
 *        VDEVAI_BASE_OVERRIDES='{"groq":"http://127.0.0.1:8811/v1"}' npm run test:mock
 */

import { createServer } from "node:http"

const PORT = Number(process.argv[2] ?? 8811)

const TPM_ERROR = (requested) =>
	JSON.stringify({
		message: `413 Request too large for model \`openai/gpt-oss-120b\` in organization \`org_mock\` service tier \`on_demand\` on tokens per minute (TPM): Limit 8000, Requested ${requested}, please reduce your message size and try again. Need more tokens? Upgrade to Dev Tier today at https://console.groq.com/settings/billing`,
		status: 413,
		code: "rate_limit_exceeded",
	})

function sse(res, chunks) {
	res.writeHead(200, {
		"Content-Type": "text/event-stream",
		"Cache-Control": "no-cache",
		Connection: "keep-alive",
	})
	for (const chunk of chunks) res.write(`data: ${JSON.stringify(chunk)}\n\n`)
	res.write("data: [DONE]\n\n")
	res.end()
}

function toolCallStream() {
	const call = scripted()
	const half = Math.ceil(call.arguments.length / 2)
	return [
		{
			id: "chatcmpl-mock",
			choices: [
				{
					index: 0,
					delta: {
						tool_calls: [{ index: 0, id: "call_1", type: "function", function: { name: call.name, arguments: "" } }],
					},
				},
			],
		},
		{
			id: "chatcmpl-mock",
			choices: [
				{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: call.arguments.slice(0, half) } }] } },
			],
		},
		{
			id: "chatcmpl-mock",
			choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: call.arguments.slice(half) } }] } }],
		},
		{
			id: "chatcmpl-mock",
			choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }],
			usage: { prompt_tokens: 6800, completion_tokens: 42, total_tokens: 6842 },
		},
	]
}

/** Deterministic little script so a task can finish instead of looping forever. */
let callCount = 0
function scriptedToolCall() {
	const step = callCount++
	if (step === 0) {
		return { name: "write_to_file", args: { path: "hi.py", content: 'print("hi")\n' } }
	}
	if (step === 1) {
		return {
			name: "write_to_file",
			args: { path: "hi.py", content: 'def main():\n    print("hi")\n\n\nif __name__ == "__main__":\n    main()\n' },
		}
	}
	return { name: "attempt_completion", args: { result: "Mock task complete." } }
}

function scripted() {
	const call = scriptedToolCall()
	return { name: call.name, arguments: JSON.stringify(call.args) }
}

function jsonCompletion() {
	return {
		id: "chatcmpl-mock",
		object: "chat.completion",
		choices: [
			{
				index: 0,
				message: {
					role: "assistant",
					content: null,
					tool_calls: [
						{
							id: "call_1",
							type: "function",
							function: scripted(),
						},
					],
				},
				finish_reason: "tool_calls",
			},
		],
		usage: { prompt_tokens: 6800, completion_tokens: 42, total_tokens: 6842 },
	}
}

const server = createServer((req, res) => {
	const auth = req.headers.authorization ?? ""
	const key = String(auth)
		.replace(/^Bearer\s+/i, "")
		.trim()
	const scenario = key.replace(/^mock-/, "")

	if (req.method === "GET" && req.url.endsWith("/models")) {
		if (scenario === "401") {
			res.writeHead(401, { "Content-Type": "application/json" })
			return res.end(JSON.stringify({ error: { message: "No auth credentials found" } }))
		}
		res.writeHead(200, { "Content-Type": "application/json" })
		return res.end(
			JSON.stringify({ data: [{ id: "openai/gpt-oss-120b" }, { id: "meta-llama/llama-3.3-70b-instruct:free" }] }),
		)
	}

	if (req.method === "GET" && req.url.endsWith("/key")) {
		res.writeHead(200, { "Content-Type": "application/json" })
		return res.end(JSON.stringify({ data: { usage: 1.5, limit: 10, limit_remaining: 8.5 } }))
	}

	if (req.method !== "POST") {
		res.writeHead(404).end()
		return
	}

	let raw = ""
	req.on("data", (d) => {
		raw += d
	})
	req.on("end", () => {
		let body = {}
		try {
			body = JSON.parse(raw)
		} catch {
			/* ignore */
		}
		switch (scenario) {
			case "429":
				res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "2" })
				return res.end(
					JSON.stringify({
						error: { message: "Rate limit reached for model on requests per minute (RPM): Limit 30, Used 30." },
					}),
				)
			case "503":
				res.writeHead(503, { "Content-Type": "text/html" })
				return res.end("<html><head><title>503 Service Unavailable</title></head><body>overloaded</body></html>")
			case "413": {
				const requested = Math.ceil(raw.length / 4)
				res.writeHead(413, { "Content-Type": "application/json" })
				return res.end(TPM_ERROR(requested))
			}
			case "401":
				res.writeHead(401, { "Content-Type": "application/json" })
				return res.end(JSON.stringify({ error: { message: "Incorrect API key provided" } }))
			case "403":
				if (String(body.model ?? "").includes(":free")) {
					res.writeHead(200, { "Content-Type": "application/json" })
					return res.end(JSON.stringify(jsonCompletion()))
				}
				res.writeHead(403, { "Content-Type": "application/json" })
				return res.end(
					JSON.stringify({
						error: {
							message:
								"Key limit exceeded (total limit). Manage it using https://openrouter.ai/workspaces/default/keys/mock",
							code: 403,
						},
					}),
				)
			case "402":
				res.writeHead(402, { "Content-Type": "application/json" })
				return res.end(JSON.stringify({ error: { message: "Insufficient Balance" } }))
			case "404":
				res.writeHead(404, { "Content-Type": "application/json" })
				return res.end(JSON.stringify({ error: { message: "The model does not exist or you do not have access" } }))
			case "silent":
				res.writeHead(200, { "Content-Type": "text/event-stream" })
				return // never write
			case "slow":
				res.writeHead(200, { "Content-Type": "text/event-stream" })
				setTimeout(() => {
					for (const chunk of toolCallStream()) res.write(`data: ${JSON.stringify(chunk)}\n\n`)
					res.write("data: [DONE]\n\n")
					res.end()
				}, 3000)
				return
			case "badjson":
				res.writeHead(200, { "Content-Type": "text/event-stream" })
				res.write(
					'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"{\\"path\\":"}}]}}]}\n\n',
				)
				return res.end("data: {not-json}\n\n")
			default: {
				// Real providers answer JSON for one-shot calls, SSE when stream=true.
				if (body.stream === true) return sse(res, toolCallStream())
				res.writeHead(200, { "Content-Type": "application/json" })
				return res.end(JSON.stringify(jsonCompletion()))
			}
		}
	})
})

server.listen(PORT, "127.0.0.1", () => {
	console.log(`mock provider listening on http://127.0.0.1:${PORT}/v1`)
})
