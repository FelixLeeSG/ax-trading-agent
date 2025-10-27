/**
 * 测试消息合并功能
 *
 * 这个脚本会向 PersistentAgentService 队列中快速添加多条消息，
 * 然后观察它们是否被合并处理
 */

import { PersistentAgentService } from '../src/server/services/persistent-agent-service'

async function testMessageMerge() {
  console.log('🧪 开始测试消息合并功能...\n')

  const agentService = PersistentAgentService.getInstance()

  // 监听事件
  agentService.on('message-enqueued', (msg: any) => {
    console.log(`📥 消息入队: ${msg.id} (${msg.source})`)
  })

  agentService.on('processing-start', (data: any) => {
    console.log(`🔄 开始处理: ${data.messageId}`)
    if (data.merged) {
      console.log(`   合并了 ${data.messageCount} 条消息`)
    }
  })

  agentService.on('message', (msg: any) => {
    if (msg.role === 'assistant') {
      console.log(`🤖 AI 响应: ${msg.content.substring(0, 100)}...`)
      if (msg.metadata?.merged) {
        console.log(`   ✓ 这是合并处理的结果`)
        console.log(`   ✓ 原始消息数: ${msg.metadata.originalMessageCount}`)
        console.log(`   ✓ 原始消息ID: ${msg.metadata.originalMessageIds?.join(', ')}`)
      }
    }
  })

  agentService.on('complete', (data: any) => {
    console.log(`✅ 处理完成: ${data.messageId}\n`)
  })

  agentService.on('error', (error: any) => {
    console.error(`❌ 错误: ${error.error}`)
  })

  // 快速添加多条消息到队列（模拟累积的信号）
  console.log('📤 快速添加5条消息到队列...\n')

  await agentService.enqueueMessage(
    '请检查一下 BTC 的当前价格',
    'user'
  )

  await agentService.enqueueMessage(
    '【市场信号】ETH 价格突破关键阻力位',
    'system'
  )

  await agentService.enqueueMessage(
    '【市场信号】SOL 成交量异常放大',
    'system'
  )

  await agentService.enqueueMessage(
    '我想知道现在有哪些持仓',
    'user'
  )

  await agentService.enqueueMessage(
    '【市场信号】BTC 出现大额转账',
    'trading-bot'
  )

  // 检查队列状态
  const status = agentService.getQueueStatus()
  console.log('\n📊 队列状态:', status)
  console.log('\n⏳ 等待 Agent 处理...\n')

  // 等待一段时间让 Agent 处理完成
  await new Promise(resolve => setTimeout(resolve, 30000))

  console.log('\n✅ 测试完成')
  process.exit(0)
}

// 运行测试
testMessageMerge().catch(error => {
  console.error('❌ 测试失败:', error)
  process.exit(1)
})
