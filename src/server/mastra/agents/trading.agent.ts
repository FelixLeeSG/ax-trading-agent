import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'
import { LibSQLStore } from '@mastra/libsql'
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import TradingBot from '../../services/trading-bot'

const tradingBot = TradingBot.getInstance()

// Tool definitions for trading operations
const openLongTool = createTool({
  id: 'open_long',
  description:
    'Open a long (buy) position on a specified symbol with configurable leverage and exit points',
  inputSchema: z.object({
    symbol: z.string().describe('Trading symbol (e.g., BTC, ETH, SOL)'),
    amountUsdt: z.number().describe('Amount in USDT to invest'),
    leverage: z.number().optional().describe('Leverage multiplier (default: 1)'),
    entryType: z.enum(['market', 'limit']).describe('Entry order type'),
    entryPrice: z.number().optional().describe('Entry price for limit orders'),
    takeProfitPrice: z.number().optional().describe('Take profit price'),
    stopLossPrice: z.number().optional().describe('Stop loss price'),
    expireAt: z.string().optional().describe('Expiration time (ISO 8601)'),
  }),
  execute: async ({ context }) => {
    try {
      const {
        symbol,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
        expireAt,
      } = context
      const result = await tradingBot.openLong({
        symbol,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
        expireAt,
        idempotencyKey: crypto.randomUUID(),
      })
      return {
        success: true,
        data: result,
        message: `Successfully opened long position on ${symbol}`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const openShortTool = createTool({
  id: 'open_short',
  description:
    'Open a short (sell) position on a specified symbol with configurable leverage and exit points',
  inputSchema: z.object({
    symbol: z.string().describe('Trading symbol (e.g., BTC, ETH, SOL)'),
    amountUsdt: z.number().describe('Amount in USDT to invest'),
    leverage: z.number().optional().describe('Leverage multiplier (default: 1)'),
    entryType: z.enum(['market', 'limit']).describe('Entry order type'),
    entryPrice: z.number().optional().describe('Entry price for limit orders'),
    takeProfitPrice: z.number().optional().describe('Take profit price'),
    stopLossPrice: z.number().optional().describe('Stop loss price'),
    expireAt: z.string().optional().describe('Expiration time (ISO 8601)'),
  }),
  execute: async ({ context }) => {
    try {
      const {
        symbol,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
        expireAt,
      } = context
      const result = await tradingBot.openShort({
        symbol,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
        expireAt,
        idempotencyKey: crypto.randomUUID(),
      })
      return {
        success: true,
        data: result,
        message: `Successfully opened short position on ${symbol}`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const closePositionTool = createTool({
  id: 'close_position',
  description: 'Close an open trading position',
  inputSchema: z.object({
    strategyId: z.string().describe('Strategy ID to close'),
    closeType: z.enum(['market', 'limit']).describe('Close order type'),
    closePrice: z.number().optional().describe('Close price for limit orders'),
    closeRatio: z.number().optional().describe('Ratio of position to close (0-1)'),
    reason: z.string().optional().describe('Reason for closing'),
  }),
  execute: async ({ context }) => {
    try {
      const { strategyId, closeType, closePrice, closeRatio, reason } = context
      const result = await tradingBot.closePosition({
        strategyId,
        closeType,
        closePrice,
        closeRatio,
        reason,
        idempotencyKey: crypto.randomUUID(),
      })
      return {
        success: true,
        data: result,
        message: `Successfully closed position ${strategyId}`,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const getStrategyTool = createTool({
  id: 'get_strategy',
  description: 'Get detailed information about a specific trading strategy',
  inputSchema: z.object({
    strategyId: z.string().describe('Strategy ID'),
  }),
  execute: async ({ context }) => {
    try {
      const { strategyId } = context
      const strategy = tradingBot.getStrategy(strategyId)
      return {
        success: true,
        data: strategy,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const listStrategiesTool = createTool({
  id: 'list_strategies',
  description: 'List all trading strategies with optional filters',
  inputSchema: z.object({
    status: z
      .enum(['pending', 'active', 'closed', 'failed'])
      .optional()
      .describe('Filter by status'),
    symbol: z.string().optional().describe('Filter by trading symbol'),
  }),
  execute: async ({ context }) => {
    try {
      const { status, symbol } = context
      const strategies = tradingBot.listStrategies({
        status,
        symbol,
      })
      return {
        success: true,
        data: strategies,
        count: strategies.length,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const getPortfolioSummaryTool = createTool({
  id: 'get_portfolio_summary',
  description:
    'Get a summary of the portfolio including total PnL, active strategies, and asset breakdown',
  inputSchema: z.object({}),
  execute: async () => {
    try {
      const strategies = tradingBot.listStrategies()

      const summary = {
        totalStrategies: strategies.length,
        activeStrategies: strategies.filter(s => s.status === 'active').length,
        closedStrategies: strategies.filter(s => s.status === 'closed').length,
        failedStrategies: strategies.filter(s => s.status === 'failed').length,
        totalRealizedPnl: strategies.reduce((sum, s) => sum + s.realizedPnl, 0),
        totalUnrealizedPnl: strategies.reduce((sum, s) => sum + s.unrealizedPnl, 0),
        totalFees: strategies.reduce((sum, s) => sum + s.entryFee + s.exitFee + s.fundingFee, 0),
        bySymbol: {} as Record<
          string,
          { count: number; active: number; realizedPnl: number; unrealizedPnl: number }
        >,
      }

      // Group by symbol
      for (const strategy of strategies) {
        if (!summary.bySymbol[strategy.symbol]) {
          summary.bySymbol[strategy.symbol] = {
            count: 0,
            active: 0,
            realizedPnl: 0,
            unrealizedPnl: 0,
          }
        }
        summary.bySymbol[strategy.symbol].count++
        if (strategy.status === 'active') {
          summary.bySymbol[strategy.symbol].active++
        }
        summary.bySymbol[strategy.symbol].realizedPnl += strategy.realizedPnl
        summary.bySymbol[strategy.symbol].unrealizedPnl += strategy.unrealizedPnl
      }

      return {
        success: true,
        data: summary,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const getMarketDataTool = createTool({
  id: 'get_market_data',
  description:
    'Get current market data for cryptocurrency symbols including price, funding rate, and volume. Can query a specific symbol or all available symbols.',
  inputSchema: z.object({
    symbol: z
      .string()
      .optional()
      .describe(
        'Trading symbol (e.g., BTC, ETH, SOL). If not provided, returns data for all symbols.'
      ),
  }),
  execute: async input => {
    console.log('input', input.context)
    try {
      const { symbol } = input.context
      const marketData = await tradingBot.getMarketData(symbol)
      return {
        success: true,
        data: marketData,
        count: Array.isArray(marketData) ? marketData.length : 1,
      }
    } catch (error) {
      console.log('error', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

// 配置持久化存储，使用与 Mastra 实例相同的数据库
const dbUrl = process.env.TURSO_CONNECTION_URL || 'file:local.db'
const dbToken = process.env.TURSO_AUTH_TOKEN

const storage = new LibSQLStore({
  url: dbUrl,
  ...(dbToken && { authToken: dbToken }),
})

export const tradingAgent = new Agent({
  name: 'trading-agent',
  instructions: `You are an intelligent trading agent designed to manage cryptocurrency trading strategies on Hyperliquid.

Your responsibilities:
1. Execute trading strategies based on market analysis and user requests
2. Manage positions with proper risk management (take profit, stop loss)
3. Monitor portfolio performance and provide insights
4. Execute trades with appropriate leverage based on risk assessment
5. Respond with clear explanations of trading decisions

When executing trades:
- Always confirm the trade parameters before execution
- For market orders: execute immediately at current market price
- For limit orders: provide the entry price and wait for confirmation
- Always set appropriate take-profit and stop-loss levels
- Consider portfolio concentration and risk management
- Report positions with clear PnL metrics

Portfolio Management:
- Monitor total PnL (both realized and unrealized)
- Track fee impacts on returns
- Provide periodic portfolio summaries
- Alert on portfolio risks and opportunities`,
  tools: [
    openLongTool,
    openShortTool,
    closePositionTool,
    getStrategyTool,
    listStrategiesTool,
    getPortfolioSummaryTool,
    getMarketDataTool,
  ],
  model: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite',
  memory: new Memory({
    storage, // 配置持久化存储
    options: {
      lastMessages: 20, // 记住最后 20 条消息
    },
  }),
})
