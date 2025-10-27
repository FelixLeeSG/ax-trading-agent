import { db } from '../db'

export interface TradeRecord {
  id: string
  strategyId: string
  symbol: string
  side: 'long' | 'short'
  status: string
  entryPrice: number | null
  closePrice: number | null
  quantity: number | null
  leverage: number
  realizedPnl: number
  unrealizedPnl: number
  entryFee: number
  exitFee: number
  fundingFee: number
  createdAt: string
  closedAt: string | null
  duration: number | null // 持仓时长（分钟）
}

export interface TradeStatistics {
  totalTrades: number
  activeTrades: number
  closedTrades: number
  totalRealizedPnl: number
  totalUnrealizedPnl: number
  totalFees: number
  winRate: number // 胜率
  averagePnl: number
  profitableTrades: number
  losingTrades: number
}

export class TradeHistoryService {
  /**
   * 获取所有交易记录
   */
  async getAllTrades(params?: {
    limit?: number
    offset?: number
    symbol?: string
    status?: string
  }): Promise<TradeRecord[]> {
    const { limit = 50, offset = 0, symbol, status } = params || {}

    let query = `
      SELECT
        id,
        id as strategyId,
        symbol,
        CASE
          WHEN quantity > 0 THEN 'long'
          ELSE 'short'
        END as side,
        status,
        entry_price as entryPrice,
        avg_entry_price as closePrice,
        quantity,
        leverage,
        realized_pnl as realizedPnl,
        unrealized_pnl as unrealizedPnl,
        entry_fee as entryFee,
        exit_fee as exitFee,
        funding_fee as fundingFee,
        created_at as createdAt,
        closed_at as closedAt,
        CASE
          WHEN closed_at IS NOT NULL THEN
            CAST((julianday(closed_at) - julianday(created_at)) * 24 * 60 AS INTEGER)
          ELSE NULL
        END as duration
      FROM strategies
      WHERE 1=1
    `

    const params_arr: any[] = []

    if (symbol) {
      query += ` AND symbol = ?`
      params_arr.push(symbol)
    }

    if (status) {
      query += ` AND status = ?`
      params_arr.push(status)
    }

    query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`
    params_arr.push(limit, offset)

    try {
      const result = await db.execute({
        sql: query,
        args: params_arr,
      })

      return result.rows.map((row: any) => ({
        id: row.id,
        strategyId: row.strategyId,
        symbol: row.symbol,
        side: row.side,
        status: row.status,
        entryPrice: row.entryPrice,
        closePrice: row.closePrice,
        quantity: row.quantity,
        leverage: row.leverage,
        realizedPnl: row.realizedPnl || 0,
        unrealizedPnl: row.unrealizedPnl || 0,
        entryFee: row.entryFee || 0,
        exitFee: row.exitFee || 0,
        fundingFee: row.fundingFee || 0,
        createdAt: row.createdAt,
        closedAt: row.closedAt,
        duration: row.duration,
      }))
    } catch (error) {
      console.error('Failed to fetch trade history:', error)
      throw error
    }
  }

  /**
   * 获取交易统计数据
   */
  async getTradeStatistics(): Promise<TradeStatistics> {
    try {
      const statsResult = await db.execute(`
        SELECT
          COUNT(*) as totalTrades,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as activeTrades,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closedTrades,
          SUM(realized_pnl) as totalRealizedPnl,
          SUM(unrealized_pnl) as totalUnrealizedPnl,
          SUM(entry_fee + exit_fee + funding_fee) as totalFees,
          SUM(CASE WHEN status = 'closed' AND realized_pnl > 0 THEN 1 ELSE 0 END) as profitableTrades,
          SUM(CASE WHEN status = 'closed' AND realized_pnl < 0 THEN 1 ELSE 0 END) as losingTrades
        FROM strategies
      `)

      const stats = statsResult.rows[0] as any

      const totalTrades = Number(stats.totalTrades) || 0
      const activeTrades = Number(stats.activeTrades) || 0
      const closedTrades = Number(stats.closedTrades) || 0
      const totalRealizedPnl = Number(stats.totalRealizedPnl) || 0
      const totalUnrealizedPnl = Number(stats.totalUnrealizedPnl) || 0
      const totalFees = Number(stats.totalFees) || 0
      const profitableTrades = Number(stats.profitableTrades) || 0
      const losingTrades = Number(stats.losingTrades) || 0

      const winRate = closedTrades > 0 ? (profitableTrades / closedTrades) * 100 : 0
      const averagePnl = closedTrades > 0 ? totalRealizedPnl / closedTrades : 0

      return {
        totalTrades,
        activeTrades,
        closedTrades,
        totalRealizedPnl,
        totalUnrealizedPnl,
        totalFees,
        winRate,
        averagePnl,
        profitableTrades,
        losingTrades,
      }
    } catch (error) {
      console.error('Failed to fetch trade statistics:', error)
      throw error
    }
  }

  /**
   * 获取指定交易的详细信息
   */
  async getTradeDetails(tradeId: string) {
    try {
      // 获取策略信息
      const strategyResult = await db.execute({
        sql: `SELECT * FROM strategies WHERE id = ?`,
        args: [tradeId],
      })

      if (strategyResult.rows.length === 0) {
        return null
      }

      const strategy = strategyResult.rows[0]

      // 获取订单信息
      const ordersResult = await db.execute({
        sql: `SELECT * FROM orders WHERE strategy_id = ? ORDER BY created_at DESC`,
        args: [tradeId],
      })

      // 获取日志信息
      const logsResult = await db.execute({
        sql: `SELECT * FROM trading_logs WHERE strategy_id = ? ORDER BY created_at DESC`,
        args: [tradeId],
      })

      return {
        strategy,
        orders: ordersResult.rows,
        logs: logsResult.rows,
      }
    } catch (error) {
      console.error('Failed to fetch trade details:', error)
      throw error
    }
  }

  /**
   * 获取每日PnL汇总
   */
  async getDailyPnlSummary(days: number = 30) {
    try {
      const result = await db.execute({
        sql: `
          SELECT
            DATE(created_at) as date,
            COUNT(*) as trades,
            SUM(realized_pnl) as totalPnl,
            SUM(CASE WHEN realized_pnl > 0 THEN 1 ELSE 0 END) as wins,
            SUM(CASE WHEN realized_pnl < 0 THEN 1 ELSE 0 END) as losses
          FROM strategies
          WHERE status = 'closed'
            AND created_at >= datetime('now', '-' || ? || ' days')
          GROUP BY DATE(created_at)
          ORDER BY date DESC
        `,
        args: [days],
      })

      return result.rows.map((row: any) => ({
        date: row.date,
        trades: Number(row.trades),
        totalPnl: Number(row.totalPnl) || 0,
        wins: Number(row.wins) || 0,
        losses: Number(row.losses) || 0,
      }))
    } catch (error) {
      console.error('Failed to fetch daily PnL summary:', error)
      throw error
    }
  }
}

// 导出单例
export const tradeHistoryService = new TradeHistoryService()
