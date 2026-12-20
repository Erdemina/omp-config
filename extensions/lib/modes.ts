export type Mode = "claude" | "codex";

const claude = {
	default: "anthropic/claude-sonnet-5-5", orchestrator: "anthropic/claude-opus-5-5:low",
	plan: "anthropic/claude-opus-5-5:low", slow: "anthropic/claude-opus-5-5",
	task: "anthropic/claude-sonnet-5-5:low", smol: "anthropic/claude-haiku-5-5:low",
	tiny: "anthropic/claude-haiku-5-5:low", commit: "anthropic/claude-haiku-5-5:low",
	advisor: "anthropic/claude-sonnet-5-5:low", vision: "anthropic/claude-sonnet-5-5:low",
};
const codex = {
	// Astra carries judgment and hard work; Sol executes a detailed brief to the letter.
	default: "openai-codex/gpt-6.3-astra", orchestrator: "openai-codex/gpt-6.3-astra",
	plan: "openai-codex/gpt-6.3-astra", slow: "openai-codex/gpt-6.3-astra",
	task: "openai-codex/gpt-6.2-sol", smol: "openai-codex/gpt-6-luna",
	tiny: "openai-codex/gpt-6-luna", commit: "openai-codex/gpt-6-luna",
	advisor: "openai-codex/gpt-6.3-astra", vision: "openai-codex/gpt-6.3-astra",
};
export function rolesFor(mode: Mode): Record<string, string> {
	return { ...(mode === "claude" ? claude : codex) };
}

/** Resolve a role inside the selected mode; explicit model selectors bypass this route. */
export function routeSpawn(mode: Mode, agent: string, role?: string): string {
	const roles = rolesFor(mode);
	const selectedRole = role && role in roles ? role : agent === "sonic" ? "smol" : agent === "opus" ? "plan" : agent === "gpt6" ? "slow" : "task";
	return roles[selectedRole];
}
