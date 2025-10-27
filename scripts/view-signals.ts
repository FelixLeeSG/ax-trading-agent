/**
 * 查看市场信号和价格快照
 * 运行方式：npx tsx scripts/view-signals.ts
 */
import { SignalRepository, SnapshotRepository } from '../src/server/db/signal-repository'

async function viewSignals() {
  console.log('\n' + '='.repeat(80))
  console.log('📊 市场信号监控面板')
  console.log('='.repeat(80))

  // 1. 查看当前价格
  console.log('\n💰 当前价格：')
  console.log('-'.repeat(80))
  const snapshots = await SnapshotRepository.findLatestSnapshots(['BTC', 'ETH', 'SOL'])

  if (snapshots.length === 0) {
    console.log('⚠️  暂无数据，请等待首次扫描完成...')
  } else {
    for (const s of snapshots) {
      const changeIcon = s.price_change_percentage_24h > 0 ? '📈' : '📉'
      const changeColor = s.price_change_percentage_24h > 0 ? '+' : ''
      console.log(
        `
${changeIcon} ${s.symbol}:
   价格: $${s.price.toFixed(2)}
   24h: ${changeColor}${s.price_change_percentage_24h.toFixed(2)}%
   ${s.price_change_percentage_1h ? `1h: ${changeColor}${s.price_change_percentage_1h.toFixed(2)}%` : ''}
   成交量: $${(s.volume_24h / 1e9).toFixed(2)}B
   市值: $${(s.market_cap / 1e9).toFixed(2)}B
   ATH距离: ${s.ath_change_percentage.toFixed(2)}%
   ${s.fear_greed_index ? `😱 Fear & Greed: ${s.fear_greed_index}` : ''}
   ${s.btc_dominance ? `💎 BTC占比: ${s.btc_dominance.toFixed(2)}%` : ''}
   更新时间: ${s.created_at.toLocaleString()}
      `.trim()
      )
    }
  }

  // 2. 查看未处理的信号
  console.log('\n' + '-'.repeat(80))
  console.log('🚨 未处理的信号（需要关注）：')
  console.log('-'.repeat(80))
  const unprocessed = await SignalRepository.findUnprocessedSignals(10)

  if (unprocessed.length === 0) {
    console.log('✅ 没有未处理的信号')
  } else {
    for (const signal of unprocessed) {
      const actionIcon = signal.action === 'buy' ? '🟢' : signal.action === 'sell' ? '🔴' : '⚪️'
      const strengthIcon =
        signal.strength === 'high' ? '🔥' : signal.strength === 'medium' ? '⚡️' : '💡'
      console.log(
        `
${actionIcon} [${signal.type.toUpperCase()}] ${signal.symbol} - ${signal.action.toUpperCase()} ${strengthIcon}
   ${signal.reason}
   评分: ${signal.score.toFixed(1)} | 强度: ${signal.strength}
   时间: ${signal.created_at.toLocaleString()}
   ${signal.expires_at ? `过期: ${signal.expires_at.toLocaleString()}` : ''}
      `.trim()
      )
    }
  }

  // 3. 查看最近的所有信号
  console.log('\n' + '-'.repeat(80))
  console.log('📋 最近10条信号（包括已处理）：')
  console.log('-'.repeat(80))
  const allSignals = await SignalRepository.findSignals({ limit: 10 })

  if (allSignals.length === 0) {
    console.log('⚠️  暂无信号数据')
  } else {
    for (const signal of allSignals) {
      const actionIcon = signal.action === 'buy' ? '🟢' : signal.action === 'sell' ? '🔴' : '⚪️'
      console.log(
        `${actionIcon} ${signal.symbol} ${signal.action} - ${signal.reason} (${signal.created_at.toLocaleString()})`
      )
    }
  }

  // 4. 统计信息
  console.log('\n' + '='.repeat(80))
  console.log('📈 统计信息：')
  console.log('-'.repeat(80))
  const allRecentSignals = await SignalRepository.findSignals({ limit: 100 })
  const buySignals = allRecentSignals.filter(s => s.action === 'buy').length
  const sellSignals = allRecentSignals.filter(s => s.action === 'sell').length
  const highStrength = allRecentSignals.filter(s => s.strength === 'high').length

  console.log(
    `
总信号数: ${allRecentSignals.length}
未处理: ${unprocessed.length}
买入信号: ${buySignals}
卖出信号: ${sellSignals}
高强度信号: ${highStrength}
  `.trim()
  )

  console.log('\n' + '='.repeat(80))
  console.log('\n💡 提示：')
  console.log('   - 服务运行中会自动检测信号并打印到控制台')
  console.log('   - 运行 "npm run dev" 启动自动监控')
  console.log('   - 运行 "npx tsx scripts/test-signal-scan.ts" 手动触发扫描')
  console.log('   - 查看 QUICK_START_SIGNALS.md 了解更多用法\n')
}

// 运行
viewSignals()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('❌ 错误:', error)
    process.exit(1)
  })
