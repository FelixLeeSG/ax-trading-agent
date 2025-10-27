import { z } from 'zod'
import { router, publicProcedure } from '../../trpc/trpc'
import { SignalRepository, SnapshotRepository } from '../db/signal-repository'
import { getScheduler } from '../services/market-signal/scheduler.service'

/**
 * 市场信号 tRPC 路由
 */
export const marketSignalRouter = router({
  /**
   * 获取最新信号
   */
  getLatestSignals: publicProcedure
    .input(
      z
        .object({
          symbol: z.string().optional(),
          type: z.string().optional(),
          limit: z.number().min(1).max(100).default(20),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const signals = await SignalRepository.findSignals({
        symbol: input?.symbol,
        type: input?.type,
        limit: input?.limit || 20,
      })
      return signals
    }),

  /**
   * 获取未处理的信号
   */
  getUnprocessedSignals: publicProcedure
    .input(
      z
        .object({
          limit: z.number().min(1).max(100).default(50),
        })
        .optional()
    )
    .query(async ({ input }) => {
      const signals = await SignalRepository.findUnprocessedSignals(input?.limit || 50)
      return signals
    }),

  /**
   * 标记信号为已处理
   */
  markSignalProcessed: publicProcedure
    .input(
      z.object({
        signalId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await SignalRepository.markAsProcessed(input.signalId)
      return { success: true }
    }),

  /**
   * 获取最新市场快照
   */
  getLatestSnapshots: publicProcedure
    .input(
      z.object({
        symbols: z.array(z.string()).default(['BTC', 'ETH', 'SOL']),
      })
    )
    .query(async ({ input }) => {
      const snapshots = await SnapshotRepository.findLatestSnapshots(input.symbols)
      return snapshots
    }),

  /**
   * 获取历史快照
   */
  getSnapshotHistory: publicProcedure
    .input(
      z.object({
        symbol: z.string(),
        limit: z.number().min(1).max(1000).default(100),
      })
    )
    .query(async ({ input }) => {
      const snapshots = await SnapshotRepository.findSnapshots(input.symbol, input.limit)
      return snapshots
    }),

  /**
   * 手动触发市场扫描
   */
  triggerScan: publicProcedure.mutation(async () => {
    const scheduler = getScheduler()
    const result = await scheduler.triggerScan()
    return {
      success: true,
      signals: result.signals,
      snapshots: result.snapshots,
    }
  }),

  /**
   * 获取调度器状态
   */
  getSchedulerStatus: publicProcedure.query(() => {
    const scheduler = getScheduler()
    return scheduler.getStatus()
  }),

  /**
   * 启动调度器
   */
  startScheduler: publicProcedure.mutation(() => {
    const scheduler = getScheduler()
    scheduler.start()
    return { success: true, message: 'Scheduler started' }
  }),

  /**
   * 停止调度器
   */
  stopScheduler: publicProcedure.mutation(() => {
    const scheduler = getScheduler()
    scheduler.stop()
    return { success: true, message: 'Scheduler stopped' }
  }),

  /**
   * 获取市场统计
   */
  getMarketStats: publicProcedure.query(async () => {
    const [btcSnapshot, ethSnapshot, solSnapshot] = await SnapshotRepository.findLatestSnapshots([
      'BTC',
      'ETH',
      'SOL',
    ])

    const recentSignals = await SignalRepository.findSignals({ limit: 10 })
    const unprocessedSignals = await SignalRepository.findUnprocessedSignals(100)

    return {
      snapshots: {
        btc: btcSnapshot,
        eth: ethSnapshot,
        sol: solSnapshot,
      },
      signalCounts: {
        recent: recentSignals.length,
        unprocessed: unprocessedSignals.length,
      },
      lastUpdate: btcSnapshot?.created_at || new Date(),
    }
  }),
})
