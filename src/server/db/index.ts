import { createClient, type Client } from '@libsql/client'
import { initializeMastraStorage } from '../mastra/storage'

const url = process.env.TURSO_CONNECTION_URL || 'file:local.db'
const authToken = process.env.TURSO_AUTH_TOKEN

let _db: Client | null = null

/**
 * Lazy database client getter
 * Only creates the connection when first accessed (runtime), not at module load (build time)
 */
export const getDb = (): Client => {
  if (!_db) {
    _db = createClient({
      url,
      ...(authToken && { authToken }),
    })
  }
  return _db
}

// Export db as a getter for backward compatibility
export const db = new Proxy({} as Client, {
  get: (_target, prop) => {
    const client = getDb()
    const value = client[prop as keyof Client]
    if (typeof value === 'function') {
      return value.bind(client)
    }
    return value
  },
})

// Initialize database schema
export async function initializeDatabase() {
  try {
    // Initialize trading tables
    await db.execute(`
      CREATE TABLE IF NOT EXISTS strategies (
        id TEXT PRIMARY KEY,
        strategy_code TEXT NOT NULL,
        symbol TEXT NOT NULL,
        status TEXT NOT NULL,
        archive_reason TEXT,
        amount_usdt REAL NOT NULL,
        leverage REAL NOT NULL,
        entry_type TEXT NOT NULL,
        entry_price REAL,
        take_profit_price REAL,
        stop_loss_price REAL,
        expire_at DATETIME,
        quantity REAL,
        avg_entry_price REAL,
        unrealized_pnl REAL NOT NULL DEFAULT 0,
        realized_pnl REAL NOT NULL DEFAULT 0,
        entry_fee REAL NOT NULL DEFAULT 0,
        exit_fee REAL NOT NULL DEFAULT 0,
        funding_fee REAL NOT NULL DEFAULT 0,
        idempotency_key TEXT UNIQUE NOT NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        closed_at DATETIME,
        created_by TEXT
      )
    `)

    await db.execute(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        strategy_id TEXT NOT NULL,
        hyperliquid_order_id TEXT,
        order_type TEXT NOT NULL,
        side TEXT NOT NULL,
        price REAL NOT NULL,
        quantity REAL NOT NULL,
        filled_quantity REAL NOT NULL,
        status TEXT NOT NULL,
        created_at DATETIME NOT NULL,
        updated_at DATETIME NOT NULL,
        FOREIGN KEY (strategy_id) REFERENCES strategies(id)
      )
    `)

    await db.execute(`
      CREATE TABLE IF NOT EXISTS trading_logs (
        id TEXT PRIMARY KEY,
        strategy_id TEXT,
        event_type TEXT NOT NULL,
        message TEXT,
        metadata TEXT,
        created_at DATETIME NOT NULL,
        FOREIGN KEY (strategy_id) REFERENCES strategies(id)
      )
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_strategies_status ON strategies(status)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_strategies_symbol ON strategies(symbol)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_strategies_created_at ON strategies(created_at)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_orders_strategy_id ON orders(strategy_id)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_trading_logs_strategy_id ON trading_logs(strategy_id)
    `)

    console.log('✅ Trading tables initialized successfully')

    // Initialize Mastra storage tables
    await initializeMastraStorage()

    console.log('✅ Database initialized successfully')
  } catch (error) {
    console.error('❌ Failed to initialize database:', error)
    throw error
  }
}
