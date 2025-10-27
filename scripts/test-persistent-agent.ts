/**
 * 测试持久化 Agent 的消息处理流程
 */

import { persistentAgent } from '../src/server/services/persistent-agent-service'

async function testPersistentAgent() {
  console.log('🧪 开始测试持久化 Agent...\n')

  // 监听所有事件
  persistentAgent.on('message-enqueued', (data) => {
    console.log('📥 Message enqueued:', data)
  })

  persistentAgent.on('processing-start', (data) => {
    console.log('🚀 Processing start:', data)
  })

  persistentAgent.on('message', (message) => {
    console.log('📨 Message:', {
      id: message.id,
      role: message.role,
      content: message.content.substring(0, 100) + '...',
    })
  })

  persistentAgent.on('chunk', (data) => {
    console.log('📝 Chunk:', data.chunk.substring(0, 50))
  })

  persistentAgent.on('tool-call', (data) => {
    console.log('🔧 Tool call:', {
      messageId: data.messageId,
      toolId: data.toolCall.toolId,
      input: data.toolCall.input,
    })
  })

  persistentAgent.on('complete', (data) => {
    console.log('✅ Complete:', {
      messageId: data.messageId,
      content: data.response.content.substring(0, 100) + '...',
      toolCallCount: data.response.toolCalls?.length || 0,
    })
  })

  persistentAgent.on('error', (error) => {
    console.error('❌ Error:', error)
  })

  // 发送测试消息
  console.log('📤 发送测试消息...\n')
  const messageId = await persistentAgent.enqueueMessage('你好，请帮我查看当前持仓', 'user')
  console.log(`✅ 消息已入队: ${messageId}\n`)

  // 等待处理完成
  await new Promise(resolve => {
    persistentAgent.once('complete', () => {
      console.log('\n✅ 测试完成！')
      resolve(true)
    })
  })

  // 延迟一秒后退出
  setTimeout(() => {
    console.log('\n👋 退出测试...')
    process.exit(0)
  }, 1000)
}

// 处理未捕获的错误
process.on('unhandledRejection', (error) => {
  console.error('❌ Unhandled rejection:', error)
  process.exit(1)
})

// 运行测试
testPersistentAgent().catch((error) => {
  console.error('❌ 测试失败:', error)
  process.exit(1)
})
