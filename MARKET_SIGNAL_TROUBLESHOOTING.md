# 市场信号自动触发问题排查和解决方案

## 问题描述

线上 5 分钟没有触发行情自动整理触发 Agent 的逻辑。

## 系统工作原理

### 正常流程

1. **市场扫描调度器** (`MarketSignalScheduler`) 每分钟扫描市场
2. 检测到信号后发出 `signal:detected` 事件
3. **信号通知器** (`SignalNotifier`) 监听该事件
4. 根据配置条件判断是否推送信号给 Agent
5. 满足条件的信号通过消息队列发送给 `PersistentAgentService`
6. Agent 收到信号并做出决策

### 关键配置参数

#### 调度器配置（环境变量）

- `SIGNAL_SCAN_CRON`: 扫描间隔，默认 `* * * * *`（每分钟）
- `SIGNAL_MONITORED_SYMBOLS`: 监控的币种，默认 `bitcoin,ethereum,solana`
- `COINGECKO_API_KEY`: CoinGecko API 密钥（可选但建议设置）

#### 通知器配置（环境变量）

- `SIGNAL_PUSH_ENABLED`: 是否启用信号推送，默认 `true`
- `SIGNAL_MIN_STRENGTH`: 最低强度，默认 `high`（可选：`low`, `medium`, `high`）
- `SIGNAL_MIN_SCORE`: 最低评分，默认 `60`
- `SIGNAL_PUSH_COOLDOWN`: 推送冷却时间（分钟），默认 `60`
- `SIGNAL_SUMMARY_ENABLED`: 是否启用定期摘要，默认 `true`
- `SIGNAL_SUMMARY_INTERVAL`: 摘要间隔（分钟），默认 `120`

## 可能的问题原因

### 1. 调度器未启动 ⚠️

**症状：** 数据库中没有新的信号记录

**原因：**

- 服务启动时调度器初始化失败
- `scheduler.start()` 没有被调用或调用失败

**验证方法：**

```bash
# 运行诊断脚本
npx tsx scripts/diagnose-market-signal.ts

# 检查调度器状态
# 应该看到 "isRunning: true"
```

**解决方法：**
确保在 [src/server/index.ts:49](src/server/index.ts#L49) 中 `scheduler.start()` 被正确调用。

### 2. 信号推送条件过于严格 📊

**症状：** 数据库中有信号记录，但 Agent 没有收到通知

**原因：**

- 默认配置只推送**高强度**（`high`）且**评分≥60**的信号
- 推送冷却时间为 60 分钟，同类型信号在 1 小时内不会重复推送

**验证方法：**

```bash
# 运行诊断脚本，查看最近的信号记录
npx tsx scripts/diagnose-market-signal.ts

# 查看是否有符合条件但未推送的信号
```

**解决方法：**
在 `.env` 文件中调整配置：

```bash
# 降低最低强度要求（推荐）
SIGNAL_MIN_STRENGTH=medium  # 或 low

# 降低最低评分要求（推荐）
SIGNAL_MIN_SCORE=40

# 缩短推送冷却时间（推荐）
SIGNAL_PUSH_COOLDOWN=30  # 30分钟
```

### 3. CoinGecko API 调用失败 🌐

**症状：** 调度器运行但扫描失败，日志中有错误信息

**原因：**

- 没有设置 API key，受到速率限制
- 网络连接问题
- API key 无效或额度用尽

**验证方法：**

```bash
# 检查环境变量
echo $COINGECKO_API_KEY

# 查看服务器日志
# 寻找 "[Scheduler] Market scan failed" 相关错误
```

**解决方法：**
在 `.env` 文件中设置 API key：

```bash
COINGECKO_API_KEY=your_api_key_here
```

申请免费 API key：https://www.coingecko.com/en/api

### 4. 数据库连接问题 💾

**症状：** 调度器运行但信号无法保存到数据库

**原因：**

- 数据库连接失败
- 表结构不存在或不正确

**验证方法：**

```bash
# 检查数据库文件
ls -lh /data/production.db  # 生产环境
ls -lh /data/local.db       # 本地环境

# 运行诊断脚本
npx tsx scripts/diagnose-market-signal.ts
```

**解决方法：**

```bash
# 重新初始化数据库
pnpm run db:push
```

### 5. 通知器未连接到调度器 🔌

**症状：** 信号被检测到但 Agent 没有收到

**原因：**

- `marketSignalAgentIntegration.initialize()` 没有被调用
- 事件监听器没有正确注册

**验证方法：**
查看启动日志，应该看到：

```
✅ Market signal agent integration initialized
[SignalNotifier] Connected to scheduler
```

**解决方法：**
确保 [src/server/services/market-signal/agent-integration.ts:166](src/server/services/market-signal/agent-integration.ts#L166) 中的自动初始化代码存在。

## 快速诊断步骤

### 1. 运行诊断脚本

```bash
npx tsx scripts/diagnose-market-signal.ts
```

这个脚本会自动检查：

- ✅ 数据库连接
- ✅ 调度器状态
- ✅ Agent 集成配置
- ✅ 最近的信号记录
- ✅ 环境变量配置
- ✅ 手动触发扫描测试

### 2. 查看服务器日志

关键日志标签：

- `[Scheduler]`: 调度器相关日志
- `[SignalNotifier]`: 通知器相关日志
- `[AgentIntegration]`: Agent 集成相关日志

### 3. 检查数据库记录

```typescript
// 查询最近的信号
import { SignalRepository } from './src/server/db/signal-repository'

const signals = await SignalRepository.getSignals({
  limit: 10,
  orderBy: 'created_at',
  order: 'DESC',
})

console.log(signals)
```

## 推荐的生产环境配置

在 `.env` 文件中添加：

```bash
# CoinGecko API（推荐设置）
COINGECKO_API_KEY=your_api_key_here

# 扫描配置
SIGNAL_SCAN_CRON=*/2 * * * *  # 每2分钟扫描一次（降低 API 调用频率）
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana,binancecoin

# 推送配置（推荐：更宽松的条件）
SIGNAL_PUSH_ENABLED=true
SIGNAL_MIN_STRENGTH=medium     # 推送中等及以上强度的信号
SIGNAL_MIN_SCORE=40            # 评分 40 以上即推送
SIGNAL_PUSH_COOLDOWN=30        # 30 分钟冷却时间

# 摘要配置
SIGNAL_SUMMARY_ENABLED=true
SIGNAL_SUMMARY_INTERVAL=60     # 每小时生成一次摘要
```

## 验证修复

### 1. 重启服务

```bash
# 应用新的环境变量
pnpm run dev  # 或 pnpm start
```

### 2. 观察日志

应该看到：

```
✅ Market signal scheduler started
[Scheduler] Running market scan...
[Scheduler] Saved X signals to database
[SignalNotifier] Pushed signal to agent: BTC buy - REQUIRES ACTION
```

### 3. 检查 Agent 是否收到消息

打开 Agent 界面（`/persistent-agent`），应该看到来自系统的信号通知消息。

### 4. 手动触发测试

```bash
# 手动触发一次扫描
npx tsx scripts/test-agent-integration.ts
```

或者通过 API 调用：

```typescript
// 使用 tRPC
await trpc.marketSignal.triggerScan.mutate()
```

## 监控和调试

### 启用详细日志

所有关键操作都有 console.log 输出，关注以下标签：

- `[Scheduler]`: 市场扫描和信号检测
- `[SignalNotifier]`: 信号推送逻辑
- `[AgentIntegration]`: Agent 消息发送
- `📊 [Signal]`: 检测到的信号
- `✓ [Scan]`: 扫描完成

### 查看调度器状态 API

```typescript
// 获取调度器状态
const status = await trpc.marketSignal.getSchedulerStatus.query()

// 启动/停止调度器
await trpc.marketSignal.startScheduler.mutate()
await trpc.marketSignal.stopScheduler.mutate()

// 手动触发扫描
await trpc.marketSignal.triggerScan.mutate()
```

## 常见问题 FAQ

### Q1: 为什么 5 分钟都没有收到信号？

**A:** 可能的原因：

1. **推送冷却时间**：默认 60 分钟冷却，同类型信号不会重复推送
2. **信号强度不够**：默认只推送高强度信号，可能当前市场没有高强度信号
3. **调度器未运行**：运行诊断脚本检查

**建议：** 降低 `SIGNAL_MIN_STRENGTH` 到 `medium` 或 `low`

### Q2: Agent 收到太多信号怎么办？

**A:** 调整配置：

```bash
SIGNAL_MIN_STRENGTH=high      # 提高最低强度
SIGNAL_MIN_SCORE=70           # 提高最低评分
SIGNAL_PUSH_COOLDOWN=120      # 延长冷却时间到2小时
```

### Q3: 如何查看历史信号？

**A:** 使用 tRPC API：

```typescript
const signals = await trpc.marketSignal.getSignals.query({
  limit: 50,
  symbol: 'bitcoin',
  action: 'buy',
})
```

### Q4: 如何手动触发 Agent 处理信号？

**A:** 使用 Agent 集成的手动摘要功能：

```bash
# 运行测试脚本
npx tsx scripts/test-agent-integration.ts
```

或者在代码中：

```typescript
import { marketSignalAgentIntegration } from './src/server/services/market-signal/agent-integration'
marketSignalAgentIntegration.triggerSummary()
```

## 下一步

1. ✅ 运行诊断脚本：`npx tsx scripts/diagnose-market-signal.ts`
2. ✅ 根据诊断结果调整配置
3. ✅ 重启服务
4. ✅ 观察日志和 Agent 界面
5. ✅ 如果问题仍然存在，查看服务器完整日志

## 相关文件

- [scheduler.service.ts](src/server/services/market-signal/scheduler.service.ts) - 市场扫描调度器
- [signal-notifier.service.ts](src/server/services/market-signal/signal-notifier.service.ts) - 信号通知器
- [agent-integration.ts](src/server/services/market-signal/agent-integration.ts) - Agent 集成
- [persistent-agent-service.ts](src/server/services/persistent-agent-service.ts) - 持久化 Agent 服务
- [src/server/index.ts](src/server/index.ts) - 服务启动入口
