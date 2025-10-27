/**
 * 市场信号系统诊断脚本
 * 检查为什么线上没有触发行情自动整理触发 Agent 的逻辑
 *
 * 运行方式：npx tsx scripts/diagnose-market-signal.ts
 */
import { getScheduler } from '../src/server/services/market-signal/scheduler.service'
import { getNotifier } from '../src/server/services/market-signal/signal-notifier.service'
import { marketSignalAgentIntegration } from '../src/server/services/market-signal/agent-integration'
import { persistentAgent } from '../src/server/services/persistent-agent-service'
import { SignalRepository } from '../src/server/db/signal-repository'
import { initializeDatabase } from '../src/server/db'

async function diagnose() {
  console.log('🔍 开始诊断市场信号系统...\n')

  try {
    // 1. 检查数据库连接
    console.log('1️⃣ 检查数据库连接...')
    try {
      await initializeDatabase()
      console.log('✅ 数据库连接正常\n')
    } catch (error) {
      console.error('❌ 数据库连接失败:', error)
      return
    }

    // 2. 检查调度器状态
    console.log('2️⃣ 检查调度器状态...')
    const scheduler = getScheduler()
    const schedulerStatus = scheduler.getStatus()
    console.log('调度器状态:', JSON.stringify(schedulerStatus, null, 2))

    if (!schedulerStatus.isRunning) {
      console.log('⚠️  警告：调度器没有运行！')
      console.log('   原因可能：')
      console.log('   - 服务启动时调度器没有被启动')
      console.log('   - 调度器启动失败但错误被忽略')
      console.log('   解决方法：检查 src/server/index.ts 中的 scheduler.start() 调用\n')
    } else {
      console.log('✅ 调度器正在运行\n')
    }

    // 3. 检查 Agent 集成配置
    console.log('3️⃣ 检查 Agent 集成配置...')
    const integrationConfig = marketSignalAgentIntegration.getConfig()
    console.log('集成配置:', JSON.stringify(integrationConfig, null, 2))

    // 检查配置是否合理
    if (integrationConfig.minStrength === 'high') {
      console.log('⚠️  注意：最低强度设置为 "high"，只会推送高强度信号')
      console.log('   如果市场没有高强度信号，Agent 不会收到通知\n')
    }

    if (integrationConfig.minScore >= 60) {
      console.log(
        '⚠️  注意：最低评分设置为',
        integrationConfig.minScore,
        '，评分低于此值的信号不会推送\n'
      )
    }

    if (integrationConfig.pushCooldown >= 60) {
      console.log('⚠️  注意：推送冷却时间为', integrationConfig.pushCooldown, '分钟')
      console.log('   同一类型信号在', integrationConfig.pushCooldown, '分钟内不会重复推送\n')
    }

    // 4. 检查最近的信号记录
    console.log('4️⃣ 检查最近的信号记录...')
    try {
      const recentSignals = await SignalRepository.getSignals({
        limit: 10,
        orderBy: 'created_at',
        order: 'DESC',
      })

      if (recentSignals.length === 0) {
        console.log('⚠️  警告：数据库中没有任何信号记录！')
        console.log('   可能原因：')
        console.log('   - 调度器没有运行')
        console.log('   - 市场扫描失败（API 调用失败）')
        console.log('   - 数据库写入失败\n')
      } else {
        console.log(`✅ 找到 ${recentSignals.length} 条最近的信号记录`)

        // 显示最近的信号
        console.log('\n最近的信号：')
        for (const signal of recentSignals.slice(0, 5)) {
          const isProcessed = signal.processed_action ? '✓' : '✗'
          console.log(
            `  ${isProcessed} [${signal.created_at.toISOString()}] ${signal.symbol} ${signal.action} - 强度: ${signal.strength}, 评分: ${signal.score}`
          )
        }

        // 检查是否有未处理的高强度信号
        const unprocessedHighSignals = recentSignals.filter(
          s => !s.processed_action && s.strength === 'high' && s.score >= integrationConfig.minScore
        )

        if (unprocessedHighSignals.length > 0) {
          console.log(`\n⚠️  发现 ${unprocessedHighSignals.length} 个未处理的高强度信号！`)
          console.log('   这些信号应该被推送给 Agent 但可能没有')
          console.log('   可能原因：')
          console.log('   - 通知器没有正确连接到调度器')
          console.log('   - Agent 消息队列处理失败')
          console.log('   - 推送冷却时间限制\n')
        }
      }
    } catch (error) {
      console.error('❌ 查询信号记录失败:', error)
    }

    // 5. 检查环境变量配置
    console.log('5️⃣ 检查环境变量配置...')
    const envVars = {
      COINGECKO_API_KEY: process.env.COINGECKO_API_KEY ? '✓ 已设置' : '✗ 未设置',
      SIGNAL_SCAN_CRON: process.env.SIGNAL_SCAN_CRON || '默认: * * * * * (每分钟)',
      SIGNAL_MONITORED_SYMBOLS:
        process.env.SIGNAL_MONITORED_SYMBOLS || '默认: bitcoin,ethereum,solana',
      SIGNAL_PUSH_ENABLED: process.env.SIGNAL_PUSH_ENABLED !== 'false' ? '✓ 启用' : '✗ 禁用',
      SIGNAL_MIN_STRENGTH: process.env.SIGNAL_MIN_STRENGTH || '默认: high',
      SIGNAL_MIN_SCORE: process.env.SIGNAL_MIN_SCORE || '默认: 60',
      SIGNAL_PUSH_COOLDOWN: process.env.SIGNAL_PUSH_COOLDOWN || '默认: 60 (分钟)',
      SIGNAL_SUMMARY_ENABLED: process.env.SIGNAL_SUMMARY_ENABLED !== 'false' ? '✓ 启用' : '✗ 禁用',
      SIGNAL_SUMMARY_INTERVAL: process.env.SIGNAL_SUMMARY_INTERVAL || '默认: 120 (分钟)',
    }
    console.log('环境变量:', JSON.stringify(envVars, null, 2))

    if (!process.env.COINGECKO_API_KEY) {
      console.log('\n⚠️  警告：COINGECKO_API_KEY 未设置！')
      console.log('   市场数据获取可能会受到 API 速率限制')
      console.log('   建议在 .env 文件中设置 COINGECKO_API_KEY\n')
    }

    // 6. 测试手动触发扫描
    console.log('6️⃣ 测试手动触发市场扫描...')
    console.log('正在扫描市场（这可能需要几秒钟）...')

    try {
      const scanResult = await scheduler.triggerScan()
      console.log('✅ 扫描完成:', JSON.stringify(scanResult, null, 2))

      if (scanResult.signals === 0) {
        console.log('⚠️  注意：本次扫描没有检测到任何信号')
        console.log('   可能原因：')
        console.log('   - 当前市场没有明显的交易机会')
        console.log('   - 信号检测阈值设置过高')
        console.log('   - API 调用失败\n')
      } else {
        console.log(`✅ 检测到 ${scanResult.signals} 个新信号\n`)
      }
    } catch (error) {
      console.error('❌ 手动扫描失败:', error)
      console.log('\n可能原因：')
      console.log('   - CoinGecko API 调用失败（检查 API key 或网络）')
      console.log('   - 数据库写入失败')
      console.log('   - 信号检测逻辑异常\n')
    }

    // 7. 检查通知器状态
    console.log('7️⃣ 检查通知器状态...')
    const notifier = getNotifier()
    const notifierConfig = notifier.getConfig()
    console.log('通知器配置:', JSON.stringify(notifierConfig, null, 2))
    console.log('')

    // 8. 总结和建议
    console.log('📋 诊断总结：')
    console.log('─────────────────────────────────────')

    const issues: string[] = []
    const recommendations: string[] = []

    if (!schedulerStatus.isRunning) {
      issues.push('调度器未运行')
      recommendations.push('启动调度器: scheduler.start()')
    }

    if (!process.env.COINGECKO_API_KEY) {
      issues.push('缺少 CoinGecko API key')
      recommendations.push('在 .env 文件中设置 COINGECKO_API_KEY')
    }

    if (integrationConfig.minStrength === 'high' && integrationConfig.minScore >= 60) {
      issues.push('信号推送条件较严格（只推送高强度且评分≥60的信号）')
      recommendations.push('考虑降低阈值：设置 SIGNAL_MIN_STRENGTH=medium 或 SIGNAL_MIN_SCORE=40')
    }

    if (integrationConfig.pushCooldown >= 60) {
      issues.push(`推送冷却时间较长（${integrationConfig.pushCooldown}分钟）`)
      recommendations.push('考虑缩短冷却时间：设置 SIGNAL_PUSH_COOLDOWN=30')
    }

    if (issues.length > 0) {
      console.log('\n❌ 发现的问题：')
      issues.forEach((issue, i) => console.log(`   ${i + 1}. ${issue}`))
    }

    if (recommendations.length > 0) {
      console.log('\n💡 建议的修复措施：')
      recommendations.forEach((rec, i) => console.log(`   ${i + 1}. ${rec}`))
    }

    if (issues.length === 0) {
      console.log('✅ 未发现明显问题，系统配置看起来正常')
      console.log('\n如果 5 分钟后仍未收到信号，可能是因为：')
      console.log('   - 当前市场没有符合条件的交易信号')
      console.log('   - 推送冷却时间限制（同类型信号 60 分钟内不会重复推送）')
      console.log('   - 建议查看服务器日志中的 [Scheduler] 和 [SignalNotifier] 相关日志')
    }

    console.log('\n─────────────────────────────────────')
    console.log('🔍 诊断完成！')
  } catch (error) {
    console.error('❌ 诊断过程中发生错误:', error)
  }

  process.exit(0)
}

diagnose()
