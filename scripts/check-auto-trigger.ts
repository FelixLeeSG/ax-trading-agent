/**
 * 检查自动触发（Auto-trigger）状态
 * 运行方式：npx tsx scripts/check-auto-trigger.ts
 */
import { persistentAgent } from '../src/server/services/persistent-agent-service'

async function checkAutoTrigger() {
  console.log('🔍 检查自动触发状态...\n')

  // 获取自动触发状态
  const status = persistentAgent.getAutoTriggerStatus()

  console.log('📊 自动触发配置：')
  console.log('─────────────────────────────────────')
  console.log(`✓ 是否启用: ${status.enabled ? '是' : '否'}`)
  console.log(`✓ 上次活动时间: ${status.lastActivityTime.toISOString()}`)
  console.log(
    `✓ 距离上次活动: ${Math.floor(status.timeSinceLastActivity / 1000)}秒 (${Math.floor(status.timeSinceLastActivity / 60000)}分钟)`
  )
  console.log(
    `✓ 触发阈值: ${Math.floor(status.inactivityThreshold / 1000)}秒 (${Math.floor(status.inactivityThreshold / 60000)}分钟)`
  )
  console.log(
    `✓ 距离下次触发: ${Math.floor(status.willTriggerIn / 1000)}秒 (${Math.floor(status.willTriggerIn / 60000)}分钟)`
  )
  console.log('─────────────────────────────────────\n')

  // 分析
  const thresholdMinutes = status.inactivityThreshold / 60000
  const timeSinceMinutes = status.timeSinceLastActivity / 60000

  if (thresholdMinutes > 5) {
    console.log('⚠️  警告：触发阈值被设置为', thresholdMinutes, '分钟！')
    console.log('   期望值：5 分钟')
    console.log('   实际值：', thresholdMinutes, '分钟')
    console.log('')
    console.log('💡 建议修改：')
    console.log('   在 src/server/services/persistent-agent-service.ts:75')
    console.log('   将 inactivityThreshold 从 1800000 改为 300000')
    console.log('')
  }

  if (timeSinceMinutes < thresholdMinutes) {
    console.log(`ℹ️  当前距离上次活动 ${timeSinceMinutes.toFixed(1)} 分钟`)
    console.log(`   还需等待 ${(thresholdMinutes - timeSinceMinutes).toFixed(1)} 分钟才会自动触发`)
  } else {
    console.log('✅ 已经超过触发阈值，下次检查时将会自动触发 Agent')
  }

  console.log('\n📝 说明：')
  console.log('   - 自动触发每 5 分钟检查一次')
  console.log(`   - 当距离上次活动超过 ${thresholdMinutes} 分钟时触发`)
  console.log('   - 触发时会获取市场行情并发送给 Agent')

  process.exit(0)
}

checkAutoTrigger()
