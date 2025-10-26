import { initTRPC } from '@trpc/server';
import { type FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch';

/**
 * 创建 tRPC 上下文
 * 可以在这里添加用户认证、数据库连接等
 */
export const createContext = async (opts?: FetchCreateContextFnOptions) => {
  return {
    // 可以添加其他上下文数据
    headers: opts?.req.headers,
  };
};

export type Context = Awaited<ReturnType<typeof createContext>>;

/**
 * 初始化 tRPC
 */
const t = initTRPC.context<Context>().create();

/**
 * 导出可复用的路由器和过程构建器
 */
export const router = t.router;
export const publicProcedure = t.procedure;
