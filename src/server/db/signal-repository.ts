import { db } from './index'
import type { MarketSignal, MarketSnapshot } from '../services/market-signal/types'

/**
 * 市场信号数据访问层
 */
export class SignalRepository {
  /**
   * 保存信号
   */
  static async createSignal(signal: MarketSignal): Promise<void> {
    await db.execute(
      `
        INSERT INTO market_signals (
          id, type, symbol, action, strength, score, reason, metadata,
          created_at, expires_at, is_processed
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `,
      [
        signal.id,
        signal.type,
        signal.symbol,
        signal.action,
        signal.strength,
        signal.score,
        signal.reason,
        JSON.stringify(signal.metadata),
        signal.created_at.toISOString(),
        signal.expires_at?.toISOString() ?? null,
      ]
    )
  }

  /**
   * 批量保存信号
   */
  static async createSignals(signals: MarketSignal[]): Promise<void> {
    for (const signal of signals) {
      await this.createSignal(signal)
    }
  }

  /**
   * 查询未处理的信号
   */
  static async findUnprocessedSignals(limit = 50): Promise<MarketSignal[]> {
    const result = await db.execute(
      `
        SELECT * FROM market_signals
        WHERE is_processed = 0
        AND (expires_at IS NULL OR expires_at > datetime('now'))
        ORDER BY created_at DESC
        LIMIT ?
      `,
      [limit]
    )

    return result.rows.map(row => this.rowToSignal(row))
  }

  /**
   * 标记信号为已处理
   */
  static async markAsProcessed(signalId: string): Promise<void> {
    await db.execute(
      `
        UPDATE market_signals
        SET is_processed = 1, processed_at = datetime('now')
        WHERE id = ?
      `,
      [signalId]
    )
  }

  /**
   * 查询信号历史
   */
  static async findSignals(filters?: {
    symbol?: string
    type?: string
    limit?: number
  }): Promise<MarketSignal[]> {
    let sql = 'SELECT * FROM market_signals WHERE 1=1'
    const args: (string | number)[] = []

    if (filters?.symbol) {
      sql += ' AND symbol = ?'
      args.push(filters.symbol)
    }

    if (filters?.type) {
      sql += ' AND type = ?'
      args.push(filters.type)
    }

    sql += ' ORDER BY created_at DESC LIMIT ?'
    args.push(filters?.limit || 100)

    const result = await db.execute(sql, args)
    return result.rows.map(row => this.rowToSignal(row))
  }

  /**
   * 删除过期信号
   */
  static async deleteExpiredSignals(): Promise<number> {
    const result = await db.execute(`
      DELETE FROM market_signals
      WHERE expires_at IS NOT NULL
      AND expires_at < datetime('now', '-1 day')
    `)

    return result.rowsAffected
  }

  private static rowToSignal(row: any): MarketSignal {
    return {
      id: row.id,
      type: row.type,
      symbol: row.symbol,
      action: row.action,
      strength: row.strength,
      score: row.score,
      reason: row.reason,
      metadata: row.metadata ? JSON.parse(row.metadata) : {},
      created_at: new Date(row.created_at),
      expires_at: row.expires_at ? new Date(row.expires_at) : undefined,
    }
  }
}

/**
 * 市场快照数据访问层
 */
export class SnapshotRepository {
  /**
   * 保存快照
   */
  static async createSnapshot(snapshot: MarketSnapshot): Promise<void> {
    await db.execute(
      `
        INSERT INTO market_snapshots (
          id, symbol, price, price_change_24h, price_change_percentage_24h,
          price_change_percentage_1h, price_change_percentage_7d,
          volume_24h, market_cap, market_cap_rank,
          ath, ath_change_percentage,
          fear_greed_index, btc_dominance, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        snapshot.id,
        snapshot.symbol,
        snapshot.price,
        snapshot.price_change_24h,
        snapshot.price_change_percentage_24h,
        snapshot.price_change_percentage_1h ?? null,
        snapshot.price_change_percentage_7d ?? null,
        snapshot.volume_24h,
        snapshot.market_cap,
        snapshot.market_cap_rank,
        snapshot.ath,
        snapshot.ath_change_percentage,
        snapshot.fear_greed_index ?? null,
        snapshot.btc_dominance ?? null,
        snapshot.created_at.toISOString(),
      ]
    )
  }

  /**
   * 批量保存快照
   */
  static async createSnapshots(snapshots: MarketSnapshot[]): Promise<void> {
    for (const snapshot of snapshots) {
      await this.createSnapshot(snapshot)
    }
  }

  /**
   * 查询最新快照
   */
  static async findLatestSnapshots(symbols: string[]): Promise<MarketSnapshot[]> {
    const result = await db.execute(
      `
        SELECT * FROM market_snapshots
        WHERE symbol IN (${symbols.map(() => '?').join(',')})
        AND created_at = (
          SELECT MAX(created_at) FROM market_snapshots ms2
          WHERE ms2.symbol = market_snapshots.symbol
        )
      `,
      symbols
    )

    return result.rows.map(row => this.rowToSnapshot(row))
  }

  /**
   * 查询历史快照
   */
  static async findSnapshots(symbol: string, limit = 100): Promise<MarketSnapshot[]> {
    const result = await db.execute(
      `
        SELECT * FROM market_snapshots
        WHERE symbol = ?
        ORDER BY created_at DESC
        LIMIT ?
      `,
      [symbol, limit]
    )

    return result.rows.map(row => this.rowToSnapshot(row))
  }

  /**
   * 删除旧快照（保留最近7天）
   */
  static async deleteOldSnapshots(): Promise<number> {
    const result = await db.execute(`
      DELETE FROM market_snapshots
      WHERE created_at < datetime('now', '-7 days')
    `)

    return result.rowsAffected
  }

  private static rowToSnapshot(row: any): MarketSnapshot {
    return {
      id: row.id,
      symbol: row.symbol,
      price: row.price,
      price_change_24h: row.price_change_24h,
      price_change_percentage_24h: row.price_change_percentage_24h,
      price_change_percentage_1h: row.price_change_percentage_1h,
      price_change_percentage_7d: row.price_change_percentage_7d,
      volume_24h: row.volume_24h,
      market_cap: row.market_cap,
      market_cap_rank: row.market_cap_rank,
      ath: row.ath,
      ath_change_percentage: row.ath_change_percentage,
      fear_greed_index: row.fear_greed_index,
      btc_dominance: row.btc_dominance,
      created_at: new Date(row.created_at),
    }
  }
}
