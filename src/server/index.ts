import { MastraService } from './mastra'
import { initializeDatabase } from './db'
import { tradingBotIntegration } from './services/trading-bot-integration'
import { getScheduler } from './services/market-signal/scheduler.service'
import { marketSignalAgentIntegration } from './services/market-signal/agent-integration'
import { initWorkingMemoryTable } from './mastra/utils/working-memory-simple'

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
      monitoredSymbols:
        process.env.SIGNAL_MONITORED_SYMBOLS?.split(',') || ['bitcoin', 'ethereum', 'solana'],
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
}
