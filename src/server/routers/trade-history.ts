import { z } from 'zod'
import { publicProcedure, router } from '../../trpc/trpc'
import { tradeHistoryService } from '../services/trade-history.service'

export const tradeHistoryRouter = router({
  /**
   * 获取所有交易记录
   */
  getAllTrades: publicProcedure
    .input(
      z
        .object({
          limit: z.number().min(1).max(100).optional(),
          offset: z.number().min(0).optional(),
          symbol: z.string().optional(),
          status: z.string().optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const trades = await tradeHistoryService.getAllTrades(input)
      return { trades }
    }),

  /**
   * 获取交易统计数据
   */
  getStatistics: publicProcedure.query(async () => {
    const statistics = await tradeHistoryService.getTradeStatistics()
    return statistics
  }),

  /**
   * 获取指定交易的详细信息
   */
  getTradeDetails: publicProcedure
    .input(
      z.object({
        tradeId: z.string(),
      })
    )
    .query(async ({ input }) => {
      const details = await tradeHistoryService.getTradeDetails(input.tradeId)
      if (!details) {
        throw new Error('Trade not found')
      }
      return details
    }),

  /**
   * 获取每日PnL汇总
   */
  getDailyPnlSummary: publicProcedure
    .input(
      z
        .object({
          days: z.number().min(1).max(365).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const summary = await tradeHistoryService.getDailyPnlSummary(input?.days)
      return { summary }
    }),
})
