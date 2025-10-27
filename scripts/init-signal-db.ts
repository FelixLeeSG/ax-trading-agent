/**
 * 初始化市场信号数据库表
 * 运行方式：npx tsx scripts/init-signal-db.ts
 */
import { db } from '../src/server/db'

async function initDatabase() {
  console.log('Creating market signal tables...')

  try {
    // 1. 市场信号表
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
    console.log('✓ Created market_signals table')

    // 2. 市场快照表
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
    console.log('✓ Created market_snapshots table')

    // 3. 创建索引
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

    console.log('✓ Created indexes')

    console.log('\n✅ Database initialization completed successfully!')
  } catch (error) {
    console.error('❌ Database initialization failed:', error)
    throw error
  }
}

// 运行初始化
initDatabase()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
