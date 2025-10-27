/**
 * 测试市场数据订阅功能
 *
 * 运行方式:
 * npx tsx scripts/test-market-data-subscription.ts
 */

import TradingBot from '../src/server/services/trading-bot'

async function testMarketDataSubscription() {
  console.log('🧪 测试市场数据订阅功能...\n')

  try {
    const tradingBot = TradingBot.getInstance()

    // 1. 测试获取持仓信息
    console.log('📊 测试获取持仓信息...')
    const strategies = tradingBot.listStrategies({ status: 'active' })
    console.log(`✅ 活跃策略数: ${strategies.length}`)

    const portfolioSummary = {
      totalStrategies: strategies.length,
      activeStrategies: strategies.length,
      totalUnrealizedPnl: strategies.reduce((sum, s) => sum + s.unrealizedPnl, 0),
      totalRealizedPnl: strategies.reduce((sum, s) => sum + s.realizedPnl, 0),
      totalFees: strategies.reduce((sum, s) => sum + s.entryFee + s.exitFee + s.fundingFee, 0),
      strategies: strategies.map(s => ({
        id: s.id,
        symbol: s.symbol,
        strategyCode: s.strategyCode,
        amountUsdt: s.amountUsdt,
        leverage: s.leverage,
        unrealizedPnl: s.unrealizedPnl,
        realizedPnl: s.realizedPnl,
        entryPrice: s.entryPrice,
        status: s.status,
      })),
    }
    console.log('持仓概览:', JSON.stringify(portfolioSummary, null, 2))

    // 2. 测试获取市场价格
    console.log('\n💹 测试获取市场价格...')
    const symbols = ['BTC', 'ETH', 'SOL']

    for (const symbol of symbols) {
      try {
        const marketData = await tradingBot.getMarketData(symbol)
        if (!Array.isArray(marketData)) {
          console.log(`✅ ${symbol}: $${marketData.markPrice.toFixed(2)}`)
        }
      } catch (error) {
        console.error(`❌ ${symbol} 获取失败:`, error)
      }
    }

    console.log('\n✅ 市场数据订阅功能测试完成！')

  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  }
}

// 运行测试
testMarketDataSubscription()
