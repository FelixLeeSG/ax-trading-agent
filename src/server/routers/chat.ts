import { z } from "zod";
import { router, publicProcedure } from "../../trpc/trpc";
import { mastra } from "../mastra";

/**
 * 聊天路由 - 集成 Mastra 原生会话管理
 * Mastra 自动管理会话和对话历史
 */
export const chatRouter = router({
  // 发送消息给聊天代理
  sendMessage: publicProcedure
    .input(
      z.object({
        message: z.string().min(1, "消息不能为空"),
        sessionId: z.string(), // 使用此 sessionId 作为 Mastra 的 thread ID
        userId: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const agent = mastra.getAgent("chatAgent");

      if (!agent) {
        throw new Error("Chat agent not found");
      }

      try {
        // 使用 Mastra 的原生 memory 机制
        // sessionId 作为 thread（对话线程），userId 作为 resource（用户标识）
        const response = await agent.generate(input.message, {
          memory: {
            thread: input.sessionId,
            resource: input.userId || "default-user",
          },
        });

        return {
          message: response.text,
          sessionId: input.sessionId,
          timestamp: new Date(),
        };
      } catch (error) {
        console.error("❌ Chat agent error:", error);
        throw error;
      }
    }),

  // 流式响应 - 使用 async generator
  streamMessage: publicProcedure
    .input(
      z.object({
        message: z.string().min(1, "消息不能为空"),
        sessionId: z.string(), // 使用此 sessionId 作为 Mastra 的 thread ID
        userId: z.string().optional(),
      })
    )
    .subscription(async function* ({ input }) {
      console.log("🎯 Chat subscription started for:", input.message);

      const agent = mastra.getAgent("chatAgent");

      if (!agent) {
        throw new Error("Chat agent not found");
      }

      try {
        // 使用 Mastra 的原生 memory 机制
        const stream = await agent.stream(input.message, {
          memory: {
            thread: input.sessionId,
            resource: input.userId || "default-user",
          },
        });

        console.log("📡 Stream obtained, starting to read...");

        let fullText = "";
        let chunkCount = 0;

        for await (const chunk of stream.textStream) {
          chunkCount++;
          fullText += chunk;
          console.log(`📤 Yielding chunk #${chunkCount}:`, chunk);

          yield {
            type: "chunk" as const,
            content: chunk,
            sessionId: input.sessionId,
          };
        }

        console.log(
          `✅ Stream complete. Total chunks: ${chunkCount}, Full text length: ${fullText.length}`
        );

        // 发送完成信号
        yield {
          type: "done" as const,
          content: fullText,
          sessionId: input.sessionId,
        };

        console.log("🏁 Chat subscription completed");
      } catch (error) {
        console.error("❌ Chat subscription error:", error);
        throw error;
      }
    }),
});
