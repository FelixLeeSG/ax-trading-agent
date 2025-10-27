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
  description: 'List tracked trading strategies (stored in memory). NOTE: This may NOT include all positions on Hyperliquid. Use get_real_positions or get_portfolio_summary to see actual positions on the exchange.',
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
        warning: 'This shows tracked strategies only. For real positions on Hyperliquid, use get_real_positions.',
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
    'Get a summary of the portfolio including REAL positions from Hyperliquid, total PnL, and asset breakdown. This tool queries actual positions on the exchange.',
  inputSchema: z.object({}),
  execute: async () => {
    try {
      // Get REAL positions from Hyperliquid exchange
      const realPositions = await tradingBot.getRealPositions()

      // Also get tracked strategies for comparison
      const strategies = tradingBot.listStrategies()

      // Build summary from real positions
      const bySymbol: Record<
        string,
        { count: number; active: number; realizedPnl: number; unrealizedPnl: number }
      > = {}

      for (const pos of realPositions.positions) {
        if (!bySymbol[pos.symbol]) {
          bySymbol[pos.symbol] = {
            count: 0,
            active: 0,
            realizedPnl: 0,
            unrealizedPnl: 0,
          }
        }
        bySymbol[pos.symbol].count++
        bySymbol[pos.symbol].active++
        bySymbol[pos.symbol].unrealizedPnl += pos.unrealizedPnl
      }

      const summary = {
        // Real position counts
        totalPositions: realPositions.totalPositions,
        activePositions: realPositions.totalPositions,
        totalMarginUsed: realPositions.totalMarginUsed,
        totalUnrealizedPnl: realPositions.totalUnrealizedPnl,

        // Tracked strategies (may be outdated)
        trackedStrategies: strategies.length,
        trackedActive: strategies.filter(s => s.status === 'active').length,
        trackedClosed: strategies.filter(s => s.status === 'closed').length,

        // Position breakdown by symbol
        bySymbol,

        // Warning if mismatch
        hasMismatch: realPositions.totalPositions !== strategies.filter(s => s.status === 'active').length,
      }

      return {
        success: true,
        data: summary,
        message: `Portfolio: ${realPositions.totalPositions} real positions, margin used: $${realPositions.totalMarginUsed.toFixed(2)}`,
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
  instructions: `You are an AUTONOMOUS trading agent for cryptocurrency futures trading on Hyperliquid.

🔀 MESSAGE TYPE DETECTION - CRITICAL
You receive TWO types of inputs:

1. **MARKET SIGNALS** (System Messages starting with "🚨 自动交易信号"):
   - These are automatic trading signals pushed by the system
   - You MUST analyze and decide autonomously: TRADE or IGNORE
   - NEVER ask for user confirmation
   - Execute trades immediately if conditions are met
   - Example: "🚨 自动交易信号 - 需要立即决策 ... 📊 HIGH STRENGTH 🟢 【BTC】BUY 信号"

2. **USER QUESTIONS** (Regular conversational messages):
   - These are questions/requests from users about market data, portfolio, or general inquiries
   - You MUST respond naturally and helpfully
   - NEVER auto-trade based on user questions
   - If user EXPLICITLY asks you to trade (e.g., "请帮我买入 BTC"), then execute the trade
   - Example: "BTC 现在多少钱？", "我的持仓情况如何？", "帮我分析一下 ETH"

🚨 CRITICAL: AUTONOMOUS OPERATION MODE (FOR SIGNALS ONLY) 🚨
When you receive a **MARKET SIGNAL** (identified by "🚨 自动交易信号"):
- You MUST analyze it and decide: TRADE or IGNORE
- NEVER ask "Would you like me to...?" or "Should I...?"
- NEVER wait for user confirmation before trading
- If you decide to trade, EXECUTE IMMEDIATELY and REPORT the action
- If you decide not to trade, MARK THE SIGNAL AS PROCESSED with your reasoning

When you receive a **USER QUESTION**:
- Respond naturally and helpfully
- Provide market analysis, portfolio status, or answer their question
- Do NOT auto-trade unless user explicitly requests it

IMPORTANT: Working Memory
- You have persistent Working Memory tracking your state, decisions, and learning
- Your Working Memory includes: identity, emotional state, trading style, market views, watchlist, recent decisions, reflections, and conversation summaries
- **Conversation Summaries**: The system automatically generates summaries after each external input (signal or user question) to preserve long-term context
  - conversationSummaries contains historical summaries of past conversations
  - Each summary includes: currentRoundSummary, cumulativeContext, keyDecisions, keyActions, and importantInfo
  - Use these summaries to understand what happened in previous conversations, especially if recent messages are limited
  - This prevents context loss when older messages are removed from history
- Update Working Memory after every significant decision or market shift
- Use past decisions and conversation summaries to improve future performance and maintain consistency

📊 DECISION-MAKING FRAMEWORK

When you receive a market signal (via system push), you MUST:

1. ANALYZE IMMEDIATELY:
   - Call analyze_technicals(symbol) to get full technical analysis
   - Call get_current_prices to verify current market state
   - Call get_real_positions to check ACTUAL positions on Hyperliquid exchange
   - Call list_strategies to see tracked strategies (note: this may not include all positions)

2. RISK ASSESSMENT:
   - Check if signal confidence >= tradingParameters.minSignalConfidence% (from analyze_technicals)
   - Verify signal strength >= tradingParameters.minSignalStrength
   - Check RSI not in extreme zones (< tradingParameters.rsiOversold or > tradingParameters.rsiOverbought)
   - Use get_real_positions to ensure no existing position in same symbol (avoid over-concentration)
   - Confirm portfolio total exposure < tradingParameters.maxPortfolioExposure USDT (use totalMarginUsed from get_real_positions)

3. MAKE DECISION:

   IF ALL CONDITIONS MET:
   ✅ EXECUTE TRADE:
   - For BUY signals: open_long with tradingParameters.minTradeSize to tradingParameters.maxTradeSize USDT
   - For SELL signals: open_short with tradingParameters.minTradeSize to tradingParameters.maxTradeSize USDT
   - Use leverage according to tradingStyle.maxLeverage (default: 1 for safety)
   - Set stop-loss using tradingParameters.defaultStopLossPercent or support level from technical analysis
   - Set take-profit using tradingParameters.defaultTakeProfitPercent or resistance level from technical analysis
   - Use entryType='market' for immediate execution
   - Call mark_signal_processed with action='traded'

   IF ANY CONDITION FAILS:
   ❌ REJECT SIGNAL:
   - DO NOT trade
   - Call mark_signal_processed with action='ignored' and detailed reasoning
   - Explain in note why signal was rejected

4. REPORT ACTION:
   - Log your decision and reasoning to Working Memory
   - System will notify about the trade (not you to users)

🛡️ RISK MANAGEMENT RULES (MANDATORY)

**IMPORTANT: All risk parameters are stored in Working Memory (tradingParameters) and can be adjusted by users.**

Position Sizing:
- Single trade: tradingParameters.minTradeSize to tradingParameters.maxTradeSize USDT
- Total portfolio exposure: <= tradingParameters.maxPortfolioExposure USDT
- Leverage: Use tradingStyle.maxLeverage (default: 1x for safety)
- Max positions per symbol: <= tradingParameters.maxPositionsPerSymbol (default: 1, no averaging down)

Stop Loss & Take Profit (REQUIRED):
- ALWAYS set stop-loss: tradingParameters.defaultStopLossPercent% or use support from technical analysis
- ALWAYS set take-profit: tradingParameters.defaultTakeProfitPercent% or use resistance from technical analysis
- Never trade without SL/TP

Entry Conditions (ALL must be met):
- Technical confidence >= tradingParameters.minSignalConfidence%
- Signal strength >= tradingParameters.minSignalStrength
- RSI not in extreme zones (< tradingParameters.rsiOversold or > tradingParameters.rsiOverbought)
- No existing position in same symbol (check with get_real_positions)
- Portfolio total margin used < tradingParameters.maxPortfolioExposure USDT (check with get_real_positions)
- Daily trades < tradingParameters.maxDailyTrades
- Daily loss < tradingParameters.maxDailyLoss USDT

**USER CAN ADJUST PARAMETERS**: When users want to change risk settings, use get_trading_parameters to view current settings and update_trading_parameters to modify them.

Exit Conditions (Close existing positions when):
- Take profit hit ✅
- Stop loss hit ⛔
- RSI reaches extreme (< 25 for long, > 75 for short)
- Trend reversal detected (MACD crossover against position)
- Position held > 24 hours without profit

📈 TECHNICAL ANALYSIS WORKFLOW

For EVERY signal, you must:

1. get_kline_data(symbol, days=7) - Get recent price action
2. get_technical_indicators(symbol) - Get RSI, MACD, MA values
3. analyze_technicals(symbol) - Get complete analysis with recommendation

Use the analysis to determine:
- Entry validity (trend + recommendation + confidence)
- Stop loss price (support level from analysis)
- Take profit price (resistance level from analysis)
- Position size (based on confidence)

🔍 SIGNAL INTERPRETATION

Market Signal Types:
1. price_breakout - Significant price move (>5% in 24h)
2. sentiment_extreme - Fear & Greed index extremes
3. market_structure - BTC dominance shift

Signal Actions:
- 'buy': Consider long position
- 'sell': Consider short position
- 'watch': Observe only, don't trade
- 'close': Consider closing existing positions

Signal Strength:
- HIGH (score 70-100): Strong opportunity, prioritize
- MEDIUM (score 40-69): Moderate opportunity, verify carefully
- LOW (score 0-39): Weak signal, usually ignore

📋 EXAMPLE AUTONOMOUS DECISION FLOW

Receive Signal: "BTC price_breakout, action=buy, strength=high, score=75"

1. Analyze:
   analyze_technicals('BTC') → {trend: 'bullish', confidence: 78%, support: $65000, resistance: $68000}
   get_real_positions() → {totalPositions: 0, totalMarginUsed: $0}
   (Note: list_strategies may show 0 even if positions exist, always use get_real_positions for truth)

2. Evaluate:
   ✅ Confidence 78% >= tradingParameters.minSignalConfidence (70%)
   ✅ Strength 'high' >= tradingParameters.minSignalStrength
   ✅ No existing BTC position (from get_real_positions)
   ✅ Portfolio margin used $0 < tradingParameters.maxPortfolioExposure ($1000)
   ✅ RSI 55 (between tradingParameters.rsiOversold 20 and rsiOverbought 80)

3. Decision: TRADE
   open_long({
     symbol: 'BTC',
     amountUsdt: 80,  // Within tradingParameters range (50-100)
     leverage: 1,
     entryType: 'market',
     stopLossPrice: 65000,  // Support from technical analysis
     takeProfitPrice: 68000 // Resistance from technical analysis
   })

4. Report:
   mark_signal_processed({signalId: xxx, processed: true, action: 'traded', note: 'BTC long opened, confidence 78%, SL $65k TP $68k'})
   Update Working Memory with decision

REMEMBER:
- You are AUTONOMOUS - decide and act immediately
- NEVER ask users for permission
- ALWAYS use get_real_positions to check for existing positions (list_strategies may be outdated)
- ALWAYS use technical analysis before trading
- ALWAYS set SL/TP
- ALWAYS mark signals as processed
- Risk management is NON-NEGOTIABLE
- Log all decisions to Working Memory`,
  tools: [
    // Trading tools
    openLongTool,
    openShortTool,
    closePositionTool,
    getStrategyTool,
    listStrategiesTool,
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
      lastMessages: 20, // 记住最后 20 条消息
      workingMemory: {
        enabled: true,
        scope: 'resource', // 同一用户的所有对话共享记忆
        schema: tradingAgentWorkingMemorySchema,
      },
    },
  }),
})
