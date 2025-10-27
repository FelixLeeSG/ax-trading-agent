# 持久化 Agent 快速开始

## 🚀 启动应用

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev
```

访问 http://localhost:3000

## 📱 页面访问

在首页点击 **"持久化交易助手 🤖"** 卡片，或直接访问：

```
http://localhost:3000/persistent-agent
```

## ✨ 功能演示

### 1. 基础对话

尝试发送以下消息：

```
帮我查看当前的持仓情况
```

```
BTC 的当前价格是多少？
```

```
帮我分析一下市场行情
```

### 2. 查看历史消息

- 页面加载时会自动获取最近 10 条历史消息
- 所有用户看到的是同一个对话历史（全局共享）

### 3. 实时订阅

- 打开多个浏览器标签页
- 在其中一个发送消息
- 所有标签页都会实时收到更新

### 4. 工具调用可视化

当 AI 调用工具时（如查询市场数据、开仓等），你会看到：

- 🔧 工具名称
- ⏱️ 执行时长
- 📥 输入参数（点击展开）
- 📤 输出结果（点击展开）

### 5. Trading Bot 集成测试

#### 方式 1：通过 tRPC 直接测试

```typescript
// 在浏览器控制台或 API 客户端中
await fetch('/api/trpc/trading.openLong', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    symbol: 'BTC',
    amountUsdt: 100,
    leverage: 2,
    entryType: 'market',
  }),
})
```

#### 方式 2：访问交易页面

1. 访问 http://localhost:3000/trading
2. 创建一个交易策略
3. 返回持久化 Agent 页面
4. 你会看到 Agent 自动接收到交易状态更新并提供分析

### 6. 队列状态监控

页面顶部显示实时状态：

- 🟢 **处理中** / ⚪ **空闲** - Agent 当前状态
- **队列: 0** - 待处理消息数量
- **历史: 15 / 50** - 已保存的消息数量

## 🎯 测试场景

### 场景 1：多用户协作

1. 打开 2-3 个浏览器窗口
2. 在不同窗口发送消息
3. 观察所有窗口实时同步

### 场景 2：长期记忆

1. 发送消息："我的名字是张三"
2. 刷新页面
3. 发送消息："你还记得我的名字吗？"
4. Agent 应该能记住之前的信息

### 场景 3：交易监控

1. 通过 API 或交易页面创建一个交易
2. 观察 Agent 自动接收状态更新
3. Agent 会分析交易并提供建议

### 场景 4：工具调用

发送消息：

```
帮我开一个 BTC 多单，投入 100 USDT，2 倍杠杆
```

观察：

1. 🔧 工具调用卡片展开
2. 查看 `open_long` 的输入输出
3. Agent 根据结果给出反馈

## 🎨 UI 特性

### 消息类型

- **👤 User** - 蓝色气泡，右对齐
- **🤖 AI Assistant** - 白色气泡，左对齐，带边框
- **⚙️ System** - 琥珀色气泡，系统消息（来自 Trading Bot）

### 流式响应

- 实时显示 AI 生成的文本
- 带有动画光标效果
- 生成完成后自动转为普通消息

### 工具调用卡片

- 点击展开/折叠
- 语法高亮的 JSON 格式
- 显示执行时长
- 区分成功/失败状态

## 🔧 开发调试

### 查看服务器日志

```bash
# 启动服务器后，观察控制台输出
✅ Persistent agent initialized
✅ Trading bot integration initialized
📡 Agent subscription started
📥 Message enqueued from user: xxx
🔄 Processing message: xxx
🔧 Tool called: open_long
✅ Message processed: xxx (1234ms, 2 tool calls)
```

### 查看浏览器日志

打开浏览器开发者工具 (F12)，在 Console 中观察：

```
📡 Agent subscription started
📥 Event received: message
📥 Event received: chunk
📥 Event received: tool-call
📥 Event received: complete
```

### 检查 tRPC 请求

在 Network 标签中过滤 `trpc`：

- `persistentAgent.getSnapshot` - 获取历史
- `persistentAgent.sendMessage` - 发送消息
- `persistentAgent.subscribe` - WebSocket 订阅
- `persistentAgent.getStatus` - 状态查询

## 📊 监控和管理

### 查询服务状态

```typescript
// 在浏览器控制台
const status = await trpc.persistentAgent.getStatus.query()
console.log(status)
// {
//   queueLength: 0,
//   isProcessing: false,
//   historySize: 15,
//   maxHistorySize: 50
// }
```

### 获取完整历史

```typescript
const all = await trpc.persistentAgent.getAllMessages.query()
console.log(`Total messages: ${all.count}`)
```

### 清空历史（谨慎使用）

```typescript
await trpc.persistentAgent.clearHistory.mutate()
```

## 🐛 常见问题

### Q: 页面加载时没有历史消息？

A: 检查服务器是否正常启动，查看控制台是否有错误信息。

### Q: 发送消息后没有响应？

A:

1. 检查服务器日志
2. 确认 OPENROUTER_API_KEY 或其他 AI 服务配置正确
3. 查看浏览器 Network 标签是否有错误

### Q: Trading Bot 事件没有推送？

A:

1. 确认 trading-bot-integration 已初始化
2. 检查 trading-bot 的 EventEmitter 事件是否正常触发
3. 查看服务器日志中是否有 "📊 Strategy update pushed to agent"

### Q: 多个标签页不同步？

A:

1. 检查 WebSocket 连接是否建立
2. 查看控制台是否有 "📡 Agent subscription started"
3. 确认没有防火墙阻止 WebSocket

## 🎓 下一步

1. **自定义 Agent 行为**：编辑 [trading.agent.ts](../src/server/mastra/agents/trading.agent.ts)
2. **添加新工具**：在 Agent 中注册新的 Tool
3. **调整历史大小**：修改 PersistentAgentService 构造函数参数
4. **美化 UI**：编辑 [page.tsx](../src/app/persistent-agent/page.tsx) 的样式
5. **添加权限控制**：在 router 中添加认证中间件

## 📚 相关文档

- [完整 API 文档](./persistent-agent-usage.md)
- [Trading Bot 集成说明](./persistent-agent-usage.md#trading-bot-自动集成)
- [架构说明](./persistent-agent-usage.md#架构说明)
