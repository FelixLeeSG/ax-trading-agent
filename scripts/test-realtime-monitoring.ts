/**
 * 测试实时监控服务
 * 验证 WebSocket 连接和事件推送
 */
import 'dotenv/config'
import { RealtimeMonitorService } from '../src/server/services/realtime-monitor.service'
import { PositionAgentIntegration } from '../src/server/services/position-agent-integration'

async function testRealtimeMonitoring() {
  console.log('🧪 开始测试实时监控服务...\n')

  const walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS
  const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

  if (!walletAddress) {
    console.error('❌ HYPERLIQUID_WALLET_ADDRESS 未设置')
    process.exit(1)
  }

  console.log(`📋 配置信息:`)
  console.log(`   钱包地址: ${walletAddress}`)
  console.log(`   测试网: ${isTestnet ? '是' : '否'}\n`)

  // 创建实时监控服务
  const monitor = new RealtimeMonitorService({
    walletAddress,
    isTestnet,
    reconnectInterval: 5000,
  })

  // 监听事件
  monitor.on('connected', () => {
    console.log('✅ WebSocket 已连接')
  })

  monitor.on('disconnected', () => {
    console.log('⚠️  WebSocket 已断开')
  })

  monitor.on('error', error => {
    console.error('❌ WebSocket 错误:', error)
  })

  monitor.on('position:update', position => {
    console.log('\n📊 仓位更新:')
    console.log(`   币种: ${position.symbol}`)
    console.log(`   大小: ${position.size}`)
    console.log(`   入场价: $${position.entryPrice.toFixed(2)}`)
    console.log(`   杠杆: ${position.leverage.toFixed(1)}x`)
    console.log(`   未实现盈亏: $${position.unrealizedPnl.toFixed(2)}`)
    console.log(`   已用保证金: $${position.marginUsed.toFixed(2)}`)
    if (position.liquidationPrice) {
      console.log(`   清算价格: $${position.liquidationPrice.toFixed(2)}`)
    }
  })

  monitor.on('position:alert', alert => {
    console.log(`\n⚠️  仓位警告 [${alert.type}]:`)
    console.log(`   币种: ${alert.symbol}`)
    console.log(`   消息: ${alert.message}`)
  })

  monitor.on('price:update', price => {
    console.log(`💰 价格更新: ${price.symbol} = $${price.price.toFixed(2)}`)
  })

  // 创建 Agent 集成（测试模式 - 不实际发送到 Agent）
  const positionIntegration = PositionAgentIntegration.getInstance(monitor, {
    enableAlerts: true,
    highProfitThreshold: 20,
    highLossThreshold: -15,
    liquidationDistanceThreshold: 10,
    enableAutoSuggestions: true,
  })

  console.log('🔧 初始化 Agent 集成...')
  positionIntegration.initialize()

  try {
    // 启动监控
    console.log('🚀 启动实时监控...\n')
    await monitor.start()

    // 等待一段时间以接收数据
    console.log('⏳ 监控中... (按 Ctrl+C 停止)\n')
    console.log('-------------------------------------------')

    // 每30秒打印一次统计信息
    const statsInterval = setInterval(() => {
      const stats = monitor.getStats()
      console.log('\n📈 监控统计:')
      console.log(`   连接状态: ${stats.isConnected ? '✅ 已连接' : '❌ 未连接'}`)
      console.log(`   跟踪仓位数: ${stats.positionsTracked}`)
      console.log(`   跟踪价格数: ${stats.pricesTracked}`)

      if (stats.positions.length > 0) {
        console.log('\n   当前仓位:')
        for (const pos of stats.positions) {
          const pnlPercent = (pos.unrealizedPnl / pos.marginUsed) * 100
          console.log(
            `   - ${pos.symbol}: ${pos.size > 0 ? '做多' : '做空'} ${Math.abs(pos.size)}, ` +
              `PnL: ${pnlPercent > 0 ? '+' : ''}${pnlPercent.toFixed(2)}%`
          )
        }
      }

      if (stats.prices.length > 0) {
        console.log('\n   当前价格:')
        for (const price of stats.prices) {
          console.log(`   - ${price.symbol}: $${price.price.toFixed(2)}`)
        }
      }

      console.log('\n-------------------------------------------')
    }, 30000)

    // 优雅退出
    process.on('SIGINT', async () => {
      console.log('\n\n🛑 收到退出信号...')
      clearInterval(statsInterval)

      console.log('🔌 停止监控服务...')
      await monitor.stop()

      console.log('🔌 停止 Agent 集成...')
      positionIntegration.shutdown()

      console.log('✅ 测试完成')
      process.exit(0)
    })

    // 保持运行
    await new Promise(() => {})
  } catch (error) {
    console.error('❌ 测试失败:', error)
    process.exit(1)
  }
}

// 运行测试
testRealtimeMonitoring().catch(error => {
  console.error('❌ 启动测试失败:', error)
  process.exit(1)
})
