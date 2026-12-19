import Anthropic from "@anthropic-ai/sdk";

export const anthropic = new Anthropic();

export const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";

export const fastModel = process.env.ANTHROPIC_FAST_MODEL ?? "claude-haiku-5-5";