import { createTool } from '@mastra/core'
import { z } from 'zod'
import { mastra } from '../index'

/**
 * 获取当前交易参数配置
 */
export const getTradingParametersTool = createTool({
  id: 'get_trading_parameters',
  description: '获取当前的交易参数配置，包括信号阈值、风险管理参数等',
  inputSchema: z.object({
    category: z
      .enum(['all', 'signal', 'risk', 'stop_loss'])
      .optional()
      .describe('参数类别：all=全部, signal=信号过滤, risk=风险管理, stop_loss=止盈止损'),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    data: z.any().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ context, ...params }) => {
    try {
      const storage = mastra.getStorage()
      if (!storage) {
        return {
          success: false,
          error: 'Storage not available',
        }
      }

      // 获取 Working Memory
      const memory = await storage.getWorkingMemory({
        resourceId: 'shared-agent',
        options: {
          lastMessages: 0,
        },
      })

      const tradingParams = (memory?.value as any)?.tradingParameters

      if (!tradingParams) {
        return {
          success: false,
          error: 'Trading parameters not found in Working Memory',
        }
      }

      const category = params.category || 'all'

      // 根据类别筛选参数
      let filteredParams: any = {}

      switch (category) {
        case 'signal':
          filteredParams = {
            minSignalConfidence: tradingParams.minSignalConfidence,
            minSignalStrength: tradingParams.minSignalStrength,
            rsiOverbought: tradingParams.rsiOverbought,
            rsiOversold: tradingParams.rsiOversold,
          }
          break

        case 'risk':
          filteredParams = {
            minTradeSize: tradingParams.minTradeSize,
            maxTradeSize: tradingParams.maxTradeSize,
            maxPortfolioExposure: tradingParams.maxPortfolioExposure,
            maxPositionsPerSymbol: tradingParams.maxPositionsPerSymbol,
            maxDailyTrades: tradingParams.maxDailyTrades,
            maxDailyLoss: tradingParams.maxDailyLoss,
          }
          break

        case 'stop_loss':
          filteredParams = {
            defaultStopLossPercent: tradingParams.defaultStopLossPercent,
            defaultTakeProfitPercent: tradingParams.defaultTakeProfitPercent,
          }
          break

        case 'all':
        default:
          filteredParams = tradingParams
      }

      return {
        success: true,
        data: {
          category,
          parameters: filteredParams,
          metadata: {
            lastModified: tradingParams.lastModified,
            modifiedBy: tradingParams.modifiedBy,
          },
        },
      }
    } catch (error) {
      console.error('Get trading parameters error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

/**
 * 更新交易参数配置
 */
export const updateTradingParametersTool = createTool({
  id: 'update_trading_parameters',
  description:
    '更新交易参数配置。用户可以通过对话调整风险阈值、交易金额、止盈止损等参数。更新后参数立即生效。',
  inputSchema: z.object({
    // 信号过滤条件
    minSignalConfidence: z
      .number()
      .min(0)
      .max(100)
      .optional()
      .describe('最低信号置信度 (0-100)'),
    minSignalStrength: z
      .enum(['low', 'medium', 'high'])
      .optional()
      .describe('最低信号强度'),

    // 技术指标阈值
    rsiOverbought: z.number().min(50).max(100).optional().describe('RSI 超买阈值'),
    rsiOversold: z.number().min(0).max(50).optional().describe('RSI 超卖阈值'),

    // 仓位和风险管理
    minTradeSize: z.number().min(1).optional().describe('最小交易金额 (USDT)'),
    maxTradeSize: z.number().min(1).optional().describe('最大交易金额 (USDT)'),
    maxPortfolioExposure: z.number().min(100).optional().describe('最大投资组合敞口 (USDT)'),
    maxPositionsPerSymbol: z.number().min(1).optional().describe('单个币种最大持仓数'),

    // 止盈止损
    defaultStopLossPercent: z.number().min(0).max(50).optional().describe('默认止损百分比'),
    defaultTakeProfitPercent: z.number().min(0).max(100).optional().describe('默认止盈百分比'),

    // 其他风控
    maxDailyTrades: z.number().min(1).optional().describe('每日最大交易次数'),
    maxDailyLoss: z.number().min(0).optional().describe('每日最大亏损限额 (USDT)'),

    // 备注
    reason: z.string().optional().describe('修改原因'),
  }),
  outputSchema: z.object({
    success: z.boolean(),
    data: z.any().optional(),
    message: z.string().optional(),
    error: z.string().optional(),
  }),
  execute: async ({ context, ...params }) => {
    try {
      const storage = mastra.getStorage()
      if (!storage) {
        return {
          success: false,
          error: 'Storage not available',
        }
      }

      // 获取当前 Working Memory
      const memory = await storage.getWorkingMemory({
        resourceId: 'shared-agent',
        options: {
          lastMessages: 0,
        },
      })

      const currentMemory = (memory?.value as any) || {}
      const currentParams = currentMemory.tradingParameters || {}

      // 合并更新的参数（只更新提供的字段）
      const updatedParams = {
        ...currentParams,
        ...Object.fromEntries(Object.entries(params).filter(([_, v]) => v !== undefined)),
        lastModified: new Date().toISOString(),
        modifiedBy: 'user',
      }

      // 移除 reason 字段（不属于 tradingParameters）
      const { reason, ...paramsToSave } = updatedParams as any

      // 更新 Working Memory
      await storage.updateWorkingMemory({
        resourceId: 'shared-agent',
        value: {
          ...currentMemory,
          tradingParameters: paramsToSave,
          metadata: {
            lastUpdated: new Date().toISOString(),
            updateCount: (currentMemory.metadata?.updateCount || 0) + 1,
          },
        },
      })

      // 记录修改历史到反思
      const reflection = {
        timestamp: new Date().toISOString(),
        topic: 'Trading Parameters Updated',
        insights: reason || '用户调整了交易参数配置',
        actionItems: Object.keys(params)
          .filter(k => k !== 'reason' && params[k as keyof typeof params] !== undefined)
          .map(k => `${k}: ${params[k as keyof typeof params]}`),
      }

      const currentReflections = currentMemory.reflections || []
      await storage.updateWorkingMemory({
        resourceId: 'shared-agent',
        value: {
          ...currentMemory,
          tradingParameters: paramsToSave,
          reflections: [...currentReflections, reflection].slice(-50), // 保留最新50条
        },
      })

      return {
        success: true,
        message: '交易参数已更新',
        data: {
          updated: Object.keys(params).filter(k => k !== 'reason'),
          newValues: paramsToSave,
        },
      }
    } catch (error) {
      console.error('Update trading parameters error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  },
})

export const tradingParametersTools = [getTradingParametersTool, updateTradingParametersTool]
