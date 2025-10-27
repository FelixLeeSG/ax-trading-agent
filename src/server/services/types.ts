/**
 * 共享类型定义
 */

export interface Strategy {
  id: string
  strategyCode: 'open_long' | 'open_short'
  symbol: string
  status: 'pending' | 'active' | 'closed' | 'failed'
  archiveReason?: 'take_profit' | 'stop_loss' | 'expired' | 'manual'
  amountUsdt: number
  leverage: number
  entryType: 'market' | 'limit'
  entryPrice?: number
  takeProfitPrice?: number
  stopLossPrice?: number
  expireAt?: Date
  quantity?: number
  avgEntryPrice?: number
  unrealizedPnl: number
  realizedPnl: number
  entryFee: number
  exitFee: number
  fundingFee: number
  idempotencyKey: string
  createdAt: Date
  updatedAt: Date
  closedAt?: Date
}

export interface Order {
  id: string
  strategyId: string
  hyperliquidOrderId?: string
  orderType: 'entry' | 'take_profit' | 'stop_loss' | 'close'
  side: 'buy' | 'sell'
  price: number
  quantity: number
  filledQuantity: number
  status: 'pending' | 'partial' | 'filled' | 'cancelled'
  createdAt: Date
  updatedAt: Date
}
