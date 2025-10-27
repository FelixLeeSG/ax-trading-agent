import { router } from '../../trpc/trpc'
import { exampleRouter } from './example'
import { chatRouter } from './chat'
// import { tradingRouter } from './trading' // Deprecated: Use Agent tools instead
import { tradingChatRouter } from './trading-chat'
import { persistentAgentRouter } from './persistent-agent'
import { marketSignalRouter } from './market-signal'
import { tradeHistoryRouter } from './trade-history'

/**
 * 主路由器
 * 在这里合并所有子路由
 */
export const appRouter = router({
  example: exampleRouter,
  chat: chatRouter,
  // trading: tradingRouter, // Deprecated: Use Agent tools instead
  tradingChat: tradingChatRouter,
  persistentAgent: persistentAgentRouter,
  marketSignal: marketSignalRouter,
  tradeHistory: tradeHistoryRouter,
  // 在这里添加更多路由
})

// 导出类型定义供客户端使用
export type AppRouter = typeof appRouter
