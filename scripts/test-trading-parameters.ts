#!/usr/bin/env tsx
/**
 * 测试交易参数管理功能
 */

import { persistentAgent } from '../src/server/services/persistent-agent-service'

async function testTradingParameters() {
  console.log('🧪 Testing Trading Parameters Management\n')

  try {
    // 1. 查看当前所有参数
    console.log('📊 Step 1: Get all trading parameters')
    await persistentAgent.enqueueMessage('请显示当前所有交易参数配置', 'user')
    await waitForProcessing()
    console.log('\n')

    // 2. 查看特定类别的参数
    console.log('📊 Step 2: Get risk management parameters')
    await persistentAgent.enqueueMessage('显示风险管理相关的参数', 'user')
    await waitForProcessing()
    console.log('\n')

    // 3. 更新部分参数
    console.log('✏️  Step 3: Update some parameters')
    await persistentAgent.enqueueMessage(
      '我想调整风险参数：将最小交易金额改为 30 USDT，最大交易金额改为 150 USDT，最大投资组合敞口改为 1500 USDT',
      'user'
    )
    await waitForProcessing()
    console.log('\n')

    // 4. 验证更新后的参数
    console.log('✅ Step 4: Verify updated parameters')
    await persistentAgent.enqueueMessage('显示更新后的风险管理参数', 'user')
    await waitForProcessing()
    console.log('\n')

    // 5. 更新信号过滤参数
    console.log('✏️  Step 5: Update signal filtering parameters')
    await persistentAgent.enqueueMessage(
      '将最低信号置信度提高到 75%，最低信号强度设置为 high',
      'user'
    )
    await waitForProcessing()
    console.log('\n')

    // 6. 查看最终配置
    console.log('📊 Step 6: Final configuration')
    await persistentAgent.enqueueMessage('显示所有交易参数的最终配置', 'user')
    await waitForProcessing()
    console.log('\n')

    console.log('✅ All tests completed successfully!')
    process.exit(0)
  } catch (error) {
    console.error('❌ Test failed:', error)
    process.exit(1)
  }
}

function waitForProcessing(): Promise<void> {
  return new Promise(resolve => {
    const checkInterval = setInterval(() => {
      const status = persistentAgent.getQueueStatus()
      if (!status.isProcessing && status.queueLength === 0) {
        clearInterval(checkInterval)
        setTimeout(resolve, 1000) // 额外等待1秒确保处理完成
      }
    }, 500)

    // 超时保护
    setTimeout(() => {
      clearInterval(checkInterval)
      resolve()
    }, 30000) // 30秒超时
  })
}

// 监听事件
persistentAgent.on('message', message => {
  if (message.role === 'assistant') {
    console.log(
      `\n🤖 Agent: ${message.content.substring(0, 500)}${message.content.length > 500 ? '...' : ''}\n`
    )
  }
})

persistentAgent.on('tool-call', data => {
  console.log(`🔧 Tool: ${data.toolCall.toolId}`)
  if (data.toolCall.metadata?.summary) {
    console.log(`   ${data.toolCall.metadata.summary}`)
  }
})

persistentAgent.on('error', error => {
  console.error('❌ Error:', error)
})

// 运行测试
testTradingParameters()
