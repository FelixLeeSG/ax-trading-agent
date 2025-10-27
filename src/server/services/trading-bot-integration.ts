/**
 * Trading Bot 集成服务
 *
 * ⚠️ DEPRECATED after TradingBot simplification
 * Event-based integration is no longer needed as Agent tools handle everything directly
 */
class TradingBotIntegration {
  private static instance: TradingBotIntegration
  private isInitialized = false

  private constructor() {
    // No-op
  }

  public static getInstance(): TradingBotIntegration {
    if (!TradingBotIntegration.instance) {
      TradingBotIntegration.instance = new TradingBotIntegration()
    }
    return TradingBotIntegration.instance
  }

  /**
   * 初始化 - 现在是空操作
   */
  public initialize() {
    if (this.isInitialized) {
      return
    }

    this.isInitialized = true
    console.log('ℹ️  Trading bot integration (deprecated - no-op)')
  }
}

export const tradingBotIntegration = TradingBotIntegration.getInstance()
