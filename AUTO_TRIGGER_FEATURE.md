# 交易 Agent 自动调起功能

## 功能概述

为交易 Agent 服务添加了自动调起机制，确保即使没有用户交互，Agent 也能定期获取最新市场行情并进行分析，避免错过重要的交易机会。

## 工作原理

### 核心机制

1. **活动时间跟踪**
   - 系统记录每次消息处理的时间戳（`lastActivityTime`）
   - 每当处理新消息时，自动更新此时间戳

2. **定时检查**
   - 每 30 秒检查一次距离上次活动的时间
   - 如果超过 2 分钟（120 秒）无活动，触发自动调起

3. **市场数据获取**
   - 自动获取主要币种（BTC、ETH、SOL）的最新价格
   - 查询当前持仓情况
   - 生成市场摘要报告

4. **自动发送消息**
   - 将市场摘要作为系统消息发送给 Agent
   - Agent 自动分析并做出响应
   - 标记消息来源为 `system`，元数据包含 `autoTriggered: true`

## 配置参数

在 `PersistentAgentService` 中可配置的参数：

```typescript
autoTriggerCheckInterval = 30000  // 检查间隔：30 秒
inactivityThreshold = 120000      // 不活跃阈值：2 分钟 (120 秒)
```

## 生成的消息格式

自动调起时，Agent 会收到如下格式的消息：

```
【自动市场更新】

当前市场行情：
- BTC: $117375.50
- ETH: $4252.05
- SOL: $205.46

当前持仓：
- BTC 做多: $100 (1x), 未实现盈亏: $5.23

请根据当前市场情况，评估是否需要调整现有策略或开启新的交易机会。
```

## API 方法

### 获取自动调起状态

```typescript
const status = persistentAgent.getAutoTriggerStatus()
// 返回：
// {
//   enabled: boolean,              // 是否启用
//   lastActivityTime: Date,        // 最后活动时间
//   timeSinceLastActivity: number, // 距离上次活动的毫秒数
//   inactivityThreshold: number,   // 不活跃阈值（毫秒）
//   willTriggerIn: number          // 距离下次触发的毫秒数
// }
```

### 停止自动调起监控

```typescript
persistentAgent.stopAutoTriggerMonitor()
```

## 测试

运行测试脚本来验证自动调起功能：

```bash
npx tsx scripts/test-auto-trigger.ts
```

测试脚本会：
1. 显示初始状态
2. 每 10 秒更新一次状态
3. 在 2 分钟后观察自动调起
4. 监听所有相关事件（消息入队、处理、完成等）

## 实现文件

- **核心实现**: [src/server/services/persistent-agent-service.ts](src/server/services/persistent-agent-service.ts)
  - `startAutoTriggerMonitor()` - 启动监控
  - `checkAndAutoTrigger()` - 检查并触发
  - `autoTriggerWithMarketData()` - 获取市场数据并触发
  - `getLatestMarketSummary()` - 生成市场摘要
  - `getAutoTriggerStatus()` - 获取状态

- **测试脚本**: [scripts/test-auto-trigger.ts](scripts/test-auto-trigger.ts)

## 事件监听

自动调起会触发以下事件：

```typescript
// 消息入队
persistentAgent.on('message-enqueued', (message) => {
  console.log('Auto-triggered message:', message.metadata.autoTriggered)
})

// 消息处理
persistentAgent.on('message', (message) => {
  console.log('Processing:', message.content)
})

// 处理完成
persistentAgent.on('complete', (data) => {
  console.log('Response complete:', data.response)
})
```

## 优势

1. **24/7 自动监控** - 即使无人值守，Agent 也能持续关注市场
2. **避免错过机会** - 定期更新市场数据，确保及时发现交易信号
3. **智能触发** - 只在必要时触发，避免过度频繁的调用
4. **完整上下文** - 包含当前价格和持仓信息，便于 Agent 做出决策

## 注意事项

1. 自动调起在 Agent 正在处理消息时不会触发，避免干扰
2. 每次处理消息后会重置活动时间，重新开始计时
3. 市场数据获取失败时会返回友好的错误提示
4. 自动调起的消息会被标记为 `system` 来源，便于区分和追踪

## 未来改进

- [ ] 支持自定义监控的币种列表
- [ ] 可配置的触发间隔和阈值
- [ ] 更丰富的市场摘要信息（24h 涨跌幅、交易量等）
- [ ] 基于市场波动自动调整触发频率
- [ ] 支持多个触发条件（时间、价格变化、持仓变化等）
