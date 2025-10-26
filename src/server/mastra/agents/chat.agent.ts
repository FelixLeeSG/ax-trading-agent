import { Agent } from "@mastra/core/agent";
import { Memory } from "@mastra/memory";

export const chatAgent = new Agent({
  name: "chat-agent",
  instructions: "You are a helpful assistant.",
  model: process.env.OPENROUTER_MODEL || "google/gemini-2.5-flash-lite",
  memory: new Memory({
    options: {
      lastMessages: 20, // 记住最后 20 条消息
    },
  }),
});
