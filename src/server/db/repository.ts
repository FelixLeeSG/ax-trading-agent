import { db } from './index';
import type { Strategy, Order } from '../services/trading-bot';

export class StrategyRepository {
  static async create(strategy: Strategy) {
    await db.execute(
      `
        INSERT INTO strategies (
          id, strategy_code, symbol, status, amount_usdt, leverage,
          entry_type, entry_price, take_profit_price, stop_loss_price,
          expire_at, quantity, avg_entry_price, unrealized_pnl, realized_pnl,
          entry_fee, exit_fee, funding_fee, idempotency_key,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        strategy.id,
        strategy.strategyCode,
        strategy.symbol,
        strategy.status,
        strategy.amountUsdt,
        strategy.leverage,
        strategy.entryType,
        strategy.entryPrice ?? null,
        strategy.takeProfitPrice ?? null,
        strategy.stopLossPrice ?? null,
        strategy.expireAt?.toISOString() ?? null,
        strategy.quantity ?? null,
        strategy.avgEntryPrice ?? null,
        strategy.unrealizedPnl,
        strategy.realizedPnl,
        strategy.entryFee,
        strategy.exitFee,
        strategy.fundingFee,
        strategy.idempotencyKey,
        strategy.createdAt.toISOString(),
        strategy.updatedAt.toISOString(),
      ]
    );
  }

  static async update(strategy: Strategy) {
    await db.execute(
      `
        UPDATE strategies SET
          status = ?, archive_reason = ?, quantity = ?, avg_entry_price = ?,
          unrealized_pnl = ?, realized_pnl = ?, entry_fee = ?, exit_fee = ?,
          funding_fee = ?, updated_at = ?, closed_at = ?
        WHERE id = ?
      `,
      [
        strategy.status,
        strategy.archiveReason ?? null,
        strategy.quantity ?? null,
        strategy.avgEntryPrice ?? null,
        strategy.unrealizedPnl,
        strategy.realizedPnl,
        strategy.entryFee,
        strategy.exitFee,
        strategy.fundingFee,
        strategy.updatedAt.toISOString(),
        strategy.closedAt?.toISOString() ?? null,
        strategy.id,
      ]
    );
  }

  static async findById(id: string) {
    const result = await db.execute(
      'SELECT * FROM strategies WHERE id = ?',
      [id]
    );
    return result.rows[0];
  }

  static async findByIdempotencyKey(key: string) {
    const result = await db.execute(
      'SELECT * FROM strategies WHERE idempotency_key = ?',
      [key]
    );
    return result.rows[0];
  }

  static async findAll(filters?: { status?: string; symbol?: string }) {
    let sql = 'SELECT * FROM strategies';
    const args: string[] = [];

    if (filters?.status || filters?.symbol) {
      const conditions = [];
      if (filters.status) {
        conditions.push('status = ?');
        args.push(filters.status);
      }
      if (filters.symbol) {
        conditions.push('symbol = ?');
        args.push(filters.symbol);
      }
      sql += ' WHERE ' + conditions.join(' AND ');
    }

    sql += ' ORDER BY created_at DESC';

    const result = await db.execute(sql, args.length > 0 ? args : undefined);
    return result.rows;
  }
}

export class OrderRepository {
  static async create(order: Order) {
    await db.execute(
      `
        INSERT INTO orders (
          id, strategy_id, hyperliquid_order_id, order_type,
          side, price, quantity, filled_quantity, status,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        order.id,
        order.strategyId,
        order.hyperliquidOrderId ?? null,
        order.orderType,
        order.side,
        order.price,
        order.quantity,
        order.filledQuantity,
        order.status,
        order.createdAt.toISOString(),
        order.updatedAt.toISOString(),
      ]
    );
  }

  static async findByStrategyId(strategyId: string) {
    const result = await db.execute(
      'SELECT * FROM orders WHERE strategy_id = ? ORDER BY created_at ASC',
      [strategyId]
    );
    return result.rows;
  }

  static async update(order: Order) {
    await db.execute(
      `
        UPDATE orders SET
          status = ?, filled_quantity = ?, updated_at = ?
        WHERE id = ?
      `,
      [order.status, order.filledQuantity, order.updatedAt.toISOString(), order.id]
    );
  }
}

export class TradingLogRepository {
  static async create(strategyId: string, eventType: string, message: string, metadata?: any) {
    const id = crypto.randomUUID();
    await db.execute(
      `
        INSERT INTO trading_logs (id, strategy_id, event_type, message, metadata, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        strategyId,
        eventType,
        message,
        metadata ? JSON.stringify(metadata) : null,
        new Date().toISOString(),
      ]
    );
  }

  static async findByStrategyId(strategyId: string, limit = 100) {
    const result = await db.execute(
      `
        SELECT * FROM trading_logs
        WHERE strategy_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `,
      [strategyId, limit.toString()]
    );
    return result.rows;
  }
}
