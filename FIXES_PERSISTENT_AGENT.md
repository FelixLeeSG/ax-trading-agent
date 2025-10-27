# 持久化 Agent 修复文档

## 问题描述

1. **下单失败问题**: 用户尝试下单显示成功，但实际并未成功
2. **工具调用信息未展示**: Agent 调用工具时，工具的输入输出未在 UI 上展示

## 解决方案

### 1. 修复下单失败问题

**问题根因**:

- 在 `trading-bot.ts` 中，市价单使用了 `p: 0` (价格为0)，Hyperliquid 交易所会拒绝这种订单
- 市价单需要使用合理的价格加上滑点来模拟

**修复内容**:

#### 文件: `src/server/services/trading-bot.ts`

**executeOpenLong 方法**:

```typescript
// 修改前
const orderResult = await this.exchange.order({
  orders: [{
    a: assetIndex,
    b: true,
    p: strategy.entryType === 'limit' ? strategy.entryPrice! : 0,  // ❌ 市价单价格为 0
    s: quantity,
    ...
  }],
  ...
})

// 修改后
const orderPrice = strategy.entryType === 'limit' ? strategy.entryPrice! : currentPrice * 1.01  // ✅ 市价单使用当前价格 + 1% 滑点
const orderResult = await this.exchange.order({
  orders: [{
    a: assetIndex,
    b: true,
    p: orderPrice,
    s: quantity,
    ...
  }],
  ...
})
```

**executeOpenShort 方法**:

```typescript
// 修改后
const orderPrice = strategy.entryType === 'limit' ? strategy.entryPrice! : currentPrice * 0.99 // ✅ 做空时价格 - 1% 滑点
```

**closePosition 方法**:

```typescript
// 修改前
const result = await this.exchange.order({
  orders: [{
    ...
    p: params.closeType === 'market' ? 0 : params.closePrice || 0,  // ❌ 市价单价格为 0
  }],
  ...
})

// 修改后
let closePrice = params.closePrice || 0
if (params.closeType === 'market') {
  const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
  const assetInfo = meta.universe.find(u => u.name === strategy.symbol)
  if (assetInfo) {
    const currentPrice = parseFloat((mids as Record<string, string>)[assetInfo.name] || '0')
    closePrice = strategy.strategyCode === 'open_long' ? currentPrice * 0.99 : currentPrice * 1.01
  }
}
```

### 2. 工具调用信息展示优化

**问题根因**:

- UI 已经有 `ToolCallCard` 组件，但工具调用的详细信息（输入/输出/错误）未被正确捕获
- `onStepFinish` 回调未正确处理工具调用数据

**修复内容**:

#### 文件: `src/server/services/persistent-agent-service.ts`

```typescript
// 增强 onStepFinish 回调
onStepFinish: (step: any) => {
  if (step.toolCalls && step.toolCalls.length > 0) {
    for (const toolCallItem of step.toolCalls as any[]) {
      const call: ToolCall = {
        id: uuidv4(),
        toolId: toolCallItem.toolName || 'unknown',
        input: (toolCallItem.args || {}) as Record<string, unknown>,
        output: (toolCallItem.result || undefined) as Record<string, unknown> | undefined,
        error: undefined,
        duration: undefined,
        timestamp: new Date(),
      }

      // 检查结果是否包含错误
      if (call.output && typeof call.output === 'object') {
        if ('success' in call.output && call.output.success === false) {
          call.error = (call.output as { error?: string }).error || 'Tool execution failed'
        }
      }

      toolCalls.push(call)
      this.emit('tool-call', call) // 发射工具调用事件

      console.log(`🔧 Tool called: ${call.toolId}`, {
        input: call.input,
        output: call.output,
        error: call.error,
      })
    }
  }
}
```

#### 文件: `src/app/persistent-agent/page.tsx`

**改进 ToolCallCard 组件**:

```typescript
function ToolCallCard({ toolCall }: { toolCall: ToolCall }) {
  const [isExpanded, setIsExpanded] = useState(false)  // 默认折叠
  const hasError = !!toolCall.error
  const hasOutput = !!toolCall.output

  return (
    <div
      className={`rounded-lg border p-3 ${
        hasError
          ? 'border-red-300 bg-red-50'        // 错误状态：红色
          : hasOutput
            ? 'border-green-300 bg-green-50'   // 成功状态：绿色
            : 'border-slate-200 bg-slate-50'   // 默认状态：灰色
      }`}
    >
      {/* 工具调用头部 - 可点击展开/折叠 */}
      <div className="flex cursor-pointer items-center justify-between">
        <div className="flex items-center gap-2">
          <span>{hasError ? '⚠️' : '🔧'}</span>
          <span className={`font-semibold ${hasError ? 'text-red-700' : 'text-slate-700'}`}>
            {toolCall.toolId}
          </span>
          {hasError && <span className="text-xs text-red-600">(执行失败)</span>}
          {!hasError && hasOutput && <span className="text-xs text-green-600">(已完成)</span>}
        </div>
        <svg className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}>...</svg>
      </div>

      {/* 展开时显示详细信息 */}
      {isExpanded && (
        <div className="mt-3 space-y-2">
          {/* 输入参数 */}
          <div>
            <div className="text-xs font-semibold">📥 输入参数:</div>
            <pre className="max-h-60 overflow-auto">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>

          {/* 输出结果 */}
          {toolCall.output && (
            <div>
              <div className="text-xs font-semibold text-green-600">✅ 输出结果:</div>
              <pre className="max-h-60 overflow-auto">
                {JSON.stringify(toolCall.output, null, 2)}
              </pre>
            </div>
          )}

          {/* 错误信息 */}
          {toolCall.error && (
            <div>
              <div className="text-xs font-semibold text-red-600">❌ 错误:</div>
              <pre className="max-h-60 overflow-auto bg-red-50">
                {toolCall.error}
              </pre>
            </div>
          )}

          {/* 执行时间 */}
          <div className="pt-1 text-xs text-slate-400">
            执行时间: {new Date(toolCall.timestamp).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  )
}
```

## 测试建议

### 1. 测试下单功能

```
1. 访问 http://localhost:3000/persistent-agent
2. 连接后输入: "帮我在 BTC 上开多仓，使用 10 USDT，市价单"
3. 检查:
   - 订单是否成功创建
   - 工具调用是否显示（默认折叠）
   - 展开工具调用查看输入输出
   - 检查是否真的在 Hyperliquid 上开仓
```

### 2. 测试工具调用展示

```
1. 输入: "帮我查看当前 BTC 的价格"
2. 检查:
   - 工具调用卡片是否出现
   - 默认是否折叠
   - 点击展开后是否显示:
     * 输入参数 (symbol: "BTC")
     * 输出结果 (价格信息)
   - 成功的工具调用是否显示绿色边框
```

### 3. 测试错误处理

```
1. 输入一个会导致错误的命令 (例如不存在的交易对)
2. 检查:
   - 工具调用卡片是否显示红色边框
   - 是否显示 "⚠️" 图标
   - 展开后是否显示错误信息
```

## UI 特性

### 工具调用卡片状态

- **默认状态**: 折叠显示，灰色边框
- **成功状态**: 绿色边框，"(已完成)" 标签
- **失败状态**: 红色边框，"(执行失败)" 标签，⚠️ 图标

### 展开后显示内容

- 📥 输入参数 (JSON 格式，带滚动条)
- ✅ 输出结果 (JSON 格式，带滚动条)
- ❌ 错误信息 (如果有)
- 执行时间戳

## 注意事项

1. **滑点设置**:
   - 做多市价单: +1% 滑点
   - 做空市价单: -1% 滑点
   - 平仓市价单: 根据方向调整滑点

2. **工具调用**:
   - 使用 `any` 类型绕过 TypeScript 的 `ToolCallChunk` 类型限制
   - 在生产环境中可能需要更严格的类型定义

3. **React 警告**:
   - 存在一些 setState 在 useEffect 中的警告
   - 这些警告不影响功能，但在未来可以通过使用服务器组件或其他模式优化

## 相关文件

- `src/server/services/trading-bot.ts` - 交易机器人主逻辑
- `src/server/services/persistent-agent-service.ts` - 持久化 Agent 服务
- `src/app/persistent-agent/page.tsx` - UI 组件
- `src/server/routers/persistent-agent.ts` - tRPC 路由
