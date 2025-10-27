/**
 * 测试技术分析工具
 * 运行方式：npx tsx scripts/test-technical-analysis.ts
 */
import { CoinGeckoProvider } from '../src/server/services/market-signal/coingecko.provider'
import { TechnicalAnalysisService } from '../src/server/services/market-signal/technical-analysis.service'

async function testTechnicalAnalysis() {
  console.log('🧪 Testing Technical Analysis Tools...\n')

  try {
    const provider = new CoinGeckoProvider(process.env.COINGECKO_API_KEY)
    const technicalService = new TechnicalAnalysisService()

    // Test symbols
    const symbols = ['bitcoin', 'ethereum', 'solana']

    for (const symbol of symbols) {
      console.log(`\n${'='.repeat(60)}`)
      console.log(`📊 Analyzing ${symbol.toUpperCase()}`)
      console.log('='.repeat(60))

      // 1. Get OHLC data
      console.log('\n1️⃣ Fetching K-line data...')
      const ohlcData = await provider.getOHLC(symbol, 30)
      console.log(`✓ Fetched ${ohlcData.length} candles`)
      console.log(`   Current price: $${ohlcData[ohlcData.length - 1].close.toFixed(2)}`)
      console.log(
        `   First price: $${ohlcData[0].close.toFixed(2)} (${((((ohlcData[ohlcData.length - 1].close - ohlcData[0].close) / ohlcData[0].close) * 100)).toFixed(2)}% change)`
      )

      // 2. Calculate indicators
      console.log('\n2️⃣ Calculating technical indicators...')
      const indicators = technicalService.calculateIndicators(ohlcData)
      console.log('✓ Indicators calculated:')
      console.log(`   SMA20: $${indicators.sma20?.toFixed(2) || 'N/A'}`)
      console.log(`   SMA50: $${indicators.sma50?.toFixed(2) || 'N/A'}`)
      console.log(`   RSI14: ${indicators.rsi14?.toFixed(1) || 'N/A'}`)
      if (indicators.macd) {
        console.log(`   MACD: ${indicators.macd.MACD.toFixed(2)}`)
        console.log(`   MACD Signal: ${indicators.macd.signal.toFixed(2)}`)
        console.log(`   MACD Histogram: ${indicators.macd.histogram.toFixed(2)}`)
      }
      if (indicators.bollingerBands) {
        console.log(
          `   BB Upper: $${indicators.bollingerBands.upper.toFixed(2)}`
        )
        console.log(
          `   BB Middle: $${indicators.bollingerBands.middle.toFixed(2)}`
        )
        console.log(
          `   BB Lower: $${indicators.bollingerBands.lower.toFixed(2)}`
        )
      }

      // 3. Price action analysis
      console.log('\n3️⃣ Analyzing price action...')
      const priceAction = technicalService.analyzePriceAction(ohlcData, indicators)
      console.log('✓ Price action analysis:')
      console.log(`   Trend: ${priceAction.trend.toUpperCase()}`)
      console.log(`   Strength: ${priceAction.strength.toUpperCase()}`)
      console.log(`   Support: $${priceAction.support?.toFixed(2) || 'N/A'}`)
      console.log(`   Resistance: $${priceAction.resistance?.toFixed(2) || 'N/A'}`)
      console.log(`   Recommendation: ${priceAction.recommendation.toUpperCase()}`)
      console.log(`   Confidence: ${priceAction.confidence}%`)
      console.log('\n   Reasons:')
      priceAction.reasons.forEach((reason, i) => {
        console.log(`   ${i + 1}. ${reason}`)
      })

      // 4. Full analysis
      console.log('\n4️⃣ Full analysis summary...')
      const fullAnalysis = technicalService.fullAnalysis(ohlcData)
      console.log('✓ Complete analysis:')
      console.log(`   Current Price: $${fullAnalysis.currentPrice.toFixed(2)}`)
      console.log(
        `   24h Change: ${fullAnalysis.priceChange24h > 0 ? '+' : ''}$${fullAnalysis.priceChange24h.toFixed(2)} (${fullAnalysis.priceChange24h > 0 ? '+' : ''}${fullAnalysis.priceChangePercent24h.toFixed(2)}%)`
      )

      console.log('\n💡 Trading Signal:')
      if (fullAnalysis.priceAction.recommendation === 'buy') {
        console.log(
          `   ✅ BUY signal with ${fullAnalysis.priceAction.confidence}% confidence`
        )
        console.log(`   Entry: Current price $${fullAnalysis.currentPrice.toFixed(2)}`)
        console.log(`   Stop Loss: $${fullAnalysis.priceAction.support?.toFixed(2) || 'N/A'}`)
        console.log(
          `   Take Profit: $${fullAnalysis.priceAction.resistance?.toFixed(2) || 'N/A'}`
        )
      } else if (fullAnalysis.priceAction.recommendation === 'sell') {
        console.log(
          `   ❌ SELL signal with ${fullAnalysis.priceAction.confidence}% confidence`
        )
        console.log(`   Entry: Current price $${fullAnalysis.currentPrice.toFixed(2)}`)
        console.log(
          `   Stop Loss: $${fullAnalysis.priceAction.resistance?.toFixed(2) || 'N/A'}`
        )
        console.log(`   Take Profit: $${fullAnalysis.priceAction.support?.toFixed(2) || 'N/A'}`)
      } else {
        console.log(
          `   ⏸️ HOLD - No clear signal (${fullAnalysis.priceAction.confidence}% confidence)`
        )
      }

      // Delay between requests to avoid rate limits
      if (symbol !== symbols[symbols.length - 1]) {
        console.log('\n⏳ Waiting 3 seconds to avoid rate limits...')
        await new Promise(resolve => setTimeout(resolve, 3000))
      }
    }

    console.log('\n' + '='.repeat(60))
    console.log('✅ Technical analysis test completed!')
    console.log('='.repeat(60))

    console.log('\n💡 Next steps:')
    console.log('   - These tools are now available to the trading agent')
    console.log('   - Agent can use: get_kline_data, get_technical_indicators, analyze_technicals')
    console.log('   - Try asking agent: "分析一下 BTC 的技术指标"')
  } catch (error) {
    console.error('\n❌ Test failed:', error)
    throw error
  }
}

// Run test
testTechnicalAnalysis()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
