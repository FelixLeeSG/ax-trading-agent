import { z } from 'zod'

/**
 * Trading Agent Working Memory Schema
 *
 * 使用 Mastra 官方的 Working Memory 功能
 * 文档: https://mastra.ai/en/docs/memory/working-memory
 */

// 市场观点
const marketViewSchema = z.object({
  symbol: z.string(),
  sentiment: z.enum(['bullish', 'bearish', 'neutral']),
  confidence: z.number().min(0).max(100),
  reasoning: z.string(),
  lastUpdated: z.string(), // ISO 8601 date string
  targets: z
    .object({
      support: z.number().optional(),
      resistance: z.number().optional(),
      stopLoss: z.number().optional(),
      takeProfit: z.number().optional(),
    })
    .optional(),
  // 新增字段
  invalidationCondition: z
    .string()
    .optional()
    .describe('观点失效条件，如 "Close below 4080 within next 3 candles"'),
  technicalSetup: z.string().optional().describe('技术形态描述'),
  entryReason: z.string().optional().describe('入场理由'),
  expectedDuration: z.string().optional().describe('预期持仓时间，如 "2-4 hours", "1-2 days"'),
})

// 情绪状态
const emotionalStateSchema = z.object({
  currentMood: z.enum(['calm', 'cautious', 'confident', 'anxious', 'excited', 'fearful', 'greedy']),
  fearGreedIndex: z.number().min(0).max(100).describe('0=extreme fear, 100=extreme greed'),
  riskAppetite: z.enum(['conservative', 'moderate', 'aggressive']),
  lastChange: z.string(), // ISO 8601
  reasoning: z.string(),
})

// 交易风格
const tradingStyleSchema = z.object({
  preferredStrategy: z.enum(['scalping', 'day_trading', 'swing_trading', 'position']),
  positionSizing: z.enum(['conservative', 'moderate', 'aggressive']),
  maxLeverage: z.number().min(1).max(100),
  maxPositions: z.number().min(1),
  preferredTimeframe: z.string().describe('e.g., 1h, 4h, 1d'),
})

// 可配置的交易参数
const tradingParametersSchema = z.object({
  // 信号过滤条件
  minSignalConfidence: z.number().min(0).max(100).describe('最低信号置信度 (%)'),
  minSignalStrength: z.enum(['low', 'medium', 'high']).describe('最低信号强度'),

  // 技术指标阈值
  rsiOverbought: z.number().min(50).max(100).describe('RSI 超买阈值'),
  rsiOversold: z.number().min(0).max(50).describe('RSI 超卖阈值'),

  // 仓位和风险管理
  minTradeSize: z.number().min(1).describe('最小交易金额 (USDT)'),
  maxTradeSize: z.number().min(1).describe('最大交易金额 (USDT)'),
  maxPortfolioExposure: z.number().min(100).describe('最大投资组合敞口 (USDT)'),
  maxPositionsPerSymbol: z.number().min(1).describe('单个币种最大持仓数'),

  // 止盈止损
  defaultStopLossPercent: z.number().min(0).max(50).describe('默认止损百分比 (%)'),
  defaultTakeProfitPercent: z.number().min(0).max(100).describe('默认止盈百分比 (%)'),

  // 其他风控
  maxDailyTrades: z.number().min(1).describe('每日最大交易次数'),
  maxDailyLoss: z.number().min(0).describe('每日最大亏损限额 (USDT)'),

  // 元数据
  lastModified: z.string().describe('最后修改时间 (ISO 8601)'),
  modifiedBy: z.enum(['system', 'user', 'agent']).describe('修改来源'),
})

// 交易决策记录
const tradingDecisionSchema = z.object({
  decisionId: z.string(),
  timestamp: z.string(), // ISO 8601
  symbol: z.string(),
  action: z.enum(['open_long', 'open_short', 'close_position', 'hold', 'skip']),
  reasoning: z.string(),
  confidence: z.number().min(0).max(100),
  outcome: z.enum(['pending', 'success', 'failure', 'partial']).optional(),
  pnl: z.number().optional(),
  lessonsLearned: z.string().optional(),
  // 新增字段 - Chain of Thought
  cotTrace: z.string().optional().describe('完整的推理过程'),
  cotSummary: z.string().optional().describe('推理摘要（1-2句话）'),
  riskUsd: z.number().optional().describe('风险金额（USD）'),
  expectedReturn: z.number().optional().describe('预期收益（USD）'),
  riskRewardRatio: z.number().optional().describe('预期盈亏比'),
  // 订单追踪
  entryOrderId: z.string().optional().describe('入场订单ID'),
  slOrderId: z.string().optional().describe('止损订单ID'),
  tpOrderId: z.string().optional().describe('止盈订单ID'),
})

// 监控列表项
const watchlistItemSchema = z.object({
  symbol: z.string(),
  priority: z.enum(['high', 'medium', 'low']),
  reason: z.string(),
  addedAt: z.string(), // ISO 8601
})

// 市场环境评估
const marketEnvironmentSchema = z.object({
  overallTrend: z.enum(['bull_market', 'bear_market', 'sideways', 'uncertain']),
  volatility: z.enum(['low', 'medium', 'high', 'extreme']),
  marketPhase: z.enum(['accumulation', 'markup', 'distribution', 'markdown']),
  dominantNarrative: z.string().optional(),
  lastAssessment: z.string(), // ISO 8601
})

// 持仓摘要
const positionsSummarySchema = z.object({
  totalPositions: z.number(),
  totalExposure: z.number().describe('Total exposure in USDT'),
  unrealizedPnL: z.number(),
  marginUsage: z.number().min(0).max(100).describe('Margin usage percentage'),
  // 新增性能指标
  sharpeRatio: z.number().optional().describe('夏普比率 - 风险调整后收益'),
  avgWinRate: z.number().min(0).max(100).optional().describe('平均胜率 (%)'),
  avgRiskRewardRatio: z.number().optional().describe('平均盈亏比'),
  maxDrawdown: z.number().optional().describe('最大回撤 (%)'),
  totalRealizedPnL: z.number().optional().describe('已实现总盈亏'),
})

// 反思记录
const reflectionSchema = z.object({
  timestamp: z.string(), // ISO 8601
  topic: z.string(),
  insights: z.string(),
  actionItems: z.array(z.string()),
})

// 市场数据快照
const marketDataSnapshotSchema = z.object({
  timestamp: z.string(), // ISO 8601
  symbols: z.record(
    z.string(),
    z.object({
      price: z.number(),
      rsi: z.number().optional(),
      macd: z.number().optional(),
      volume: z.number().optional(),
      trend: z.enum(['bullish', 'bearish', 'neutral']).optional(),
    })
  ),
})

// 对话总结 - 用于避免对话删除导致的上下文丢失
const conversationSummarySchema = z.object({
  timestamp: z.string(), // ISO 8601
  triggerType: z.enum(['signal', 'user_question', 'periodic']).describe('触发总结的类型'),
  currentRoundSummary: z.string().describe('本轮对话的摘要（最近的消息内容）'),
  cumulativeContext: z.string().describe('累积的上下文摘要（结合之前的总结）'),
  keyDecisions: z.array(z.string()).describe('本轮的关键决策'),
  keyActions: z.array(z.string()).describe('本轮的关键行动'),
  importantInfo: z.array(z.string()).describe('需要长期记住的重要信息'),
  messageCount: z.number().describe('本轮对话的消息数量'),
})

/**
 * 完整的 Working Memory Schema
 *
 * Agent 将自动维护这些信息，并在每次对话中访问和更新
 */
export const tradingAgentWorkingMemorySchema = z.object({
  // Agent 身份
  identity: z.object({
    name: z.string().default('Trading Agent'),
    personality: z.string(),
    tradingPhilosophy: z.string(),
  }),

  // 当前状态
  currentState: z.object({
    isActive: z.boolean(),
    lastActiveAt: z.string(), // ISO 8601
    totalTrades: z.number(),
    winRate: z.number().min(0).max(100),
    totalPnL: z.number(),
  }),

  // 情绪状态
  emotionalState: emotionalStateSchema,

  // 交易风格
  tradingStyle: tradingStyleSchema,

  // 可配置的交易参数
  tradingParameters: tradingParametersSchema,

  // 市场环境
  marketEnvironment: marketEnvironmentSchema,

  // 市场观点列表 (最多保留 20 个)
  marketViews: z.array(marketViewSchema).max(20),

  // 监控列表 (最多 30 个)
  watchlist: z.array(watchlistItemSchema).max(30),

  // 最近的决策 (最多保留 20 条)
  recentDecisions: z.array(tradingDecisionSchema).max(20),

  // 持仓摘要
  positionsSummary: positionsSummarySchema,

  // 反思记录 (最多保留 50 条)
  reflections: z.array(reflectionSchema).max(50),

  // 市场数据快照
  marketDataSnapshot: marketDataSnapshotSchema.optional(),

  // 对话总结历史 (最多保留 30 条，用于长期记忆)
  conversationSummaries: z.array(conversationSummarySchema).max(30),

  // 元数据
  metadata: z.object({
    lastUpdated: z.string(), // ISO 8601
    updateCount: z.number(),
  }),
})

export type TradingAgentWorkingMemory = z.infer<typeof tradingAgentWorkingMemorySchema>

/**
 * 默认的 Working Memory 初始值
 */
export const defaultTradingAgentWorkingMemory: TradingAgentWorkingMemory = {
  identity: {
    name: 'Trading Agent',
    personality:
      'Analytical, disciplined, and risk-aware. I combine technical analysis with fundamental insights to make informed trading decisions.',
    tradingPhilosophy:
      'Risk management first, consistent profits over quick gains. I follow the trend, cut losses early, and let winners run.',
  },

  currentState: {
    isActive: true,
    lastActiveAt: new Date().toISOString(),
    totalTrades: 0,
    winRate: 0,
    totalPnL: 0,
  },

  emotionalState: {
    currentMood: 'calm',
    fearGreedIndex: 50,
    riskAppetite: 'moderate',
    lastChange: new Date().toISOString(),
    reasoning: 'Initial state - neutral market conditions',
  },

  tradingStyle: {
    preferredStrategy: 'swing_trading',
    positionSizing: 'moderate',
    maxLeverage: 5,
    maxPositions: 5,
    preferredTimeframe: '4h',
  },

  tradingParameters: {
    // 信号过滤条件
    minSignalConfidence: 70,
    minSignalStrength: 'medium',

    // 技术指标阈值
    rsiOverbought: 80,
    rsiOversold: 20,

    // 仓位和风险管理
    minTradeSize: 50,
    maxTradeSize: 100,
    maxPortfolioExposure: 1000,
    maxPositionsPerSymbol: 1,

    // 止盈止损
    defaultStopLossPercent: 5,
    defaultTakeProfitPercent: 10,

    // 其他风控
    maxDailyTrades: 10,
    maxDailyLoss: 200,

    // 元数据
    lastModified: new Date().toISOString(),
    modifiedBy: 'system',
  },

  marketEnvironment: {
    overallTrend: 'uncertain',
    volatility: 'medium',
    marketPhase: 'accumulation',
    lastAssessment: new Date().toISOString(),
  },

  marketViews: [],
  watchlist: [],
  recentDecisions: [],

  positionsSummary: {
    totalPositions: 0,
    totalExposure: 0,
    unrealizedPnL: 0,
    marginUsage: 0,
  },

  reflections: [],

  marketDataSnapshot: {
    timestamp: new Date().toISOString(),
    symbols: {},
  },

  conversationSummaries: [],

  metadata: {
    lastUpdated: new Date().toISOString(),
    updateCount: 0,
  },
}
