/**
 * 测试市场信号扫描
 * 运行方式：npx tsx scripts/test-signal-scan.ts
 */
import { SignalDetectorService } from '../src/server/services/market-signal/signal-detector.service'
import { SignalRepository, SnapshotRepository } from '../src/server/db/signal-repository'

async function testScan() {
  console.log('🧪 Testing market signal scan...\n')

  try {
    // 1. 创建检测器
    const detector = new SignalDetectorService()

    // 2. 扫描市场
    console.log('📊 Scanning market for BTC, ETH, SOL...')
    const { signals, snapshots } = await detector.scanMarket(['bitcoin', 'ethereum', 'solana'])

    // 3. 打印快照
    console.log('\n📈 Market Snapshots:')
    console.log('━'.repeat(80))
    for (const snapshot of snapshots) {
      console.log(`
${snapshot.symbol}:
  Price: $${snapshot.price.toFixed(2)}
  24h Change: ${snapshot.price_change_percentage_24h.toFixed(2)}%
  1h Change: ${snapshot.price_change_percentage_1h?.toFixed(2)}%
  Volume 24h: $${(snapshot.volume_24h / 1e9).toFixed(2)}B
  Market Cap: $${(snapshot.market_cap / 1e9).toFixed(2)}B
  ATH Distance: ${snapshot.ath_change_percentage.toFixed(2)}%
  ${snapshot.fear_greed_index ? `Fear & Greed: ${snapshot.fear_greed_index}` : ''}
  ${snapshot.btc_dominance ? `BTC Dominance: ${snapshot.btc_dominance.toFixed(2)}%` : ''}
      `)
    }

    // 4. 打印信号
    console.log('\n🚨 Detected Signals:')
    console.log('━'.repeat(80))
    if (signals.length === 0) {
      console.log('No signals detected.')
    } else {
      for (const signal of signals) {
        console.log(`
[${signal.type.toUpperCase()}] ${signal.symbol} - ${signal.action.toUpperCase()}
  Strength: ${signal.strength}
  Score: ${signal.score}
  Reason: ${signal.reason}
  Expires: ${signal.expires_at ? signal.expires_at.toLocaleString() : 'Never'}
        `)
      }
    }

    // 5. 保存到数据库
    console.log('\n💾 Saving to database...')
    await SnapshotRepository.createSnapshots(snapshots)
    console.log(`✓ Saved ${snapshots.length} snapshots`)

    if (signals.length > 0) {
      await SignalRepository.createSignals(signals)
      console.log(`✓ Saved ${signals.length} signals`)
    }

    // 6. 查询数据库验证
    console.log('\n🔍 Verifying database...')
    const latestSnapshots = await SnapshotRepository.findLatestSnapshots(['BTC', 'ETH', 'SOL'])
    console.log(`✓ Found ${latestSnapshots.length} latest snapshots in database`)

    const latestSignals = await SignalRepository.findSignals({ limit: 5 })
    console.log(`✓ Found ${latestSignals.length} recent signals in database`)

    console.log('\n✅ Test completed successfully!')
  } catch (error) {
    console.error('\n❌ Test failed:', error)
    throw error
  }
}

// 运行测试
testScan()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
