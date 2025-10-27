import { MastraService } from './mastra'
import { initializeDatabase } from './db'
import { tradingBotIntegration } from './services/trading-bot-integration'
import { getScheduler } from './services/market-signal/scheduler.service'
import { marketSignalAgentIntegration } from './services/market-signal/agent-integration'
import { initWorkingMemoryTable } from './mastra/utils/working-memory-simple'
import { RealtimeMonitorService } from './services/realtime-monitor.service'
import {
  PositionAgentIntegration,
  getPositionAlertConfigFromEnv,
} from './services/position-agent-integration'
import { InfoClient, HttpTransport } from '@nktkas/hyperliquid'

export async function server() {
  // Initialize database
  try {
    await initializeDatabase()
    await initWorkingMemoryTable()
  } catch (error) {
    console.error('Failed to initialize database:', error)
  }

  // Initialize Mastra
  MastraService._getInstance()

  // Initialize trading bot integration
  // This will connect trading bot events to the persistent agent
  tradingBotIntegration.initialize()
  console.log('✅ Trading bot integration initialized')

  // Market signal agent integration is auto-initialized on import
  console.log('✅ Market signal agent integration ready')

  // Initialize market signal scheduler
  try {
    const scheduler = getScheduler({
      coinGeckoApiKey: process.env.COINGECKO_API_KEY,
      scanInterval: process.env.SIGNAL_SCAN_CRON || '* * * * *', // 默认每分钟
      monitoredSymbols: process.env.SIGNAL_MONITORED_SYMBOLS?.split(',') || [
        'bitcoin',
        'ethereum',
        'solana',
      ],
    })

    // 监听信号事件
    scheduler.on('signal:detected', signal => {
      console.log(`📊 [Signal] ${signal.symbol} ${signal.action} - ${signal.reason}`)
    })

    scheduler.on('scan:completed', data => {
      console.log(
        `✓ [Scan] Completed in ${data.duration}ms - Signals: ${data.signalCount}, Snapshots: ${data.snapshotCount}`
      )
    })

    // 启动调度器
    scheduler.start()
    console.log('✅ Market signal scheduler started')
  } catch (error) {
    console.error('❌ Failed to start market signal scheduler:', error)
  }

  // Initialize realtime position monitoring
  try {
    const walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS
    const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

    if (!walletAddress) {
      console.log('⚠️  HYPERLIQUID_WALLET_ADDRESS not set, skipping realtime monitoring')
    } else {
      // 创建 Hyperliquid InfoClient
      const transport = new HttpTransport({ isTestnet })
      const infoClient = new InfoClient({ transport })

      // 创建实时监控服务
      const realtimeMonitor = new RealtimeMonitorService(
        {
          walletAddress,
          isTestnet,
          pollInterval: 5000, // 每 5 秒轮询一次
        },
        infoClient
      )

      // 创建 Agent 集成
      const positionIntegration = PositionAgentIntegration.getInstance(
        realtimeMonitor,
        getPositionAlertConfigFromEnv()
      )

      // 初始化集成
      positionIntegration.initialize()

      // 启动实时监控
      await realtimeMonitor.start()

      console.log('✅ Realtime position monitoring started')
      console.log('✅ Position agent integration initialized')

      // 定期清理过期警告（每小时）
      setInterval(
        () => {
          positionIntegration.cleanupOldAlerts()
        },
        60 * 60 * 1000
      )
    }
  } catch (error) {
    console.error('❌ Failed to start realtime monitoring:', error)
    console.error('   Continuing without realtime monitoring...')
  }
}
