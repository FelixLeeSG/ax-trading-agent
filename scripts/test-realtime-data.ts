/**
 * 测试实时数据获取（从 Hyperliquid API）
 *
 * 运行方式:
 * npx tsx scripts/test-realtime-data.ts
 */

import TradingBot from '../src/server/services/trading-bot'

async function testRealtimeData() {
  console.log('🧪 测试实时数据获取（直接从 Hyperliquid API）...\n')

  try {
    const tradingBot = TradingBot.getInstance()

    // 访问私有属性进行测试
    const info = (tradingBot as any).info
    const walletAddress = (tradingBot as any).walletAddress

    if (!info || !walletAddress) {
      throw new Error('Trading bot not properly initialized')
    }

    console.log('📊 获取清算所状态...')
    const clearinghouseState = await info.clearinghouseState({ user: walletAddress })

    console.log('\n💰 账户余额信息:')
    console.log(
      `- 账户总值: $${parseFloat(clearinghouseState.marginSummary.accountValue).toFixed(2)}`
    )
    console.log(
      `- 已用保证金: $${parseFloat(clearinghouseState.marginSummary.totalMarginUsed).toFixed(2)}`
    )
    console.log(
      `- 可用余额: $${(parseFloat(clearinghouseState.marginSummary.accountValue) - parseFloat(clearinghouseState.marginSummary.totalMarginUsed)).toFixed(2)}`
    )

    console.log('\n📈 持仓信息:')
    const positions = clearinghouseState.assetPositions.filter(
      (p: any) => parseFloat(p.position.szi) !== 0
    )

    if (positions.length === 0) {
      console.log('  无持仓')
    } else {
      positions.forEach((p: any) => {
        const size = parseFloat(p.position.szi)
        const isLong = size > 0
        const entryPrice = parseFloat(p.position.entryPx)
        const unrealizedPnl = parseFloat(p.position.unrealizedPnl)
        const leverage = parseFloat(p.position.leverage.value)

        console.log(`\n  ${p.position.coin}:`)
        console.log(`  - 方向: ${isLong ? '做多' : '做空'}`)
        console.log(`  - 数量: ${Math.abs(size).toFixed(4)}`)
        console.log(`  - 入场价: $${entryPrice.toFixed(2)}`)
        console.log(`  - 杠杆: ${leverage.toFixed(1)}x`)
        console.log(`  - 未实现盈亏: $${unrealizedPnl.toFixed(2)}`)
      })
    }

    console.log('\n✅ 实时数据获取测试完成！')
    process.exit(0)
  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  }
}

// 运行测试
testRealtimeData()
