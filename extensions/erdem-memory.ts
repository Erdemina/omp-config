// Shared memory (~/erdem-memory): index at session start, matching notes per message,
// one reminder to record finished work. All logic is in the vault's `bin/erdem-memory`; without it this does nothing.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";

const PROGRAM = join(homedir(), "erdem-memory/bin/erdem-memory");
const [COMMAND, ARGS] = process.platform === "win32" ? ["py", ["-3", PROGRAM, "hook"]] : [PROGRAM, ["hook"]];
const EDITORS = new Set(["edit", "write", "ast_edit"]);

interface HookOutput {
	hookSpecificOutput?: { additionalContext?: string };
	decision?: string;
	reason?: string;
}

function run(payload: Record<string, unknown>): Promise<HookOutput> {
	// Fail open: a slow or broken memory never holds up a turn.
	return new Promise(resolve => {
		const child = execFile(COMMAND, ARGS, { timeout: 5000 }, (error, stdout) => {
			try {
				resolve(error ? {} : JSON.parse(stdout));
			} catch {
				resolve({});
			}
		});
		child.stdin?.on("error", () => {});
		child.stdin?.end(JSON.stringify(payload));
	});
}

export default function erdemMemory(pi: ExtensionAPI) {
	if (!existsSync(PROGRAM)) return;
	let opening = true;
	let edits = 0;
	let last: { key: string; text: string } | undefined;

	// Subagents get their brief from the parent; headless runs (`omp -p`) stay untouched.
	const session = (ctx: ExtensionContext) =>
		ctx.hasUI && !ctx.sessionManager.getEntries().some(entry => entry.type === "session_init")
			? ctx.sessionManager.getSessionId()
			: undefined;

	for (const event of ["session_start", "session_switch", "session_clear", "session_compact"] as const) {
		pi.on(event, () => {
			opening = true;
			last = undefined;
			if (event !== "session_compact" && event !== "session_clear") edits = 0;
		});
	}

	pi.on("before_agent_start", async (event, ctx) => {
		const id = session(ctx);
		if (!id || !event.prompt) return;
		const key = `${id}\n${event.prompt}`;
		// omp may prepare one submission twice; the second attempt must get the same notes.
		if (last?.key !== key) {
			const base = { session_id: id, cwd: ctx.cwd };
			const parts: string[] = [];
			if (opening) parts.push((await run({ ...base, hook_event_name: "SessionStart" })).hookSpecificOutput?.additionalContext ?? "");
			parts.push((await run({ ...base, hook_event_name: "UserPromptSubmit", prompt: event.prompt })).hookSpecificOutput?.additionalContext ?? "");
			opening = false;
			last = { key, text: parts.filter(Boolean).join("\n\n") };
		}
		if (!last.text) return;
		return { message: { customType: "erdem-memory", content: last.text, display: false, attribution: "agent" } };
	});

	pi.on("tool_result", event => {
		if (EDITORS.has(event.toolName) && !event.isError) edits++;
	});

	pi.on("session_stop", async (_event, ctx) => {
		const id = session(ctx);
		if (!id || edits < 3) return;
		const out = await run({ session_id: id, cwd: ctx.cwd, hook_event_name: "Stop", edits });
		if (out.decision === "block" && out.reason) return { continue: true, additionalContext: out.reason };
	});
}
