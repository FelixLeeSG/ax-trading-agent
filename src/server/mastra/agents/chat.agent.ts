import { Agent } from "@mastra/core/agent";

export const chatAgent = new Agent({
  name: "chat-agent",
  instructions: "You are a helpful assistant.",
  model: process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash-lite",
});
