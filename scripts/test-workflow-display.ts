/**
 * 测试工作流可视化显示
 * 发送一条消息给 Agent，触发工具调用，查看摘要显示
 */

async function testWorkflowDisplay() {
  try {
    console.log('📤 发送测试消息给 Agent...')

    const response = await fetch('http://localhost:3000/api/t/persistentAgent.sendMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: '帮我查看一下当前的投资组合情况',
        source: 'user',
      }),
    })

    const data = await response.json()
    console.log('✅ 消息已入队:', data)

    console.log('\n等待 Agent 处理...')
    console.log('请打开浏览器查看工作流可视化效果: http://localhost:3000/persistent-agent')
  } catch (error) {
    console.error('❌ 测试失败:', error)
  }
}

testWorkflowDisplay()
