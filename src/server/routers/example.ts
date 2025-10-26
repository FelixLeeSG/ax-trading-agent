import { z } from "zod";
import { router, publicProcedure } from "../../trpc/trpc";

/**
 * 示例路由
 */
export const exampleRouter = router({
  // 简单的 query 示例
  hello: publicProcedure
    .input(
      z.object({
        name: z.string().optional(),
      })
    )
    .query(({ input }) => {
      return {
        greeting: `Hello ${input.name ?? "World"}!`,
      };
    }),

  // 返回列表的示例
  getAll: publicProcedure.query(() => {
    return [
      { id: 1, name: "Item 1" },
      { id: 2, name: "Item 2" },
      { id: 3, name: "Item 3" },
    ];
  }),

  // mutation 示例
  create: publicProcedure
    .input(
      z.object({
        name: z.string(),
      })
    )
    .mutation(({ input }) => {
      // 这里可以添加数据库操作
      return {
        id: Math.floor(Math.random() * 1000),
        name: input.name,
        createdAt: new Date(),
      };
    }),
});
