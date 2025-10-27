#!/usr/bin/env tsx
/**
 * Test script to verify get_real_positions tool
 * This script tests if we can correctly query real positions from Hyperliquid
 */

import TradingBot from '../src/server/services/trading-bot'

async function testRealPositions() {
  console.log('🔍 Testing Real Positions Query...\n')

  try {
    const tradingBot = TradingBot.getInstance()

    // Test 1: Get real positions from Hyperliquid
    console.log('📊 Querying real positions from Hyperliquid...')
    const realPositions = await tradingBot.getRealPositions()

    console.log('\n✅ Real Positions Result:')
    console.log(JSON.stringify(realPositions, null, 2))

    console.log(`\n📈 Summary:`)
    console.log(`  - Total Positions: ${realPositions.totalPositions}`)
    console.log(`  - Total Margin Used: $${realPositions.totalMarginUsed.toFixed(2)}`)
    console.log(`  - Total Unrealized PnL: $${realPositions.totalUnrealizedPnl.toFixed(2)}`)

    if (realPositions.positions.length > 0) {
      console.log(`\n💼 Position Details:`)
      realPositions.positions.forEach((pos, i) => {
        console.log(`\n  Position ${i + 1}:`)
        console.log(`    Symbol: ${pos.symbol}`)
        console.log(`    Side: ${pos.side.toUpperCase()}`)
        console.log(`    Size: ${pos.size}`)
        console.log(`    Entry Price: $${pos.entryPrice.toFixed(2)}`)
        console.log(`    Leverage: ${pos.leverage}x`)
        console.log(`    Unrealized PnL: $${pos.unrealizedPnl.toFixed(2)}`)
        console.log(`    Margin Used: $${pos.marginUsed.toFixed(2)}`)
        if (pos.liquidationPrice) {
          console.log(`    Liquidation Price: $${pos.liquidationPrice.toFixed(2)}`)
        }
      })
    } else {
      console.log('\n  ℹ️  No active positions found')
    }

    // Test 2: Compare with list_strategies (internal memory)
    console.log('\n\n🔄 Comparing with internal strategies...')
    const internalStrategies = tradingBot.listStrategies({ status: 'active' })
    console.log(`  - Internal active strategies: ${internalStrategies.length}`)

    if (realPositions.totalPositions !== internalStrategies.length) {
      console.log(
        `\n⚠️  WARNING: Mismatch detected!`
      )
      console.log(`  - Real positions on exchange: ${realPositions.totalPositions}`)
      console.log(`  - Internal tracked strategies: ${internalStrategies.length}`)
      console.log(
        `\n  This is why we need get_real_positions - it shows the truth!`
      )
    } else {
      console.log(`\n✅ Internal and external positions are in sync`)
    }

    console.log('\n✅ Test completed successfully!')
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
testRealPositions()
  .then(() => {
    console.log('\n👋 Test finished')
    process.exit(0)
  })
  .catch(error => {
    console.error('\n💥 Unexpected error:', error)
    process.exit(1)
  })
