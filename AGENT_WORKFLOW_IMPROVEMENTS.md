# Agent 工作流连续性改进方案

## 问题描述

Agent 经常自我中断，例如用户问一句话"开单"，Agent 会回复"我会分析 xxxx 再下单"，然后就断了，没有完成完整的工作流程。

## 解决方案

### 1. 优化 Agent Instructions（强制完整工作流）

**文件：** [src/server/mastra/agents/trading.agent.ts](src/server/mastra/agents/trading.agent.ts)

#### 添加的关键 Instructions：

```
🔄 工作流完成要求 - WORKFLOW COMPLETION REQUIREMENTS 🔄
========================================================
**你必须完成整个工作流程，不要提前中断！**

关键规则：
1. ✅ 每次响应必须包含完整的工作流：分析 → 工具调用 → 决策 → 总结
2. ✅ 不要只说"我会分析..."就停止，必须实际执行所有步骤
3. ✅ 工具调用完成后，必须给出最终结论和总结
4. ✅ 每个步骤都要向用户报告进度
5. ✅ 最后必须有明确的总结："✅ 工作流完成"

工作流检查清单（必须全部完成）：
□ 步骤1：说明收到的请求/信号
□ 步骤2：调用工具收集数据（技术分析、持仓、市场数据）
□ 步骤3：分析工具返回的数据
□ 步骤4：根据规则做出决策（交易/忽略）
□ 步骤5：如果决定交易，执行交易工具
□ 步骤6：给出最终总结和决策理由
```

#### 详细的 5 步骤决策流程：

**【步骤 1】** 确认收到信号并开始分析

- 向用户说明收到什么信号
- 不要只说计划，立即执行！

**【步骤 2】** 收集市场数据（必须调用所有工具）

- 调用 analyze_technicals(symbol)
- 调用 get_current_prices()
- 调用 get_real_positions()
- 调用 list_strategies()
- 每个工具调用后都要报告结果

**【步骤 3】** 分析数据并评估条件

- 逐一检查每个条件并报告结果
- 明确说明每个条件是否满足

**【步骤 4】** 做出明确决策

- 如果条件满足：执行交易
- 如果条件不满足：拒绝信号
- 必须调用 mark_signal_processed

**【步骤 5】** 提供完整总结（必须！）

- 总结所有步骤的结果
- 说明最终决策和理由
- 结束语："✅ 工作流完成"

### 2. 添加进度反馈机制

#### 后端改进

**文件：** [src/server/services/persistent-agent-service.ts](src/server/services/persistent-agent-service.ts)

新增事件：

- `processing-start` - Agent 开始处理消息
- `step-progress` - Agent 执行每个步骤的进度

```typescript
// 发送开始处理事件
this.emit('processing-start', {
  messageId: assistantMessageId,
  userMessageId: queuedMessage.id,
  timestamp: new Date(),
})

// 发送步骤进度事件
this.emit('step-progress', {
  messageId: assistantMessageId,
  stepNumber: stepCount,
  stepType: step.toolCalls && step.toolCalls.length > 0 ? 'tool-call' : 'reasoning',
  timestamp: new Date(),
})
```

**文件：** [src/server/routers/persistent-agent.ts](src/server/routers/persistent-agent.ts)

添加新事件到 subscription：

- 注册 `processing-start` 和 `step-progress` 事件处理器
- 序列化并推送到前端

#### 前端改进

**文件：** [src/hooks/useAgentMessages.tsx](src/hooks/useAgentMessages.tsx)

新增状态：

```typescript
const [processingState, setProcessingState] = useState<{
  isProcessing: boolean
  messageId: string | null
  stepCount: number
}>({
  isProcessing: false,
  messageId: null,
  stepCount: 0,
})
```

新增处理函数：

- `handleProcessingStart` - 开始处理时设置状态
- `handleStepProgress` - 更新步骤计数
- `handleComplete` - 完成时清理状态

**文件：** [src/hooks/useAgentSubscription.tsx](src/hooks/useAgentSubscription.tsx)

添加事件处理：

```typescript
case 'processing-start':
  handlersRef.current.onProcessingStart?.(...)
  break
case 'step-progress':
  handlersRef.current.onStepProgress?.(...)
  break
```

**文件：** [src/app/persistent-agent/page.tsx](src/app/persistent-agent/page.tsx)

UI 显示进度：

```tsx
{
  processingState.isProcessing && (
    <VercelStatusBadge
      label="工作流步骤"
      value={`${processingState.stepCount}/5`}
      variant="success"
      isAnimated={true}
    />
  )
}
```

## 效果

### 1. Agent 连续性保证

- ✅ Agent 不会在步骤 1 或 2 就停止
- ✅ 强制执行完整的 5 步骤工作流
- ✅ 每个步骤都有明确的输出要求

### 2. 用户可见性

- ✅ 实时显示 Agent 处理进度（步骤 X/5）
- ✅ 每个步骤的结果都会反馈到 UI
- ✅ 用户可以看到工具调用和分析过程

### 3. 两种触发模式

- 📊 **市场信号触发**：自动执行完整分析并决策
- 💬 **用户互动触发**：回答问题并提供建议

### 4. 不等待交易确认

- Agent 完成工作流后立即给出总结
- 不等待交易执行结果
- 下一次触发时会检查之前的交易状态

## 示例响应格式

```
收到 BTC 的价格突破信号（强度：HIGH，分数：75），开始执行完整分析流程...

【步骤 1】信号确认 ✅
- 币种：BTC
- 信号类型：price_breakout
- 建议操作：买入（做多）
- 信号强度：HIGH

【步骤 2】收集市场数据
正在调用技术分析工具...
→ 技术分析显示：趋势为看涨（bullish），置信度 78%

正在获取实时持仓...
→ 当前持仓：0 个，保证金使用 $0

【步骤 3】条件评估
- ✅ 置信度 78% >= 70%（最低要求）
- ✅ 信号强度 HIGH 满足要求
- ✅ RSI 55，在正常区间
- ✅ 无 BTC 现有持仓，可以开仓
- ✅ 资金充足

所有条件满足！

【步骤 4】执行交易决策
决策：开仓做多 BTC，金额 80 USDT
✅ 交易已执行，策略 ID: strategy-xxx-xxx
✅ 信号已标记为已处理

【步骤 5】完整总结
- 📊 分析结果：BTC 技术面看涨，多项指标支持做多
- 💼 风险控制：1 倍杠杆，设置止损 $65000，止盈 $68000
- ✅ 执行状态：已开仓做多 80 USDT
- 📝 决策理由：信号强度高，技术指标一致，风险可控

✅ 工作流完成，已成功处理 BTC 买入信号
```

## 测试建议

1. **测试市场信号触发**
   - 发送一个模拟信号
   - 观察 Agent 是否完成所有 5 个步骤
   - 检查 UI 是否显示步骤进度（1/5, 2/5, ...）

2. **测试用户互动触发**
   - 问 "BTC 现在多少钱？"
   - 观察 Agent 是否自然回复而不是开单
   - 问 "帮我买入 BTC"
   - 观察 Agent 是否执行完整工作流

3. **检查进度显示**
   - 在 Status Bar 中查看"工作流步骤" badge
   - 确认步骤数从 0 增加到 5
   - 完成后 badge 应该消失

## 注意事项

- 这些改进确保 Agent 完成工作流，但不会改变底层的交易逻辑
- Agent 仍然遵循所有风险管理规则
- 用户仍然可以通过调整 tradingParameters 来控制风险
- 进度事件是实时的，不会影响性能

## 相关文件

- [src/server/mastra/agents/trading.agent.ts](src/server/mastra/agents/trading.agent.ts) - Agent instructions
- [src/server/services/persistent-agent-service.ts](src/server/services/persistent-agent-service.ts) - 后端事件
- [src/server/routers/persistent-agent.ts](src/server/routers/persistent-agent.ts) - tRPC router
- [src/hooks/useAgentMessages.tsx](src/hooks/useAgentMessages.tsx) - 消息状态管理
- [src/hooks/useAgentSubscription.tsx](src/hooks/useAgentSubscription.tsx) - 事件订阅
- [src/app/persistent-agent/page.tsx](src/app/persistent-agent/page.tsx) - UI 页面
