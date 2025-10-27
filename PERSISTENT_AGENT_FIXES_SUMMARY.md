# 持久化 Agent 修复总结

## 问题概述

用户在 `http://localhost:3000/persistent-agent` 页面尝试下单时：

1. **下单失败**: 显示下单成功，但实际未成功
2. **缺少工具调用信息**: Agent 调用工具时，工具的输入输出未在 UI 上展示

## 解决方案

### ✅ 问题 1: 修复市价单下单失败

**根本原因**:
市价单使用价格为 0 (`p: 0`)，Hyperliquid 交易所拒绝这种订单。

**解决方法**:
使用当前市场价格加上合理的滑点来模拟市价单：

- **做多 (Long)**: `currentPrice * 1.01` (+1% 滑点，确保成交)
- **做空 (Short)**: `currentPrice * 0.99` (-1% 滑点，确保成交)
- **平仓**: 根据仓位方向调整滑点

**修改文件**: `src/server/services/trading-bot.ts`

```typescript
// ✅ 修复后
const orderPrice = strategy.entryType === 'limit' ? strategy.entryPrice! : currentPrice * 1.01 // 市价单使用带滑点的价格
```

### ✅ 问题 2: 展示工具调用的输入输出

**实现方案**:

#### 1. 后端捕获工具调用信息

**文件**: `src/server/services/persistent-agent-service.ts`

- 在 `agent.stream()` 的 `onStepFinish` 回调中捕获工具调用
- 提取工具的输入参数、输出结果、错误信息
- 通过事件发射器发送到 UI

```typescript
onStepFinish: (step: any) => {
  if (step.toolCalls && step.toolCalls.length > 0) {
    for (const toolCallItem of step.toolCalls as any[]) {
      const call: ToolCall = {
        id: uuidv4(),
        toolId: toolCallItem.toolName || 'unknown',
        input: toolCallItem.args || {},
        output: toolCallItem.result || undefined,
        error: undefined,
        timestamp: new Date(),
      }

      // 检查是否有错误
      if (call.output?.success === false) {
        call.error = call.output.error || 'Tool execution failed'
      }

      toolCalls.push(call)
      this.emit('tool-call', call)
    }
  }
}
```

#### 2. UI 展示工具调用信息

**文件**: `src/app/persistent-agent/page.tsx`

改进了 `ToolCallCard` 组件：

**特性**:

- ✅ **默认折叠**: 避免界面混乱
- ✅ **状态指示**:
  - 🟢 绿色边框 = 执行成功
  - 🔴 红色边框 = 执行失败
  - ⚪ 灰色边框 = 默认状态
- ✅ **详细信息**: 点击展开后显示
  - 📥 输入参数 (JSON 格式)
  - ✅ 输出结果 (JSON 格式)
  - ❌ 错误信息 (如果有)
  - ⏰ 执行时间戳

**UI 示例**:

```
折叠状态:
┌──────────────────────────────┐
│ 🔧 open_long (已完成)    ▼   │
└──────────────────────────────┘

展开状态:
┌────────────────────────────────────────┐
│ 🔧 open_long (已完成)           ▲      │
├────────────────────────────────────────┤
│ 📥 输入参数:                           │
│ {                                      │
│   "symbol": "BTC",                     │
│   "amountUsdt": 10,                    │
│   "leverage": 1,                       │
│   "entryType": "market"                │
│ }                                      │
│                                        │
│ ✅ 输出结果:                           │
│ {                                      │
│   "success": true,                     │
│   "strategyId": "abc-123",             │
│   "status": "pending"                  │
│ }                                      │
│                                        │
│ 执行时间: 2025-10-27 15:30:00          │
└────────────────────────────────────────┘
```

## 修改文件列表

1. ✅ `src/server/services/trading-bot.ts` - 修复市价单价格问题
2. ✅ `src/server/services/persistent-agent-service.ts` - 捕获工具调用信息
3. ✅ `src/app/persistent-agent/page.tsx` - UI 展示工具调用

## 测试步骤

### 1. 启动服务

```bash
pnpm dev
```

### 2. 访问页面

打开浏览器访问: `http://localhost:3000/persistent-agent`

### 3. 测试下单

输入:

```
帮我在 BTC 上开多仓，使用 10 USDT，市价单
```

预期结果:

- ✅ 订单成功创建
- ✅ 显示 `open_long` 工具调用卡片 (折叠状态，绿色边框)
- ✅ 点击展开可以看到输入参数和输出结果
- ✅ 在 Hyperliquid 上实际创建了仓位

### 4. 测试工具调用展示

输入:

```
帮我查看当前 BTC 的价格
```

预期结果:

- ✅ 显示 `get_market_data` 工具调用
- ✅ 绿色边框表示成功
- ✅ 展开后显示价格信息

### 5. 测试错误处理

输入:

```
帮我查看 INVALIDCOIN 的价格
```

预期结果:

- ✅ 红色边框表示失败
- ✅ 显示 ⚠️ 图标和 "(执行失败)" 标签
- ✅ 展开后显示错误信息

## 技术细节

### 滑点设置

| 操作类型   | 滑点方向 | 说明                     |
| ---------- | -------- | ------------------------ |
| 做多市价单 | +1%      | 确保买入价格略高于市场价 |
| 做空市价单 | -1%      | 确保卖出价格略低于市场价 |
| 平多仓     | -1%      | 卖出时价格略低           |
| 平空仓     | +1%      | 买入时价格略高           |

### 工具调用数据流

```
Agent.stream()
  └─> onStepFinish(step)
      └─> 提取 toolCalls
          └─> emit('tool-call', toolCallData)
              └─> tRPC subscription
                  └─> UI: ToolCallCard
```

### TypeScript 类型处理

由于 Mastra 的 `ToolCallChunk` 类型定义限制，使用了 `any` 类型：

```typescript
onStepFinish: (step: any) => {
  for (const toolCallItem of step.toolCalls as any[]) {
    // 安全地访问属性
    const toolId = toolCallItem.toolName || 'unknown'
    const input = toolCallItem.args || {}
    const output = toolCallItem.result || undefined
  }
}
```

## 后续改进建议

1. **类型安全**: 为 Mastra 的工具调用创建更精确的类型定义
2. **性能优化**: 大量工具调用时考虑虚拟滚动
3. **持久化**: 将工具调用历史保存到数据库
4. **统计**: 添加工具调用成功率、平均执行时间等统计
5. **过滤**: 允许用户按工具类型筛选

## 相关文档

- 详细修复文档: `FIXES_PERSISTENT_AGENT.md`
- 测试脚本: `test-persistent-agent-fixes.sh`
