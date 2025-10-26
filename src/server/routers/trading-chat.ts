import { z } from "zod";
import { router, publicProcedure } from "../../trpc/trpc";
import { mastra } from "../mastra";

/**
 * 交易对话路由 - 通过 Mastra Trading Agent 进行自然语言交易
 * Mastra 自动管理会话和对话历史
 */
export const tradingChatRouter = router({
  // 发送消息给交易代理
  sendMessage: publicProcedure
    .input(
      z.object({
        message: z.string().min(1, "消息不能为空"),
        sessionId: z.string(), // 使用此 sessionId 作为 Mastra 的 thread ID
        userId: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const agent = mastra.getAgent("tradingAgent");

      if (!agent) {
        throw new Error("Trading agent not found");
      }

      try {
        // 使用 Mastra 的原生 memory 机制
        // sessionId 作为 thread（对话线程），userId 作为 resource（用户标识）
        // maxSteps: 允许 agent 多轮调用工具直到没有工具调用为止
        const response = await agent.generate(input.message, {
          memory: {
            thread: input.sessionId,
            resource: input.userId || "default-user",
          },
          maxSteps: 10, // 最多执行 10 步，每步可包含工具调用，直到没有工具调用为止
        });

        return {
          message: response.text,
          sessionId: input.sessionId,
          timestamp: new Date(),
        };
      } catch (error) {
        console.error("❌ Trading agent error:", error);
        throw error;
      }
    }),

  // 流式响应
  streamMessage: publicProcedure
    .input(
      z.object({
        message: z.string().min(1, "消息不能为空"),
        sessionId: z.string(), // 使用此 sessionId 作为 Mastra 的 thread ID
        userId: z.string().optional(),
      })
    )
    .subscription(async function* ({ input }) {
      console.log("🎯 Trading subscription started:", input.message);

      const agent = mastra.getAgent("tradingAgent");

      if (!agent) {
        throw new Error("Trading agent not found");
      }

      try {
        // 使用 Mastra 的原生 memory 机制
        // maxSteps: 允许 agent 多轮调用工具直到没有工具调用为止
        const stream = await agent.stream(input.message, {
          memory: {
            thread: input.sessionId,
            resource: input.userId || "default-user",
          },
          maxSteps: 10, // 最多执行 10 步，每步可包含工具调用，直到没有工具调用为止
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

        console.log("🏁 Trading subscription completed");
      } catch (error) {
        console.error("❌ Trading subscription error:", error);
        throw error;
      }
    }),
});
