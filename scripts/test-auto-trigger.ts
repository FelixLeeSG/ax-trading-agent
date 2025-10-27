#!/usr/bin/env tsx
/**
 * 测试交易 Agent 自动调起功能
 */

import { persistentAgent } from '../src/server/services/persistent-agent-service'

async function testAutoTrigger() {
  console.log('🧪 Testing Auto-Trigger Functionality\n')

  // 1. 显示自动调起状态
  console.log('📊 Initial Auto-Trigger Status:')
  const status = persistentAgent.getAutoTriggerStatus()
  console.log(JSON.stringify(status, null, 2))
  console.log('')

  // 2. 显示当前队列状态
  console.log('📋 Queue Status:')
  const queueStatus = persistentAgent.getQueueStatus()
  console.log(JSON.stringify(queueStatus, null, 2))
  console.log('')

  // 3. 监听事件
  console.log('👂 Listening for events...\n')

  persistentAgent.on('message-enqueued', (message) => {
    console.log('📥 Message Enqueued:', {
      id: message.id,
      source: message.source,
      content: message.content.substring(0, 100) + '...',
      metadata: message.metadata,
    })
  })

  persistentAgent.on('message', (message) => {
    console.log(`📨 Message [${message.role}]:`, message.content.substring(0, 100) + '...')
  })

  persistentAgent.on('chunk', (data) => {
    // 只显示第一个chunk
    if (data.chunk && !data.chunk.includes('...')) {
      process.stdout.write('.')
    }
  })

  persistentAgent.on('complete', (data) => {
    console.log('\n✅ Response Complete:', {
      messageId: data.messageId,
      contentLength: data.response.content.length,
      toolCallCount: data.response.toolCalls?.length || 0,
    })
  })

  persistentAgent.on('tool-call', (data) => {
    console.log('🔧 Tool Call:', {
      toolId: data.toolCall.toolId,
      summary: data.toolCall.metadata?.summary || 'No summary',
    })
  })

  persistentAgent.on('error', (error) => {
    console.error('❌ Error:', error)
  })

  // 4. 等待足够的时间来观察自动调起
  console.log('⏳ Waiting for auto-trigger...')
  console.log(`   (Will trigger after ${status.inactivityThreshold / 1000}s of inactivity)`)
  console.log('   Press Ctrl+C to exit\n')

  // 定期显示状态
  const statusInterval = setInterval(() => {
    const currentStatus = persistentAgent.getAutoTriggerStatus()
    const secondsSinceLastActivity = Math.floor(currentStatus.timeSinceLastActivity / 1000)
    const secondsUntilTrigger = Math.floor(currentStatus.willTriggerIn / 1000)

    console.log(
      `⏱️  Status: ${secondsSinceLastActivity}s since last activity, ` +
        `will trigger in ${secondsUntilTrigger}s`
    )
  }, 10000) // 每 10 秒显示一次

  // 保持进程运行
  await new Promise(() => {}) // 永不解决的 Promise
}

// 运行测试
testAutoTrigger().catch(error => {
  console.error('Test failed:', error)
  process.exit(1)
})
