# 自动触发（Auto-trigger）修复说明

## 问题

线上没有按预期频率触发行情自动整理触发 Agent 的逻辑。

## 根本原因

在 [persistent-agent-service.ts:74-75](src/server/services/persistent-agent-service.ts#L74-L75)，无活动阈值被设置为 **30 分钟**而不是 **1 分钟**：

```typescript
// 修复前（原始配置）
private readonly autoTriggerCheckInterval = 300000 // 每 5 分钟检查一次
private readonly inactivityThreshold = 1800000 // 30 分钟无活动则自动调起（大幅延长）

// 修复后（快速响应配置）
private readonly autoTriggerCheckInterval = 60000 // 每 1 分钟检查一次
private readonly inactivityThreshold = 60000 // 1 分钟无活动则自动调起
```

## 修改内容

### 文件：[src/server/services/persistent-agent-service.ts](src/server/services/persistent-agent-service.ts#L74-L75)

**修改前：**

```typescript
private readonly autoTriggerCheckInterval = 300000 // 每 5 分钟检查一次
private readonly inactivityThreshold = 1800000 // 30 分钟无活动则自动调起（大幅延长）
```

**修改后：**

```typescript
private readonly autoTriggerCheckInterval = 60000 // 每 1 分钟检查一次
private readonly inactivityThreshold = 60000 // 1 分钟无活动则自动调起
```

## 工作原理

### 自动触发逻辑

1. 系统每 **1 分钟**检查一次（`autoTriggerCheckInterval = 60000ms`）
2. 如果距离上次活动超过 **1 分钟**（`inactivityThreshold = 60000ms`），触发 Agent
3. Agent 会获取最新的市场行情和持仓信息
4. 将市场摘要发送给 Agent 进行分析和决策

### 触发条件

- ✅ 距离上次活动 ≥ 1 分钟
- ✅ Agent 当前没有在处理其他消息
- ✅ 自动触发监控器正在运行

### 触发时的消息内容

```
【自动市场更新】

当前市场行情：
- BTC: $XX,XXX.XX
- ETH: $X,XXX.XX
- SOL: $XXX.XX

当前持仓：
- [持仓信息] 或 "当前无持仓"

请根据当前市场情况，评估是否需要调整现有策略或开启新的交易机会。
```

## 验证修复

### 1. 运行诊断脚本

```bash
npx tsx scripts/check-auto-trigger.ts
```

**期望输出：**

```
✓ 触发阈值: 60秒 (1分钟)
✓ 距离下次触发: X秒 (X分钟)
```

### 2. 观察日志

重启服务后，应该看到：

```
✅ Auto-trigger monitor started
   Check interval: 60s
   Inactivity threshold: 60s  ← 应该是 60 秒（1 分钟）
```

如果 1 分钟无活动，应该看到：

```
⏰ Auto-trigger: 60s since last activity
🤖 Auto-triggering agent with market data...
📥 Message enqueued from system: [message-id]
```

### 3. 在 Agent 界面查看

打开 `/persistent-agent` 页面，1 分钟无活动后应该收到：

- 来源：`system`
- 内容：`【自动市场更新】...`

## 监控和调试

### 获取当前状态

```typescript
import { persistentAgent } from './src/server/services/persistent-agent-service'

const status = persistentAgent.getAutoTriggerStatus()
console.log(status)
```

返回：

```typescript
{
  enabled: true,                          // 是否启用
  lastActivityTime: Date,                 // 上次活动时间
  timeSinceLastActivity: 30000,           // 距离上次活动的毫秒数
  inactivityThreshold: 60000,             // 触发阈值（1分钟）
  willTriggerIn: 30000                    // 距离下次触发的毫秒数
}
```

### 手动停止/启动

```typescript
// 停止自动触发
persistentAgent.stopAutoTriggerMonitor()

// 无法手动启动（在构造函数中自动启动）
// 如需重新启动，需要重启服务
```

## 注意事项

### API 费用

- 每次自动触发会调用 Agent（OpenRouter API）
- 每次触发会获取市场数据（Hyperliquid API）
- **1 分钟触发一次，每小时 60 次，每天 1440 次**
- ⚠️ **注意：这会显著增加 API 调用次数和费用**

### 与市场信号的区别

这是两个独立的系统：

| 功能     | 自动触发            | 市场信号推送     |
| -------- | ------------------- | ---------------- |
| 触发条件 | 时间（1分钟无活动） | 信号强度/评分    |
| 频率     | 每1分钟最多1次      | 根据市场情况     |
| 内容     | 市场摘要            | 具体交易信号     |
| 目的     | 快速响应市场变化    | 及时响应交易机会 |

### 优化建议

如果希望减少 API 调用频率以降低费用，可以调整为：

```typescript
// 推荐配置：每 5 分钟检查，5 分钟无活动触发（平衡响应速度和费用）
private readonly autoTriggerCheckInterval = 300000
private readonly inactivityThreshold = 300000

// 保守配置：每 10 分钟检查，10 分钟无活动触发（降低费用）
private readonly autoTriggerCheckInterval = 600000
private readonly inactivityThreshold = 600000
```

当前 **1 分钟**配置适合：

- ✅ 需要极快响应市场变化
- ✅ API 费用预算充足
- ✅ 对交易时机要求极高

考虑使用 **5 分钟**配置如果：

- ⚠️ API 费用预算有限
- ⚠️ 不需要每分钟都检查市场
- ⚠️ 可以接受略微延迟的响应

## 相关文件

- [src/server/services/persistent-agent-service.ts:71-83](src/server/services/persistent-agent-service.ts#L71-L83) - 配置
- [src/server/services/persistent-agent-service.ts:767-809](src/server/services/persistent-agent-service.ts#L767-L809) - 检查逻辑
- [src/server/services/persistent-agent-service.ts:814-836](src/server/services/persistent-agent-service.ts#L814-L836) - 触发逻辑
- [scripts/check-auto-trigger.ts](scripts/check-auto-trigger.ts) - 诊断脚本

## 快速测试

```bash
# 1. 检查当前状态
npx tsx scripts/check-auto-trigger.ts

# 2. 重启服务
pnpm run dev

# 3. 等待 1 分钟（不发送任何消息）

# 4. 观察 Agent 界面是否收到自动市场更新消息
```

## 性能影响对比

| 配置              | 检查频率 | 每小时触发 | 每天触发 | 费用估算  |
| ----------------- | -------- | ---------- | -------- | --------- |
| **当前（1分钟）** | 每1分钟  | 60次       | 1440次   | 高 💰💰💰 |
| 推荐（5分钟）     | 每5分钟  | 12次       | 288次    | 中 💰💰   |
| 保守（10分钟）    | 每10分钟 | 6次        | 144次    | 低 💰     |

**说明：**

- Agent 处理消息时会更新活动时间，重置计时器
- 实际触发次数取决于系统活跃度
- 如果频繁有用户交互或市场信号，实际触发会减少
