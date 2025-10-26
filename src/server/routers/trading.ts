import { z } from 'zod';
import { router, publicProcedure } from '../../trpc/trpc';
import TradingBot from '../services/trading-bot';
import { StrategyRepository, OrderRepository, TradingLogRepository } from '../db/repository';
import {
  createSession,
  getSession,
  logExecution,
  closeSession,
  saveConversationMessage,
} from '../mastra/storage';

const tradingBot = TradingBot.getInstance();

/**
 * Trading Router - 提供交易操作，集成 Mastra 持久化存储
 */
export const tradingRouter = router({
  // 创建交易会话
  createSession: publicProcedure
    .input(
      z.object({
        userId: z.string().optional(),
        metadata: z.record(z.string(), z.any()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const session = await createSession('trading-agent', input.userId, input.metadata);
      return session;
    }),

  // Open Long Position
  openLong: publicProcedure
    .input(
      z.object({
        symbol: z.string().min(1),
        amountUsdt: z.number().positive(),
        leverage: z.number().positive().optional().default(1),
        entryType: z.enum(['market', 'limit']),
        entryPrice: z.number().positive().optional(),
        takeProfitPrice: z.number().positive().optional(),
        stopLossPrice: z.number().positive().optional(),
        expireAt: z.string().optional(),
        sessionId: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { sessionId: inputSessionId, ...params } = input;
      const idempotencyKey = crypto.randomUUID();
      const startTime = Date.now();

      // 创建或使用现有会话
      let sessionId = inputSessionId;
      if (!sessionId) {
        const session = await createSession('trading-agent');
        sessionId = session.id;
      }

      try {
        const result = await tradingBot.openLong({
          ...params,
          idempotencyKey,
        });

        // Save to database
        const strategy = tradingBot.getStrategy(result.strategyId);
        await StrategyRepository.create(strategy);

        // 记录交易日志
        await TradingLogRepository.create({
          strategyId: result.strategyId,
          eventType: 'open_long',
          message: `Opened long position: ${params.symbol} with ${params.amountUsdt} USDT at leverage ${params.leverage}x`,
          metadata: {
            symbol: params.symbol,
            amountUsdt: params.amountUsdt,
            leverage: params.leverage,
          },
        });

        // 记录执行日志
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'open_long',
          executionStatus: 'success',
          input: params,
          output: result,
          duration,
        });

        return { ...result, sessionId };
      } catch (error) {
        // 记录错误
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'open_long',
          executionStatus: 'error',
          input: params,
          error: error instanceof Error ? error.message : 'Unknown error',
          duration,
        });
        throw error;
      }
    }),

  // Open Short Position
  openShort: publicProcedure
    .input(
      z.object({
        symbol: z.string().min(1),
        amountUsdt: z.number().positive(),
        leverage: z.number().positive().optional().default(1),
        entryType: z.enum(['market', 'limit']),
        entryPrice: z.number().positive().optional(),
        takeProfitPrice: z.number().positive().optional(),
        stopLossPrice: z.number().positive().optional(),
        expireAt: z.string().optional(),
        sessionId: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { sessionId: inputSessionId, ...params } = input;
      const idempotencyKey = crypto.randomUUID();
      const startTime = Date.now();

      // 创建或使用现有会话
      let sessionId = inputSessionId;
      if (!sessionId) {
        const session = await createSession('trading-agent');
        sessionId = session.id;
      }

      try {
        const result = await tradingBot.openShort({
          ...params,
          idempotencyKey,
        });

        // Save to database
        const strategy = tradingBot.getStrategy(result.strategyId);
        await StrategyRepository.create(strategy);

        // 记录交易日志
        await TradingLogRepository.create({
          strategyId: result.strategyId,
          eventType: 'open_short',
          message: `Opened short position: ${params.symbol} with ${params.amountUsdt} USDT at leverage ${params.leverage}x`,
          metadata: {
            symbol: params.symbol,
            amountUsdt: params.amountUsdt,
            leverage: params.leverage,
          },
        });

        // 记录执行日志
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'open_short',
          executionStatus: 'success',
          input: params,
          output: result,
          duration,
        });

        return { ...result, sessionId };
      } catch (error) {
        // 记录错误
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'open_short',
          executionStatus: 'error',
          input: params,
          error: error instanceof Error ? error.message : 'Unknown error',
          duration,
        });
        throw error;
      }
    }),

  // Close Position
  closePosition: publicProcedure
    .input(
      z.object({
        strategyId: z.string().min(1),
        closeType: z.enum(['market', 'limit']),
        closePrice: z.number().optional(),
        closeRatio: z.number().optional().default(1.0),
        reason: z.string().optional(),
        sessionId: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      const { sessionId: inputSessionId, ...params } = input;
      const startTime = Date.now();

      // 创建或使用现有会话
      let sessionId = inputSessionId;
      if (!sessionId) {
        const session = await createSession('trading-agent');
        sessionId = session.id;
      }

      try {
        const result = await tradingBot.closePosition({
          ...params,
          idempotencyKey: crypto.randomUUID(),
        });

        // Update database
        const strategy = tradingBot.getStrategy(result.strategyId);
        await StrategyRepository.update(strategy);

        // 记录交易日志
        await TradingLogRepository.create({
          strategyId: result.strategyId,
          eventType: 'close_position',
          message: `Closed position with reason: ${params.reason || 'no reason'}`,
          metadata: {
            closeType: params.closeType,
            closeRatio: params.closeRatio,
            reason: params.reason,
          },
        });

        // 记录执行日志
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'close_position',
          executionStatus: 'success',
          input: params,
          output: result,
          duration,
        });

        return { ...result, sessionId };
      } catch (error) {
        // 记录错误
        const duration = Date.now() - startTime;
        await logExecution({
          agentId: 'trading-agent',
          sessionId,
          toolId: 'close_position',
          executionStatus: 'error',
          input: params,
          error: error instanceof Error ? error.message : 'Unknown error',
          duration,
        });
        throw error;
      }
    }),

  // Get Strategy Details
  getStrategy: publicProcedure
    .input(
      z.object({
        strategyId: z.string().min(1),
      })
    )
    .query(({ input }) => {
      try {
        return tradingBot.getStrategy(input.strategyId);
      } catch (error) {
        throw new Error('Strategy not found');
      }
    }),

  // List Strategies with Filters
  listStrategies: publicProcedure
    .input(
      z.object({
        status: z.enum(['pending', 'active', 'closed', 'failed']).optional(),
        symbol: z.string().optional(),
      })
    )
    .query(({ input }) => {
      return tradingBot.listStrategies({
        status: input.status,
        symbol: input.symbol,
      });
    }),

  // Get Portfolio Summary
  getPortfolioSummary: publicProcedure.query(() => {
    const strategies = tradingBot.listStrategies();

    const summary = {
      totalStrategies: strategies.length,
      activeStrategies: strategies.filter(s => s.status === 'active').length,
      closedStrategies: strategies.filter(s => s.status === 'closed').length,
      failedStrategies: strategies.filter(s => s.status === 'failed').length,
      totalPnl: strategies.reduce((sum, s) => sum + s.realizedPnl, 0),
      totalUnrealizedPnl: strategies.reduce((sum, s) => sum + s.unrealizedPnl, 0),
      totalFees: strategies.reduce((sum, s) => sum + s.entryFee + s.exitFee + s.fundingFee, 0),
      bySymbol: {} as Record<string, any>,
    };

    // Group by symbol
    for (const strategy of strategies) {
      if (!summary.bySymbol[strategy.symbol]) {
        summary.bySymbol[strategy.symbol] = {
          count: 0,
          active: 0,
          totalPnl: 0,
          totalUnrealizedPnl: 0,
        };
      }
      summary.bySymbol[strategy.symbol].count++;
      if (strategy.status === 'active') {
        summary.bySymbol[strategy.symbol].active++;
      }
      summary.bySymbol[strategy.symbol].totalPnl += strategy.realizedPnl;
      summary.bySymbol[strategy.symbol].totalUnrealizedPnl += strategy.unrealizedPnl;
    }

    return summary;
  }),
});
