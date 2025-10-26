/**
 * Database Migration Script
 *
 * 使用方法:
 * npx tsx scripts/migrate-db.ts
 *
 * 此脚本会初始化所有数据库表，包括:
 * - Trading 表 (strategies, orders, trading_logs)
 * - Mastra 存储表 (mastra_sessions, mastra_conversations, mastra_executions)
 */

import { initializeDatabase } from '../src/server/db';

async function migrate() {
  try {
    console.log('🚀 Starting database migration...\n');

    await initializeDatabase();

    console.log('\n✅ Database migration completed successfully!');
    console.log('\nTables created:');
    console.log('  - strategies (trading strategies)');
    console.log('  - orders (trading orders)');
    console.log('  - trading_logs (trading event logs)');
    console.log('  - mastra_sessions (Mastra agent sessions)');
    console.log('  - mastra_conversations (chat history)');
    console.log('  - mastra_executions (agent execution logs)');

    process.exit(0);
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

migrate();
