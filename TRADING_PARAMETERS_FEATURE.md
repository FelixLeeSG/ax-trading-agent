# 可配置的交易参数功能

## 概述

将交易 Agent 的所有关键参数从硬编码改为通过 Working Memory 管理，用户可以通过对话动态调整这些参数。

## 实现内容

### 1. Working Memory Schema 扩展

在 [src/server/mastra/schemas/working-memory.schema.ts](src/server/mastra/schemas/working-memory.schema.ts) 中添加了 `tradingParametersSchema`：

```typescript
const tradingParametersSchema = z.object({
  // 信号过滤条件
  minSignalConfidence: z.number().min(0).max(100),  // 最低信号置信度 (%)
  minSignalStrength: z.enum(['low', 'medium', 'high']),  // 最低信号强度

  // 技术指标阈值
  rsiOverbought: z.number().min(50).max(100),  // RSI 超买阈值
  rsiOversold: z.number().min(0).max(50),  // RSI 超卖阈值

  // 仓位和风险管理
  minTradeSize: z.number().min(1),  // 最小交易金额 (USDT)
  maxTradeSize: z.number().min(1),  // 最大交易金额 (USDT)
  maxPortfolioExposure: z.number().min(100),  // 最大投资组合敞口 (USDT)
  maxPositionsPerSymbol: z.number().min(1),  // 单个币种最大持仓数

  // 止盈止损
  defaultStopLossPercent: z.number().min(0).max(50),  // 默认止损百分比 (%)
  defaultTakeProfitPercent: z.number().min(0).max(100),  // 默认止盈百分比 (%)

  // 其他风控
  maxDailyTrades: z.number().min(1),  // 每日最大交易次数
  maxDailyLoss: z.number().min(0),  // 每日最大亏损限额 (USDT)

  // 元数据
  lastModified: z.string(),  // 最后修改时间
  modifiedBy: z.enum(['system', 'user', 'agent']),  // 修改来源
})
```

### 2. 默认配置

```typescript
tradingParameters: {
  minSignalConfidence: 70,
  minSignalStrength: 'medium',
  rsiOverbought: 80,
  rsiOversold: 20,
  minTradeSize: 50,
  maxTradeSize: 100,
  maxPortfolioExposure: 1000,
  maxPositionsPerSymbol: 1,
  defaultStopLossPercent: 5,
  defaultTakeProfitPercent: 10,
  maxDailyTrades: 10,
  maxDailyLoss: 200,
  lastModified: new Date().toISOString(),
  modifiedBy: 'system',
}
```

### 3. 管理工具

创建了两个工具在 [src/server/mastra/tools/trading-parameters.tools.ts](src/server/mastra/tools/trading-parameters.tools.ts)：

#### `get_trading_parameters`
查看当前的交易参数配置

参数：
- `category`: 可选，筛选类别（'all', 'signal', 'risk', 'stop_loss'）

#### `update_trading_parameters`
更新交易参数配置

所有参数都是可选的，只更新提供的字段：
- `minSignalConfidence` - 最低信号置信度
- `minSignalStrength` - 最低信号强度
- `rsiOverbought` / `rsiOversold` - RSI 阈值
- `minTradeSize` / `maxTradeSize` - 交易金额范围
- `maxPortfolioExposure` - 最大投资组合敞口
- `maxPositionsPerSymbol` - 单币种最大持仓数
- `defaultStopLossPercent` - 默认止损百分比
- `defaultTakeProfitPercent` - 默认止盈百分比
- `maxDailyTrades` - 每日最大交易次数
- `maxDailyLoss` - 每日最大亏损限额
- `reason` - 修改原因（可选）

### 4. Agent Instructions 更新

在 [trading.agent.ts](src/server/mastra/agents/trading.agent.ts) 中，将硬编码的值改为引用 Working Memory：

**之前（硬编码）：**
```
- Technical confidence >= 70%
- Signal strength: 'high' or 'medium'
- Single trade: $50-100 USDT
- Portfolio total < $1000 USDT
```

**现在（动态配置）：**
```
- Technical confidence >= tradingParameters.minSignalConfidence%
- Signal strength >= tradingParameters.minSignalStrength
- Single trade: tradingParameters.minTradeSize to tradingParameters.maxTradeSize USDT
- Portfolio total < tradingParameters.maxPortfolioExposure USDT
```

## 使用示例

### 查看当前参数

```
用户: 显示当前的交易参数配置
Agent: 调用 get_trading_parameters() -> 返回所有参数

用户: 显示风险管理相关的参数
Agent: 调用 get_trading_parameters(category='risk') -> 返回风险参数
```

### 更新参数

```
用户: 我想提高风险，将最大交易金额改为 200 USDT
Agent: 调用 update_trading_parameters(maxTradeSize=200, reason='用户要求提高风险')

用户: 将最低信号置信度提高到 75%，信号强度要求改为 high
Agent: 调用 update_trading_parameters(minSignalConfidence=75, minSignalStrength='high', reason='提高信号质量要求')

用户: 改保守一点，最大投资组合敞口降到 500 USDT
Agent: 调用 update_trading_parameters(maxPortfolioExposure=500, reason='降低风险敞口')
```

## 优势

1. **灵活性** - 用户可以根据市场环境和个人风险偏好动态调整参数
2. **可审计** - 所有修改都会记录时间和来源
3. **持久化** - 参数保存在 Working Memory 中，重启后保留
4. **反思记录** - 每次修改都会自动记录到反思日志中
5. **分类查看** - 支持按类别筛选参数，便于管理

## 注意事项

### 当前问题

- ❌ LibSQLStore 没有 `getWorkingMemory` 方法，需要通过 Agent 的 Memory 系统来访问
- ❌ 工具实现需要调整以正确访问 Working Memory

### 后续优化

- [ ] 修复 Working Memory 访问方式
- [ ] 添加参数验证逻辑（如 maxTradeSize 必须 >= minTradeSize）
- [ ] 添加参数预设（保守、平衡、激进）
- [ ] 参数修改历史查看功能
- [ ] 参数回滚功能
- [ ] 基于历史表现自动调整参数的建议

## 设计决策

### 为什么使用 Working Memory 而不是环境变量？

1. **动态调整** - 无需重启服务即可修改
2. **用户友好** - 通过对话调整，无需编辑配置文件
3. **个性化** - 每个用户/会话可以有不同的配置
4. **上下文感知** - Agent 可以根据市场情况主动建议调整参数
5. **可追溯** - 所有修改都有完整的历史记录

### 为什么不在每个工具调用时传参？

1. **简洁性** - 避免每次交易都要传递大量参数
2. **一致性** - 确保 Agent 在所有决策中使用相同的标准
3. **可维护性** - 集中管理比分散在各处更易维护
4. **语义清晰** - 参数是 Agent 的"性格特征"，不是单次交易的属性

## 文件清单

- ✅ [src/server/mastra/schemas/working-memory.schema.ts](src/server/mastra/schemas/working-memory.schema.ts) - Schema 定义
- ✅ [src/server/mastra/tools/trading-parameters.tools.ts](src/server/mastra/tools/trading-parameters.tools.ts) - 工具实现（需修复）
- ✅ [src/server/mastra/agents/trading.agent.ts](src/server/mastra/agents/trading.agent.ts) - Agent 配置更新
- ✅ [scripts/test-trading-parameters.ts](scripts/test-trading-parameters.ts) - 测试脚本
- ✅ [TRADING_PARAMETERS_FEATURE.md](TRADING_PARAMETERS_FEATURE.md) - 本文档
