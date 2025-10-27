#!/usr/bin/env tsx
/**
 * 端到端测试：通过 Agent 工具更新交易参数
 */

import { mastra } from '../src/server/mastra/index'
import { getWorkingMemory } from '../src/server/mastra/utils/working-memory-simple'

async function test() {
  console.log('🧪 Testing Trading Parameters Tool (E2E)\n')

  const threadId = 'shared-agent-thread'
  const resourceId = 'shared-agent'

  try {
    const agent = mastra.getAgent('tradingAgent')
    if (!agent) {
      console.error('❌ Agent not found')
      process.exit(1)
    }

    const tools = agent.getTools()
    const toolsArray = Array.isArray(tools) ? tools : Object.values(tools)
    const getTool = toolsArray.find((t: any) => t.id === 'get_trading_parameters')
    const updateTool = toolsArray.find((t: any) => t.id === 'update_trading_parameters')

    if (!getTool || !updateTool) {
      console.error('❌ Tools not found')
      process.exit(1)
    }

    // Test 1: Get current params using tool
    console.log('📊 Test 1: Get trading parameters via tool')
    const getResult1 = await getTool.execute({
      context: { thread: threadId },
      category: 'all',
    })
    console.log('✅ Result:', getResult1.success ? 'success' : 'failed')
    if (getResult1.success) {
      console.log('   minSignalConfidence:', getResult1.data.parameters.minSignalConfidence)
      console.log('   maxTradeSize:', getResult1.data.parameters.maxTradeSize)
    }

    // Test 2: Update params using tool
    console.log('\n✏️  Test 2: Update parameters via tool')
    const updateResult = await updateTool.execute({
      context: { thread: threadId },
      minSignalConfidence: 40,
      maxTradeSize: 250,
      reason: 'E2E测试更新',
    })
    console.log('✅ Result:', updateResult.success ? 'success' : 'failed')
    if (updateResult.success) {
      console.log('   Message:', updateResult.message)
    } else {
      console.log('   Error:', updateResult.error)
    }

    // Test 3: Verify via tool
    console.log('\n🔍 Test 3: Verify update via tool')
    const getResult2 = await getTool.execute({
      context: { thread: threadId },
      category: 'all',
    })
    console.log('✅ Result:', getResult2.success ? 'success' : 'failed')
    if (getResult2.success) {
      console.log('   minSignalConfidence:', getResult2.data.parameters.minSignalConfidence)
      console.log('   maxTradeSize:', getResult2.data.parameters.maxTradeSize)
    }

    // Test 4: Verify via direct DB access
    console.log('\n🔍 Test 4: Verify via direct access')
    const memory = await getWorkingMemory(threadId, resourceId)
    console.log('✅ From DB:', {
      minSignalConfidence: memory.tradingParameters.minSignalConfidence,
      maxTradeSize: memory.tradingParameters.maxTradeSize,
    })

    const isCorrect =
      memory.tradingParameters.minSignalConfidence === 40 &&
      memory.tradingParameters.maxTradeSize === 250

    if (isCorrect) {
      console.log('\n✅✅✅ All E2E tests passed! ✅✅✅')
      console.log('\n🎉 交易参数工具已修复，可以正常使用！')
      process.exit(0)
    } else {
      console.log("\n❌ Values don't match expected")
      process.exit(1)
    }
  } catch (error) {
    console.error('❌ Test failed:', error)
    process.exit(1)
  }
}

test()
