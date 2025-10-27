// ⚠️ DEPRECATED: This file is no longer used after TradingBot simplification
// All trading operations now go through Agent tools directly
// Position data is queried from Hyperliquid exchange in real-time

// Kept for backward compatibility - will be removed in future cleanup
export class StrategyRepository {
  static async create(...args: any[]) {
    console.warn('StrategyRepository.create is deprecated')
  }

  static async update(...args: any[]) {
    console.warn('StrategyRepository.update is deprecated')
  }
}

export class OrderRepository {
  static async create(...args: any[]) {
    console.warn('OrderRepository.create is deprecated')
  }
}

export class TradingLogRepository {
  static async create(...args: any[]) {
    console.warn('TradingLogRepository.create is deprecated')
  }
}
