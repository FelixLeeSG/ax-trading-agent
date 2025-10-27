import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { appRouter } from '@/server/routers/_app'
import { createContext } from '@/trpc/trpc'

// Force dynamic rendering - this route cannot be statically generated
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * tRPC API 处理器
 * 处理所有 /api/t/* 的请求
 */
const handler = (req: Request) =>
  fetchRequestHandler({
    endpoint: '/api/t',
    req,
    router: appRouter,
    createContext,
  })

export { handler as GET, handler as POST }
