import { MastraService } from './mastra'
import { initializeDatabase } from './db'
import { tradingBotIntegration } from './services/trading-bot-integration'

export async function server() {
  // Initialize database
  try {
    await initializeDatabase()
  } catch (error) {
    console.error('Failed to initialize database:', error)
  }

  // Initialize Mastra
  MastraService._getInstance()

  // Initialize trading bot integration
  // This will connect trading bot events to the persistent agent
  tradingBotIntegration.initialize()
  console.log('✅ Server initialized with persistent agent integration')
}
