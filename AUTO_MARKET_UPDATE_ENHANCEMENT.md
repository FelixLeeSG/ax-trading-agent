# 自动市场更新增强

## 修复内容

### 1. ✅ 增强自动市场更新消息

**问题**：【自动市场更新】消息中缺乏市场信号和操作建议

**解决方案**：
- 新增 `getMarketSignalsSummary()` 方法，实时扫描市场信号
- 在自动更新消息中包含：
  - 📊 当前市场行情（BTC, ETH, SOL）
  - 💼 当前持仓情况（带盈亏状态）
  - 🔔 市场信号摘要（按强度分类）
  - 💡 建议操作（技术分析、风险检查等）

**文件位置**：[persistent-agent-service.ts:1110-1257](src/server/services/persistent-agent-service.ts#L1110-L1257)

**示例输出**：
```
【自动市场更新】

📊 当前市场行情：
- BTC: $43,250.50
- ETH: $2,280.30
- SOL: $98.75

💼 当前持仓：
📈 BTC 做多: 0.01 (1x), 入场价: $42,500.00, 未实现盈亏: $7.50

🔔 市场信号：

🔥 高强度信号 (2个)：
🟢 BTC - 24h涨幅 5.2%，当前价格 $43,250.50
🔴 ETH - 1h快速下跌 2.3%

💡 建议操作：
1. 如果有高强度信号，使用 analyze_technicals 进行技术分析
2. 检查当前仓位风险，使用 get_portfolio_summary
3. 评估是否有合适的交易机会
```

### 2. ✅ 修复系统消息样式不一致

**问题**：历史消息中，有些【自动市场更新】显示为用户消息样式（右对齐），而不是系统消息样式（居中）

**根本原因**：
- Mastra 框架在存储消息时，所有非 assistant 消息的 `role` 都被存储为 `'user'`
- 虽然 `metadata.source` 标记为 `'system'`，但前端组件根据 `role` 字段渲染样式
- 导致系统消息被显示为用户消息样式

**解决方案**：
- 在前端组件中，根据**消息内容开头**判断是否为系统消息
- 检查内容是否以 `【自动市场更新】` 或 `🚨 自动交易信号` 开头
- 如果是，则强制使用系统消息样式（居中、黄色背景）

**文件位置**：[VercelChatUI.tsx:211-214](src/components/chat/VercelChatUI.tsx#L211-L214)

**代码关键逻辑**：
```typescript
// 根据消息内容开头判断是否为系统消息
const isSystemMessage = content.startsWith('【自动市场更新】') || content.startsWith('🚨 自动交易信号')
const isUser = role === 'user' && !isSystemMessage
const isSystem = role === 'system' || isSystemMessage
```

**优势**：
- 不依赖 Mastra 的 role 字段，避免框架限制
- 基于内容特征判断，更可靠
- 无需修改后端逻辑，前端即可完全解决

## 测试建议

1. **测试自动市场更新**：
   - 等待 1 分钟触发自动更新
   - 检查消息是否包含市场信号和建议
   - 验证信号分类和格式

2. **测试系统消息样式**：
   - 刷新页面重新加载历史消息
   - 确认所有【自动市场更新】都显示为系统消息样式（居中，黄色背景）
   - 不应该有右对齐的用户消息样式

3. **测试信号检测**：
   - 如果市场有波动，应该在更新中看到信号
   - 信号应该按强度分类（🔥高、⚡️中、💡低）

## 相关文件

- [src/server/services/persistent-agent-service.ts](src/server/services/persistent-agent-service.ts) - 后端消息处理和市场信号集成
- [src/components/chat/VercelChatUI.tsx](src/components/chat/VercelChatUI.tsx) - 前端消息渲染组件
- [src/server/services/market-signal/signal-detector.service.ts](src/server/services/market-signal/signal-detector.service.ts) - 市场信号检测

## 性能优化

- 市场信号扫描使用动态导入，避免循环依赖
- 信号检测有冷却机制，避免重复推送
- 只显示前 3 个高强度信号，避免消息过长
- 自动更新间隔为 1 分钟，避免过于频繁

## 后续改进建议

1. 可以考虑在 UI 中添加"查看所有信号"按钮
2. 可以让 Agent 根据信号自动执行技术分析
3. 可以添加信号历史记录和统计
4. 考虑增加更多系统消息标识符（如"⚠️ 风险警告"等）
