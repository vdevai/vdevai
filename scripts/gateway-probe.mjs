#!/usr/bin/env node
/*
 * Backend validation harness for OmniRoute.
 * Answers ONE question: can this gateway actually drive a tool-using agent?
 *
 *   node /tmp/gwtest.mjs
 */
const BASE = "http://127.0.0.1:20128/v1"
const TIMEOUT = 120_000

const WRITE_FILE_TOOL = {
	type: "function",
	function: {
		name: "write_to_file",
		description: "Write content to a file at the given path.",
		parameters: {
			type: "object",
			properties: {
				path: { type: "string", description: "Relative path" },
				content: { type: "string", description: "File content" },
			},
			required: ["path", "content"],
		},
	},
}

async function chat(label, body) {
	const started = Date.now()
	try {
		const res = await fetch(`${BASE}/chat/completions`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(TIMEOUT),
		})
		const json = await res.json().catch(() => ({}))
		const choice = json.choices?.[0]
		const msg = choice?.message ?? {}
		const secs = ((Date.now() - started) / 1000).toFixed(1)
		const toolCalls = msg.tool_calls?.map((t) => `${t.function?.name}(${t.function?.arguments})`) ?? []
		console.log(`\n[${label}] HTTP ${res.status} in ${secs}s | model=${json.model ?? "?"} | finish=${choice?.finish_reason}`)
		console.log(`  tool_calls: ${toolCalls.length ? toolCalls.join(" ; ").slice(0, 300) : "NONE"}`)
		console.log(`  content: ${JSON.stringify((msg.content ?? "").slice(0, 300))}`)
		if (json.error) {
			console.log(`  error: ${JSON.stringify(json.error).slice(0, 300)}`)
		}
		return { status: res.status, toolCalls, content: msg.content ?? "", model: json.model }
	} catch (error) {
		console.log(`\n[${label}] FAILED after ${((Date.now() - started) / 1000).toFixed(1)}s: ${error.name} ${error.message}`)
		return { status: 0, toolCalls: [], content: "", model: "" }
	}
}

const USER = "Create hello.py that prints vdevai. Use the write_to_file tool."

console.log("=== A. native tools (model: auto) ===")
for (let i = 1; i <= 3; i++) {
	await chat(`A${i} auto+tools`, {
		model: "auto",
		max_tokens: 128,
		messages: [{ role: "user", content: USER }],
		tools: [WRITE_FILE_TOOL],
		tool_choice: "auto",
	})
}

console.log("\n=== B. forced tool choice ===")
await chat("B auto+tools required", {
	model: "auto",
	max_tokens: 128,
	messages: [{ role: "user", content: USER }],
	tools: [WRITE_FILE_TOOL],
	tool_choice: "required",
})

console.log("\n=== C. Cline XML tool protocol (no tools param) ===")
await chat("C xml-prompt", {
	model: "auto",
	max_tokens: 256,
	messages: [
		{
			role: "system",
			content: [
				"You are OmniAgent, a coding agent. You MUST act by emitting exactly one XML tool call and nothing else.",
				"Available tool: write_to_file",
				"Format:",
				"<write_to_file>",
				"<path>relative/path.py</path>",
				"<content>file content here</content>",
				"</write_to_file>",
			].join("\n"),
		},
		{ role: "user", content: USER },
	],
})

console.log("\n=== D. explicit model ids with tools ===")
for (const model of ["cfp/moonshotai/kimi-k2.6", "cfp/zai-org/glm-5.2"]) {
	await chat(`D ${model}`, {
		model,
		max_tokens: 128,
		messages: [{ role: "user", content: USER }],
		tools: [WRITE_FILE_TOOL],
		tool_choice: "auto",
	})
}
