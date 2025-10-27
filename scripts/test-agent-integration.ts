/**
 * 测试市场信号与 Agent 集成
 * 运行方式：npx tsx scripts/test-agent-integration.ts
 */
import { marketSignalAgentIntegration } from '../src/server/services/market-signal/agent-integration'
import { getScheduler } from '../src/server/services/market-signal/scheduler.service'
import { persistentAgent } from '../src/server/services/persistent-agent-service'

async function testIntegration() {
  console.log('🧪 Testing Market Signal Agent Integration...\n')

  try {
    // 1. 检查集成实例
    console.log('1️⃣ Checking integration instance...')
    const config = marketSignalAgentIntegration.getConfig()
    console.log('✓ Integration config:', config)

    // 2. 检查调度器
    console.log('\n2️⃣ Checking scheduler...')
    const scheduler = getScheduler()
    console.log('✓ Scheduler instance:', scheduler ? 'OK' : 'FAILED')

    // 3. 监听 Agent 消息事件
    console.log('\n3️⃣ Setting up event listeners...')
    let messageReceived = false

    persistentAgent.on('message-enqueued', (message: any) => {
      if (message.source === 'system') {
        messageReceived = true
        console.log(`\n📬 Agent received message:`)
        console.log(`   Source: ${message.source}`)
        console.log(`   Type: ${message.metadata?.type || 'N/A'}`)
        console.log(`   Preview: ${message.content.substring(0, 100)}...`)
      }
    })

    // 4. 手动触发一次市场扫描（会检测信号）
    console.log('\n4️⃣ Triggering market scan...')
    scheduler.once('scan:completed', data => {
      console.log(`✓ Scan completed:`)
      console.log(`   Duration: ${data.duration}ms`)
      console.log(`   Signals: ${data.signalCount}`)
      console.log(`   Snapshots: ${data.snapshotCount}`)
    })

    scheduler.once('signal:detected', signal => {
      console.log(`\n🚨 Signal detected:`)
      console.log(`   ${signal.symbol} - ${signal.action}`)
      console.log(`   Type: ${signal.type}`)
      console.log(`   Strength: ${signal.strength}`)
      console.log(`   Score: ${signal.score}`)
      console.log(`   Reason: ${signal.reason}`)
    })

    // 运行一次扫描
    await (scheduler as any).runMarketScan()

    // 5. 手动触发摘要（测试）
    console.log('\n5️⃣ Triggering summary...')
    marketSignalAgentIntegration.triggerSummary()

    // 等待一下，看是否有消息
    await new Promise(resolve => setTimeout(resolve, 2000))

    // 6. 检查 Agent 消息队列
    console.log('\n6️⃣ Checking Agent message queue...')
    const queueStatus = persistentAgent.getQueueStatus()
    console.log('✓ Queue status:', queueStatus)

    // 7. 验证工具是否可用
    console.log('\n7️⃣ Checking if market signal tools are available...')
    const { mastra } = await import('../src/server/mastra')
    const tradingAgent = mastra.getAgent('tradingAgent')
    if (tradingAgent) {
      try {
        // Try new API first
        const tools = tradingAgent.getTools?.() || (tradingAgent as any).tools || []
        const toolsArray = Array.isArray(tools) ? tools : Object.values(tools)
        const marketTools = toolsArray.filter((t: any) =>
          [
            'get_market_signals',
            'get_current_prices',
            'analyze_market_signal',
            'mark_signal_processed',
          ].includes(t.id)
        )
        console.log(`✓ Found ${marketTools.length}/4 market signal tools:`)
        marketTools.forEach((t: any) => console.log(`   - ${t.id}`))

        if (marketTools.length === 0) {
          console.log('⚠️  No market signal tools found (agent might need to be reloaded)')
        }
      } catch (error) {
        console.log('⚠️  Could not check tools:', (error as Error).message)
      }
    }

    console.log('\n✅ Integration test completed!')
    console.log('\n💡 Tips:')
    console.log('   - Check if messages were enqueued to Agent')
    console.log('   - Try asking Agent: "现在有什么交易信号？"')
    console.log('   - View signals: npx tsx scripts/view-signals.ts')
  } catch (error) {
    console.error('\n❌ Test failed:', error)
    throw error
  }
}

// 运行测试
testIntegration()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
