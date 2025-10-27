#!/usr/bin/env tsx
/**
 * 初始化 Working Memory 表
 */

import { initWorkingMemoryTable } from '../src/server/mastra/utils/working-memory-simple'

async function main() {
  console.log('🔧 Initializing Working Memory table...')
  await initWorkingMemoryTable()
  console.log('✅ Done!')
  process.exit(0)
}

main().catch(err => {
  console.error('❌ Error:', err)
  process.exit(1)
})
