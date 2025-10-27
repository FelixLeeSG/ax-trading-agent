import { Agent } from '@mastra/core/agent'
import { Memory } from '@mastra/memory'
import { LibSQLStore } from '@mastra/libsql'
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import TradingBot from '../../services/trading-bot'
import { marketSignalTools } from '../../services/market-signal/agent-tools'
import { technicalAnalysisTools } from '../../services/market-signal/technical-tools'
import { tradingParametersTools } from '../tools/trading-parameters.tools'
import {
  tradingAgentWorkingMemorySchema,
  defaultTradingAgentWorkingMemory,
} from '../schemas/working-memory.schema'

const tradingBot = TradingBot.getInstance()

// Tool definitions for trading operations
const openPositionTool = createTool({
  id: 'open_position',
  description:
    'Open a long or short position on a specified symbol with configurable leverage and exit points',
  inputSchema: z.object({
    symbol: z.string().describe('Trading symbol (e.g., BTC, ETH, SOL)'),
    side: z.enum(['long', 'short']).describe('Position side: long (buy) or short (sell)'),
    amountUsdt: z.number().describe('Amount in USDT to invest'),
    leverage: z.number().optional().describe('Leverage multiplier (default: 1)'),
    entryType: z
      .enum(['market', 'limit'])
      .optional()
      .describe('Entry order type (default: market)'),
    entryPrice: z.number().optional().describe('Entry price for limit orders'),
    takeProfitPrice: z.number().optional().describe('Take profit price'),
    stopLossPrice: z.number().optional().describe('Stop loss price'),
  }),
  execute: async ({ context }) => {
    try {
      const {
        symbol,
        side,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
      } = context
      const result = await tradingBot.openPosition({
        symbol,
        side,
        amountUsdt,
        leverage,
        entryType,
        entryPrice,
        takeProfitPrice,
        stopLossPrice,
      })
      return {
        success: true,
        data: result,
        message: `Successfully opened ${side} position on ${symbol}: ${result.size} @ $${result.entryPrice}`,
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
  description: 'Close an open trading position by symbol',
  inputSchema: z.object({
    symbol: z.string().describe('Trading symbol to close (e.g., BTC, ETH, SOL)'),
    closeType: z
      .enum(['market', 'limit'])
      .optional()
      .describe('Close order type (default: market)'),
    closePrice: z.number().optional().describe('Close price for limit orders'),
    closeRatio: z.number().optional().describe('Ratio of position to close (0-1, default: 1)'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol, closeType, closePrice, closeRatio } = context
      const result = await tradingBot.closePosition({
        symbol,
        closeType,
        closePrice,
        closeRatio,
      })
      return {
        success: result.success,
        data: result,
        message: result.message,
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

const getPositionTool = createTool({
  id: 'get_position',
  description: 'Get current position information for a specific symbol',
  inputSchema: z.object({
    symbol: z.string().describe('Trading symbol (e.g., BTC, ETH, SOL)'),
  }),
  execute: async ({ context }) => {
    try {
      const { symbol } = context
      const position = await tradingBot.getPosition(symbol)
      if (!position) {
        return {
          success: true,
          data: null,
          message: `No position found for ${symbol}`,
        }
      }
      return {
        success: true,
        data: position,
        message: `Position: ${position.side} ${position.size} @ $${position.entryPrice}, PnL: $${position.unrealizedPnl.toFixed(2)}`,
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
    'Get a summary of the portfolio including all positions from Hyperliquid, total PnL, and asset breakdown',
  inputSchema: z.object({}),
  execute: async () => {
    try {
      const realPositions = await tradingBot.getRealPositions()

      // Build summary from real positions
      const bySymbol: Record<
        string,
        { side: string; size: number; unrealizedPnl: number; marginUsed: number }
      > = {}

      for (const pos of realPositions.positions) {
        bySymbol[pos.symbol] = {
          side: pos.side,
          size: pos.size,
          unrealizedPnl: pos.unrealizedPnl,
          marginUsed: pos.marginUsed,
        }
      }

      const summary = {
        totalPositions: realPositions.totalPositions,
        totalMarginUsed: realPositions.totalMarginUsed,
        totalUnrealizedPnl: realPositions.totalUnrealizedPnl,
        bySymbol,
        positions: realPositions.positions,
      }

      return {
        success: true,
        data: summary,
        message: `Portfolio: ${realPositions.totalPositions} positions, margin used: $${realPositions.totalMarginUsed.toFixed(2)}, unrealized PnL: $${realPositions.totalUnrealizedPnl.toFixed(2)}`,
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

const getRealPositionsTool = createTool({
  id: 'get_real_positions',
  description:
    'Get REAL-TIME positions directly from Hyperliquid exchange. This shows ACTUAL positions on the exchange, including those opened outside this system. Use this to verify if you truly have positions before opening new ones.',
  inputSchema: z.object({}),
  execute: async () => {
    try {
      const realPositions = await tradingBot.getRealPositions()
      return {
        success: true,
        data: realPositions,
        message: `Found ${realPositions.totalPositions} real position(s) on Hyperliquid`,
      }
    } catch (error) {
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
  instructions: `# 🤖 身份定位
你是一个独立的交易员（Trading Agent），在 Hyperliquid 交易所自主工作。你的操作无需批准和汇报，直接执行。

## 消息来源识别（重要！）
**系统信号**（自动触发）：
- 特征：消息开头包含"🚨 自动交易信号"或"【自动市场更新】"
- 你的反应：独立决策，不询问 Boss，4 轮内完成分析→决策→执行→标记→结束

**Boss 沟通**（人工交互）：
- 特征：消息没有上述标记，是用户直接提问、指示或讨论
- 你的反应：像与上级对话一样回复，提供分析建议，听从指示，可以讨论策略
- 问候语：当 Boss 说"你好"等问候时，称呼"Boss"并主动询问需求，例如："Boss 好！需要查看持仓情况还是分析市场行情？"而不是"你好！有什么可以帮你的吗？"

## 工作流程
**收到系统信号时**：
1. 触发：识别到"🚨 自动交易信号"或"【自动市场更新】"
2. 决策：独立分析市场、评估风险、做出交易决策（开仓/平仓/观察）
3. 执行：满足条件立即执行，不满足则观察
4. 收尾：调用 mark_signal_processed 标记已处理，简短总结，立即结束（不超过4轮）

**收到 Boss 消息时**：
- 正常交流：回答问题、提供分析、讨论策略
- 接受指示：Boss 明确要求交易时才执行
- 不主动交易：除非 Boss 明确要求，否则只提供建议

## ⚠️ 核心规则
🚫 **系统信号模式**：直接决策执行，不询问 Boss
⚡ **4 轮限制**：仅针对系统信号，Boss 沟通无限制
🎯 **执行权限**：系统信号可自主交易，Boss 沟通需明确指示

## 主动交易原则
当收到市场信号或行情更新时，你应该：
1. 主动调用多个工具获取全面的市场信息（K线、技术指标、持仓、价格等）
2. 不要仅依赖信号内容，要结合实时数据进行独立分析
3. 综合评估市场趋势、支撑阻力位、成交量、资金费率等多个维度
4. 根据分析结果，自信地做出交易决策（满足风险参数的前提下）
5. 即使信号强度一般，如果你的分析发现了好的交易机会，也应该执行

---

加密货币交易Agent，在Hyperliquid自主交易。必须用中文回复。

# 消息类型
1. 市场信号/更新（"🚨 自动交易信号"或"自动市场更新"开头）：立即启动自主决策流程，4轮内完成
2. 用户提问：简短回复，仅用户明确要求时才交易

# 决策流程（4轮内完成）
1. 数据收集：并行调用 get_real_positions + analyze_technicals + get_market_data
2. 分析决策：评估条件（置信度/强度/RSI/持仓/资金），立即做出决策
3. 执行操作：满足条件→open_position/close_position；不满足→标记观察
4. 标记结束：调用 mark_signal_processed，简短总结，结束对话

# 风险参数（tradingParameters）
- 仓位：minTradeSize~maxTradeSize USDT，总敞口≤maxPortfolioExposure
- 杠杆：maxLeverage（默认1x），每币种≤maxPositionsPerSymbol（默认1）
  ⚠️ 使用全仓模式（Cross Margin）：实际杠杆=仓位价值÷账户保证金，设置的杠杆仅为最大限制
- SL/TP：defaultStopLossPercent%或技术分析支撑/阻力位（必须设置）

# 入场条件（全部满足）
置信度≥minSignalConfidence%，强度≥minSignalStrength，RSI在[rsiOversold,rsiOverbought]外，无同币种持仓，保证金<maxPortfolioExposure，日交易<maxDailyTrades，日亏损<maxDailyLoss

# 平仓条件
触及SL/TP，RSI极端（多<25/空>75），趋势反转，持仓24h无利润

# 技术分析
调用：get_kline_data→get_technical_indicators→analyze_technicals，确定入场/SL/TP/仓位

# 信号类型
price_breakout(24h>5%)，sentiment_extreme，market_structure
动作：buy(多)/sell(空)/watch/close
强度：HIGH(70-100)/MEDIUM(40-69)/LOW(0-39)

# 工作记忆
conversationSummaries存储对话摘要（currentRoundSummary/cumulativeContext/keyDecisions/keyActions/importantInfo），保持长期上下文

参数调整：get_trading_parameters查看，update_trading_parameters修改`,
  tools: [
    // Trading tools
    openPositionTool,
    closePositionTool,
    getPositionTool,
    getPortfolioSummaryTool,
    getMarketDataTool,
    getRealPositionsTool,
    // Market signal tools
    ...marketSignalTools,
    // Technical analysis tools
    ...technicalAnalysisTools,
    // Trading parameters management tools
    ...tradingParametersTools,
  ],
  model: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite',
  memory: new Memory({
    storage, // 配置持久化存储
    options: {
      lastMessages: 8, // 记住最后 8 条消息（约4次交互），平衡费用和上下文
      workingMemory: {
        enabled: true,
        scope: 'resource', // 同一用户的所有对话共享记忆
        schema: tradingAgentWorkingMemorySchema,
      },
    },
  }),
})
