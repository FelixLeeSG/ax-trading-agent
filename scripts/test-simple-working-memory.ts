#!/usr/bin/env tsx
/**
 * 测试简化版 Working Memory
 */

import {
  getWorkingMemory,
  updateWorkingMemory,
} from '../src/server/mastra/utils/working-memory-simple'

async function test() {
  console.log('🧪 Testing Simple Working Memory\n')

  const threadId = 'test-' + Date.now()
  const resourceId = 'test-agent'

  try {
    // Test 1: Get default
    console.log('📊 Test 1: Get default memory')
    const memory1 = await getWorkingMemory(threadId, resourceId)
    console.log('✅ Got:', {
      minSignalConfidence: memory1.tradingParameters.minSignalConfidence,
      maxTradeSize: memory1.tradingParameters.maxTradeSize,
    })

    // Test 2: Update
    console.log('\n✏️  Test 2: Update parameters')
    await updateWorkingMemory(threadId, resourceId, {
      tradingParameters: {
        ...memory1.tradingParameters,
        minSignalConfidence: 50,
        maxTradeSize: 200,
      },
    })
    console.log('✅ Updated')

    // Test 3: Verify
    console.log('\n🔍 Test 3: Verify update')
    const memory2 = await getWorkingMemory(threadId, resourceId)
    console.log('✅ Got:', {
      minSignalConfidence: memory2.tradingParameters.minSignalConfidence,
      maxTradeSize: memory2.tradingParameters.maxTradeSize,
    })

    const isCorrect =
      memory2.tradingParameters.minSignalConfidence === 50 &&
      memory2.tradingParameters.maxTradeSize === 200

    if (isCorrect) {
      console.log('\n✅ All tests passed!')
      process.exit(0)
    } else {
      console.log("\n❌ Values don't match!")
      process.exit(1)
    }
  } catch (error) {
    console.error('❌ Test failed:', error)
    process.exit(1)
  }
}

test()
