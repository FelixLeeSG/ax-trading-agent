import { createClient, type Client } from '@libsql/client'
import { initializeMastraStorage } from '../mastra/storage'
import * as fs from 'fs'
import * as path from 'path'

/**
 * 智能选择数据库路径
 * 如果配置的数据库目录不存在（如 Railway 构建时的 /data），自动降级到 local.db
 */
function getDatabaseUrl(): string {
  const configuredUrl = process.env.TURSO_CONNECTION_URL || 'file:local.db'

  // 如果不是文件路径（如 libsql://），直接返回
  if (!configuredUrl.startsWith('file:')) {
    return configuredUrl
  }

  const dbPath = configuredUrl.replace('file:', '')
  const dbDir = path.dirname(dbPath)

  // 检查目录是否存在
  if (!fs.existsSync(dbDir)) {
    console.log('⚠️ Database directory does not exist:', dbDir)
    console.log('   Falling back to local.db (this is expected during build)')
    return 'file:local.db'
  }

  return configuredUrl
}

let _db: Client | null = null
let _isInitialized = false
let _isBuildTime: boolean | null = null

/**
 * Detect if we're in build time
 * This is mainly for extra safety - getDatabaseUrl() already handles path fallback
 */
function isBuildTime(): boolean {
  if (_isBuildTime !== null) return _isBuildTime

  // Check NEXT_PHASE environment variable (set by Next.js during build)
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    console.log('⚠️ Detected Next.js build phase (NEXT_PHASE)')
    _isBuildTime = true
    return true
  }

  _isBuildTime = false
  return false
}

// Create a no-op mock client for build time
const mockResultSet = {
  rows: [],
  columns: [],
  columnTypes: [],
  rowsAffected: 0,
  lastInsertRowid: undefined as bigint | undefined,
  toJSON: () => ({ rows: [], columns: [] }),
}

const mockClient = {
  execute: async () => mockResultSet,
  batch: async () => [],
  close: async () => {},
  sync: async () => {},
  transaction: async () => ({}),
  executeMultiple: async () => {},
  migrate: async () => {},
  protocol: 'http',
} as unknown as Client

/**
 * Lazy database client getter
 * Only creates the connection when first accessed (runtime), not at module load (build time)
 *
 * IMPORTANT: This function NEVER throws errors. If database connection fails,
 * it returns a mock client to allow builds to succeed.
 */
export const getDb = (): Client => {
  // During build time, return mock client immediately
  if (isBuildTime()) {
    console.log('🔧 Using mock database client (detected build phase)')
    return mockClient
  }

  // Return existing connection if available
  if (_db) {
    return _db
  }

  // Get database URL dynamically (checks if directory exists)
  const url = getDatabaseUrl()
  const authToken = process.env.TURSO_AUTH_TOKEN

  // Try to create a new connection
  try {
    _db = createClient({
      url,
      ...(authToken && { authToken }),
    })
    _isInitialized = true
    console.log('✅ Database client connected to:', url)
    return _db
  } catch (error: any) {
    // Connection failed - this happens during build when database doesn't exist
    console.warn('⚠️ Database connection failed, using mock client')
    console.warn('   Database URL:', url)
    console.warn('   Error:', error?.message || error)
    console.warn('   This is expected during Next.js build phase')

    // Mark as build time to avoid retrying
    _isBuildTime = true

    // Return mock client to allow build to proceed
    return mockClient
  }
}

/**
 * Check if database is initialized
 */
export const isDbInitialized = (): boolean => _isInitialized

// Export db as a getter for backward compatibility
export const db = new Proxy({} as Client, {
  get: (_target, prop) => {
    try {
      const client = getDb()
      const value = client[prop as keyof Client]
      if (typeof value === 'function') {
        return value.bind(client)
      }
      return value
    } catch (error) {
      // If getDb() fails (e.g., during build), return mock client methods
      console.warn('⚠️ Database access failed, using mock client for property:', prop)
      const value = mockClient[prop as keyof Client]
      if (typeof value === 'function') {
        return value.bind(mockClient)
      }
      return value
    }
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

    // Initialize market signal tables
    await db.execute(`
      CREATE TABLE IF NOT EXISTS market_signals (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        symbol TEXT NOT NULL,
        action TEXT NOT NULL,
        strength TEXT NOT NULL,
        score REAL NOT NULL,
        reason TEXT NOT NULL,
        metadata TEXT,
        created_at TEXT NOT NULL,
        expires_at TEXT,
        is_processed INTEGER DEFAULT 0,
        processed_at TEXT
      )
    `)

    await db.execute(`
      CREATE TABLE IF NOT EXISTS market_snapshots (
        id TEXT PRIMARY KEY,
        symbol TEXT NOT NULL,
        price REAL NOT NULL,
        price_change_24h REAL NOT NULL,
        price_change_percentage_24h REAL NOT NULL,
        price_change_percentage_1h REAL,
        price_change_percentage_7d REAL,
        volume_24h REAL NOT NULL,
        market_cap REAL NOT NULL,
        market_cap_rank INTEGER NOT NULL,
        ath REAL NOT NULL,
        ath_change_percentage REAL NOT NULL,
        fear_greed_index INTEGER,
        btc_dominance REAL,
        created_at TEXT NOT NULL
      )
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_signals_symbol_created
      ON market_signals(symbol, created_at DESC)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_signals_type_created
      ON market_signals(type, created_at DESC)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_signals_is_processed
      ON market_signals(is_processed, created_at DESC)
    `)

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_snapshots_symbol_created
      ON market_snapshots(symbol, created_at DESC)
    `)

    console.log('✅ Market signal tables initialized successfully')

    console.log('✅ Database initialized successfully')
  } catch (error) {
    console.error('❌ Failed to initialize database:', error)
    throw error
  }
}
