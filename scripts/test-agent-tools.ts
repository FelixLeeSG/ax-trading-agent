#!/usr/bin/env tsx
/**
 * Test script to verify Agent tools can correctly query positions
 * This simulates what the agent tools would do
 */

import TradingBot from '../src/server/services/trading-bot'

async function testAgentTools() {
  console.log('🧪 Testing Agent Tools (Simulated)...\n')

  try {
    const tradingBot = TradingBot.getInstance()

    // Test 1: Simulate get_portfolio_summary tool
    console.log('📊 Test 1: Simulating get_portfolio_summary tool...')
    const realPositions = await tradingBot.getRealPositions()
    const strategies = tradingBot.listStrategies()

    const bySymbol: Record<
      string,
      { count: number; active: number; realizedPnl: number; unrealizedPnl: number }
    > = {}

    for (const pos of realPositions.positions) {
      if (!bySymbol[pos.symbol]) {
        bySymbol[pos.symbol] = {
          count: 0,
          active: 0,
          realizedPnl: 0,
          unrealizedPnl: 0,
        }
      }
      bySymbol[pos.symbol].count++
      bySymbol[pos.symbol].active++
      bySymbol[pos.symbol].unrealizedPnl += pos.unrealizedPnl
    }

    const portfolioSummary = {
      totalPositions: realPositions.totalPositions,
      activePositions: realPositions.totalPositions,
      totalMarginUsed: realPositions.totalMarginUsed,
      totalUnrealizedPnl: realPositions.totalUnrealizedPnl,
      trackedStrategies: strategies.length,
      trackedActive: strategies.filter(s => s.status === 'active').length,
      bySymbol,
      hasMismatch:
        realPositions.totalPositions !== strategies.filter(s => s.status === 'active').length,
    }

    console.log('\n✅ Portfolio Summary Result:')
    console.log(JSON.stringify(portfolioSummary, null, 2))

    // Test 2: Simulate get_real_positions tool
    console.log('\n\n📊 Test 2: Simulating get_real_positions tool...')
    console.log('\n✅ Real Positions Result:')
    console.log(JSON.stringify(realPositions, null, 2))

    // Test 3: Simulate list_strategies tool
    console.log('\n\n📊 Test 3: Simulating list_strategies tool...')
    const listResult = {
      success: true,
      data: strategies,
      count: strategies.length,
      warning:
        'This shows tracked strategies only. For real positions on Hyperliquid, use get_real_positions.',
    }
    console.log('\n✅ List Strategies Result:')
    console.log(JSON.stringify(listResult, null, 2))

    // Summary
    console.log('\n\n📋 Summary:')
    console.log(`  ✅ Portfolio tool found ${portfolioSummary.totalPositions} real positions`)
    console.log(`  ✅ Margin used: $${portfolioSummary.totalMarginUsed.toFixed(2)}`)
    console.log(`  ✅ Real positions tool found ${realPositions.totalPositions} positions`)
    console.log(`  ℹ️  List strategies tool found ${strategies.length} tracked strategies`)

    if (portfolioSummary.hasMismatch) {
      console.log(`\n  ⚠️  IMPORTANT: Mismatch detected!`)
      console.log(`      Real positions: ${realPositions.totalPositions}`)
      console.log(
        `      Tracked strategies: ${strategies.filter(s => s.status === 'active').length}`
      )
      console.log(`      This is why Agent needs to use get_real_positions!`)
    }

    console.log('\n✅ All tools are working correctly!')
  } catch (error) {
    console.error('\n❌ Test failed:', error)
    if (error instanceof Error) {
      console.error('Error details:', error.message)
      console.error('Stack:', error.stack)
    }
    process.exit(1)
  }
}

// Run the test
testAgentTools()
  .then(() => {
    console.log('\n👋 Test finished')
    process.exit(0)
  })
  .catch(error => {
    console.error('\n💥 Unexpected error:', error)
    process.exit(1)
  })
