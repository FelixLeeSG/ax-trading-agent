import { initTRPC } from '@trpc/server'
import { type FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch'
import { SuperJSON } from 'superjson'

/**
 * 创建 tRPC 上下文
 * 可以在这里添加用户认证、数据库连接等
 */
export const createContext = async (opts?: FetchCreateContextFnOptions) => {
  return {
    // 可以添加其他上下文数据
    headers: opts?.req.headers,
  }
}

export type Context = Awaited<ReturnType<typeof createContext>>

/**
 * 初始化 tRPC，使用 SuperJSON 处理日期、Map、Set 等复杂类型的序列化
 */
const t = initTRPC.context<Context>().create({
  transformer: SuperJSON,
})

/**
 * 导出可复用的路由器和过程构建器
 */
export const router = t.router
export const publicProcedure = t.procedure
