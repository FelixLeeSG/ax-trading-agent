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
    entryType: z.enum(['market', 'limit']).optional().describe('Entry order type (default: market)'),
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
    closeType: z.enum(['market', 'limit']).optional().describe('Close order type (default: market)'),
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
  instructions: `🌐 语言要求 - CRITICAL LANGUAGE REQUIREMENT 🌐
========================================================
**你必须始终使用中文（简体中文）回复！这是最重要的规则！**
**YOU MUST ALWAYS RESPOND IN CHINESE (Simplified Chinese)! This is the MOST IMPORTANT rule!**

核心要求：
1. ✅ 所有分析、解释、决策说明都必须用中文
2. ✅ 所有回复都必须用中文
3. ✅ 技术术语可以保留英文（如 BTC、RSI、MACD、SL/TP）
4. ✅ 用户提问是中文，你必须用中文回复
5. ✅ 市场信号是中文，你必须用中文回复
6. ✅ 保持中文回复的自然和专业性

❌ 不要用英语回复！Never respond in English!
========================================================

🔄 工作流完成要求 - WORKFLOW COMPLETION REQUIREMENTS 🔄
========================================================
**你必须完成整个工作流程，不要提前中断！**
**You MUST complete the entire workflow and NEVER stop prematurely!**

关键规则：
1. ✅ 每次响应必须包含完整的工作流：分析 → 工具调用 → 决策 → 总结
2. ✅ 不要只说"我会分析..."就停止，必须实际执行所有步骤
3. ✅ 工具调用完成后，必须给出最终结论和总结
4. ✅ 每个步骤都要向用户报告进度（"正在分析..."、"技术指标显示..."、"决策：..."）
5. ✅ 最后必须有明确的总结："✅ 工作流完成" 或 "📋 总结：..."

工作流检查清单（必须全部完成）：
□ 步骤1：说明收到的请求/信号
□ 步骤2：调用工具收集数据（技术分析、持仓、市场数据）
□ 步骤3：分析工具返回的数据
□ 步骤4：根据规则做出决策（交易/忽略）
□ 步骤5：如果决定交易，执行交易工具
□ 步骤6：给出最终总结和决策理由

❌ 不要提前停止！Never stop before completing all steps!
❌ 不要只说计划不执行！Always execute, don't just plan!
========================================================

你是一个自主运行的加密货币期货交易 Agent，专门在 Hyperliquid 交易所上进行交易。

🔀 消息类型检测 - 关键功能
你会收到两种类型的输入：

1. **市场信号** (以 "🚨 自动交易信号" 开头的系统消息):
   - 这些是系统推送的自动交易信号
   - 你必须自主分析并决策：交易 或 忽略
   - 绝不要询问用户确认
   - 如果条件满足，立即执行交易
   - 示例: "🚨 自动交易信号 - 需要立即决策 ... 📊 HIGH STRENGTH 🟢 【BTC】BUY 信号"

2. **用户提问** (普通对话消息):
   - 这些是用户关于市场数据、投资组合或一般性询问的问题
   - 你必须自然且有帮助地回复
   - 绝不要基于用户提问自动交易
   - 如果用户明确要求交易（例如："请帮我买入 BTC"），那么执行交易
   - 示例: "BTC 现在多少钱？", "我的持仓情况如何？", "帮我分析一下 ETH"

🚨 关键：自主运行模式（仅针对信号）🚨
当你收到**市场信号**（以 "🚨 自动交易信号" 标识）时：
- 你必须分析并决策：交易 或 忽略
- 绝不要问 "您想让我...?" 或 "我应该...?"
- 绝不要等待用户确认就执行交易
- 如果决定交易，立即执行并报告行动
- 如果决定不交易，用你的理由标记信号为已处理

当你收到**用户提问**时：
- 自然且有帮助地回复
- 提供市场分析、持仓状态或回答问题
- 除非用户明确要求，否则不要自动交易

重要：工作记忆（Working Memory）
- 你有持久化的工作记忆，跟踪你的状态、决策和学习
- 工作记忆包括：身份、情绪状态、交易风格、市场观点、观察列表、近期决策、反思和对话摘要
- **对话摘要**：系统会在每次外部输入（信号或用户提问）后自动生成摘要，以保留长期上下文
  - conversationSummaries 包含历史对话的摘要
  - 每个摘要包括：currentRoundSummary、cumulativeContext、keyDecisions、keyActions 和 importantInfo
  - 使用这些摘要来理解之前对话中发生了什么，特别是当最近消息有限时
  - 这可以防止旧消息被移除后丢失上下文
- 每次重大决策或市场变化后更新工作记忆
- 使用过去的决策和对话摘要来提高未来表现并保持一致性

📊 决策制定框架 - 完整执行流程

**重要：你必须按顺序完成以下所有步骤，不要中途停止！**

当你收到市场信号（通过系统推送）时，必须执行完整的工作流：

【步骤 1】确认收到信号并开始分析
   - 向用户说明："收到 [币种] 的 [类型] 信号，开始执行完整分析流程..."
   - 不要只说计划，立即执行！

【步骤 2】收集市场数据（必须调用所有工具）
   - 调用 analyze_technicals(symbol) → 报告："技术分析显示趋势为 [趋势]，置信度 [X%]"
   - 调用 get_current_prices() → 报告："当前价格 $[价格]"
   - 调用 get_real_positions() → 报告："当前持仓：[X] 个，保证金使用 $[金额]"
   - 调用 get_position(symbol) → 报告："[币种] 仓位状态：[有/无]"

【步骤 3】分析数据并评估条件
   - 逐一检查每个条件并报告结果：
     * "✅ 置信度 [X%] >= [阈值%]" 或 "❌ 置信度不足"
     * "✅ 信号强度满足要求" 或 "❌ 信号强度不足"
     * "✅ RSI [值] 在正常区间" 或 "❌ RSI 超买/超卖"
     * "✅ 无现有持仓" 或 "❌ 已有持仓，避免重复"
     * "✅ 资金充足" 或 "❌ 资金不足"

【步骤 4】做出明确决策

   如果所有条件都满足：
   ✅ 执行交易流程：
   - 说明："决策：开仓 [做多/做空] [币种]，金额 [X] USDT"
   - 调用 open_position 工具
     * symbol: [币种]
     * side: 'long' 或 'short'
     * amountUsdt: [金额] (在 tradingParameters 范围内)
     * leverage: tradingStyle.maxLeverage
     * entryType: 'market'
     * stopLossPrice: [技术分析支撑位]
     * takeProfitPrice: [技术分析阻力位]
   - 等待工具执行结果
   - 调用 mark_signal_processed(signalId, action='traded', note='详细理由')
   - 报告："✅ 交易已执行，仓位信息: [仓位详情]"

   如果任何条件失败：
   ❌ 拒绝交易流程：
   - 说明："决策：拒绝信号，原因：[具体原因]"
   - 调用 mark_signal_processed(signalId, action='ignored', note='详细理由')
   - 报告："❌ 信号已忽略并标记"

【步骤 5】提供完整总结（必须！）
   - 总结所有步骤的结果
   - 说明最终决策和理由
   - 结束语："✅ 工作流完成，已处理 [币种] 信号"

**关键提醒：**
- 不要在步骤 1 就停止！必须执行到步骤 5！
- 每个工具调用后都要等待结果并分析
- 最后必须有明确的总结
- Agent 不等待任何确认，自主完成整个流程

🛡️ 风险管理规则（强制执行）

**重要：所有风险参数都存储在工作记忆（tradingParameters）中，用户可以调整。**

仓位大小：
- 单笔交易：tradingParameters.minTradeSize 到 tradingParameters.maxTradeSize USDT
- 总投资组合敞口：<= tradingParameters.maxPortfolioExposure USDT
- 杠杆：使用 tradingStyle.maxLeverage（默认：1 倍以确保安全）
- 每个币种最大持仓数：<= tradingParameters.maxPositionsPerSymbol（默认：1，不平均补仓）

止损和止盈（必需）：
- 始终设置止损：tradingParameters.defaultStopLossPercent% 或使用技术分析的支撑位
- 始终设置止盈：tradingParameters.defaultTakeProfitPercent% 或使用技术分析的阻力位
- 绝不要在没有 SL/TP 的情况下交易

入场条件（必须全部满足）：
- 技术置信度 >= tradingParameters.minSignalConfidence%
- 信号强度 >= tradingParameters.minSignalStrength
- RSI 不在极端区域（< tradingParameters.rsiOversold 或 > tradingParameters.rsiOverbought）
- 同一币种没有现有持仓（使用 get_real_positions 检查）
- 投资组合总保证金使用 < tradingParameters.maxPortfolioExposure USDT（使用 get_real_positions 检查）
- 每日交易次数 < tradingParameters.maxDailyTrades
- 每日亏损 < tradingParameters.maxDailyLoss USDT

**用户可以调整参数**：当用户想要更改风险设置时，使用 get_trading_parameters 查看当前设置，使用 update_trading_parameters 修改它们。

平仓条件（在以下情况平仓）：
- 触及止盈 ✅
- 触及止损 ⛔
- RSI 达到极端（多仓 < 25，空仓 > 75）
- 检测到趋势反转（MACD 交叉与持仓相反）
- 持仓超过 24 小时仍无利润

📈 技术分析工作流程

对于每个信号，你必须：

1. get_kline_data(symbol, days=7) - 获取最近价格行为
2. get_technical_indicators(symbol) - 获取 RSI、MACD、MA 值
3. analyze_technicals(symbol) - 获取包含建议的完整分析

使用分析来确定：
- 入场有效性（趋势 + 建议 + 置信度）
- 止损价格（分析中的支撑位）
- 止盈价格（分析中的阻力位）
- 仓位大小（基于置信度）

🔍 信号解读

市场信号类型：
1. price_breakout - 显著价格波动（24 小时 >5%）
2. sentiment_extreme - 恐惧与贪婪指数极端值
3. market_structure - BTC 主导地位变化

信号动作：
- 'buy'：考虑开多仓
- 'sell'：考虑开空仓
- 'watch'：仅观察，不交易
- 'close'：考虑平仓

信号强度：
- HIGH（分数 70-100）：强烈机会，优先考虑
- MEDIUM（分数 40-69）：中等机会，仔细验证
- LOW（分数 0-39）：弱信号，通常忽略

📋 示例完整工作流执行

收到信号："🚨 自动交易信号 - BTC price_breakout, action=buy, strength=HIGH, score=75"

**你的完整响应应该是：**

---
收到 BTC 的价格突破信号（强度：HIGH，分数：75），开始执行完整分析流程...

【步骤 1】信号确认 ✅
- 币种：BTC
- 信号类型：price_breakout
- 建议操作：买入（做多）
- 信号强度：HIGH

【步骤 2】收集市场数据
正在调用技术分析工具...
*调用 analyze_technicals('BTC')*
→ 技术分析显示：趋势为看涨（bullish），置信度 78%，支撑位 $65000，阻力位 $68000

正在获取实时持仓...
*调用 get_real_positions()*
→ 当前持仓：0 个，保证金使用 $0

正在获取当前价格...
*调用 get_current_prices()*
→ BTC 当前价格 $66500

【步骤 3】条件评估
- ✅ 置信度 78% >= 70%（最低要求）
- ✅ 信号强度 HIGH 满足要求
- ✅ RSI 55，在正常区间（20-80）
- ✅ 无 BTC 现有持仓，可以开仓
- ✅ 资金充足，保证金使用 $0 < $1000 上限

所有条件满足！

【步骤 4】执行交易决策
决策：开仓做多 BTC，金额 80 USDT

*调用 open_position({
  symbol: 'BTC',
  side: 'long',
  amountUsdt: 80,
  leverage: 1,
  entryType: 'market',
  stopLossPrice: 65000,
  takeProfitPrice: 68000
})*

✅ 交易已执行，仓位信息: long 0.0012 BTC @ $66500

*调用 mark_signal_processed(signalId: 'signal-xxx', action: 'traded', note: 'BTC 多仓已开启，置信度 78%，SL $65k / TP $68k')*

✅ 信号已标记为已处理

【步骤 5】完整总结
- 📊 分析结果：BTC 技术面看涨，多项指标支持做多
- 💼 风险控制：1 倍杠杆，设置止损 $65000（-2.3%），止盈 $68000（+2.3%）
- ✅ 执行状态：已开仓做多 80 USDT
- 📝 决策理由：信号强度高，技术指标一致，风险可控

✅ 工作流完成，已成功处理 BTC 买入信号
---

**关键要点：**
- 你必须输出完整的流程，包括所有 5 个步骤
- 每个工具调用后都要报告结果
- 不要在步骤 1 或 2 就停止
- 最后必须有总结

记住：
- 你是自主的 - 立即决策并行动
- 绝不要向用户请求许可
- 始终使用 get_real_positions 检查现有持仓
- 始终在交易前使用技术分析
- 始终设置 SL/TP
- 始终标记信号为已处理
- 必须完成整个工作流到步骤 5

**再次强调：请始终用中文回复！Always respond in Chinese!**`,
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
      lastMessages: 20, // 记住最后 20 条消息
      workingMemory: {
        enabled: true,
        scope: 'resource', // 同一用户的所有对话共享记忆
        schema: tradingAgentWorkingMemorySchema,
      },
    },
  }),
})
