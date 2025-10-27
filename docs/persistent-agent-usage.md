# 持久化 Agent 服务使用指南

## 概述

持久化 Agent 服务是一个共享的 AI 交易助手，具有以下特点：

- 🌐 **全局共享**：所有用户共享同一个 Agent 实例
- 💾 **长期记忆**：保留最近 50 条消息历史
- 🔄 **消息队列**：按顺序处理所有消息
- 📡 **实时订阅**：支持流式响应和事件推送
- 🤖 **自动集成**：自动接收交易 Bot 的状态更新
- 🛠️ **工具跟踪**：记录所有工具调用的输入输出

## 架构说明

```
用户输入 ──┐
系统消息 ──┼──> 消息队列 ──> Agent 处理 ──> 实时推送 ──> 订阅客户端
Trading Bot ─┘                    │
                                  └──> 消息历史存储
```

## API 接口

### 1. 获取消息快照 (Query)

获取最近的消息历史，通常在用户连接时调用。

```typescript
const snapshot = await trpc.persistentAgent.getSnapshot.query({
  limit: 10, // 可选，默认 10 条
})

console.log(snapshot)
// {
//   messages: AgentMessage[],
//   count: number,
//   timestamp: Date
// }
```

### 2. 发送消息 (Mutation)

发送消息到队列，消息会异步处理。

```typescript
const result = await trpc.persistentAgent.sendMessage.mutate({
  message: '帮我查看当前的持仓情况',
  source: 'user', // 'user' | 'system'
  metadata: {
    // 可选的元数据
    userId: '123',
    customField: 'value',
  },
})

console.log(result)
// {
//   success: true,
//   messageId: string,
//   timestamp: Date
// }
```

### 3. 订阅实时消息流 (Subscription)

订阅 Agent 的所有事件，包括消息、工具调用等。

```typescript
const subscription = trpc.persistentAgent.subscribe.subscribe(undefined, {
  onData: (event) => {
    console.log('Event received:', event.type, event.data)

    switch (event.type) {
      case 'message-enqueued':
        // 消息已加入队列
        console.log('Message enqueued:', event.data)
        break

      case 'message':
        // 新的完整消息（用户或 assistant）
        const message = event.data as AgentMessage
        console.log(`${message.role}: ${message.content}`)
        break

      case 'chunk':
        // 流式响应片段
        const { chunk } = event.data as { messageId: string; chunk: string }
        process.stdout.write(chunk)
        break

      case 'tool-call':
        // 工具调用
        const toolCall = event.data as ToolCall
        console.log(`Tool: ${toolCall.toolId}`)
        console.log(`Input:`, toolCall.input)
        console.log(`Output:`, toolCall.output)
        break

      case 'complete':
        // 消息处理完成
        const { messageId, response } = event.data as {
          messageId: string
          response: AgentMessage
        }
        console.log('Processing complete:', messageId)
        break

      case 'error':
        // 处理错误
        console.error('Error:', event.data)
        break
    }
  },
  onError: (error) => {
    console.error('Subscription error:', error)
  },
})

// 取消订阅
subscription.unsubscribe()
```

### 4. 获取服务状态 (Query)

查询当前队列和历史状态。

```typescript
const status = await trpc.persistentAgent.getStatus.query()

console.log(status)
// {
//   queueLength: number,     // 队列中待处理的消息数
//   isProcessing: boolean,   // 是否正在处理
//   historySize: number,     // 当前历史记录数量
//   maxHistorySize: number   // 最大历史记录数量
// }
```

### 5. 获取所有消息 (Query)

获取完整的消息历史（管理用途）。

```typescript
const allMessages = await trpc.persistentAgent.getAllMessages.query()

console.log(allMessages)
// {
//   messages: AgentMessage[],
//   count: number
// }
```

### 6. 清空历史 (Mutation)

清空所有消息历史（谨慎使用）。

```typescript
const result = await trpc.persistentAgent.clearHistory.mutate()

console.log(result)
// {
//   success: true,
//   message: 'History cleared',
//   timestamp: Date
// }
```

## 数据类型

### AgentMessage

```typescript
interface AgentMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  toolCalls?: ToolCall[] // 如果这条消息涉及工具调用
  metadata?: Record<string, unknown>
}
```

### ToolCall

```typescript
interface ToolCall {
  id: string
  toolId: string // 工具名称，如 'open_long', 'get_market_data'
  input: Record<string, unknown> // 工具输入参数
  output?: Record<string, unknown> // 工具输出结果
  error?: string // 如果工具调用失败
  duration?: number // 执行时长（毫秒）
  timestamp: Date
}
```

## 完整使用示例

### React 组件示例

```tsx
import { trpc } from '@/lib/trpc'
import { useEffect, useState } from 'react'
import type { AgentMessage, ToolCall } from '@/server/services/persistent-agent-service'

export function PersistentAgentChat() {
  const [messages, setMessages] = useState<AgentMessage[]>([])
  const [input, setInput] = useState('')
  const [streamingText, setStreamingText] = useState('')

  // 获取初始消息快照
  const { data: snapshot } = trpc.persistentAgent.getSnapshot.useQuery({
    limit: 10,
  })

  useEffect(() => {
    if (snapshot?.messages) {
      setMessages(snapshot.messages)
    }
  }, [snapshot])

  // 订阅实时更新
  useEffect(() => {
    const subscription = trpc.persistentAgent.subscribe.subscribe(undefined, {
      onData: (event) => {
        if (event.type === 'message') {
          const message = event.data as AgentMessage
          setMessages((prev) => [...prev, message])
          setStreamingText('')
        } else if (event.type === 'chunk') {
          const { chunk } = event.data as { chunk: string }
          setStreamingText((prev) => prev + chunk)
        } else if (event.type === 'tool-call') {
          const toolCall = event.data as ToolCall
          console.log('Tool called:', toolCall.toolId, toolCall)
        }
      },
    })

    return () => subscription.unsubscribe()
  }, [])

  const sendMessage = trpc.persistentAgent.sendMessage.useMutation()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return

    await sendMessage.mutateAsync({
      message: input,
      source: 'user',
    })

    setInput('')
  }

  return (
    <div className="chat-container">
      <div className="messages">
        {messages.map((msg) => (
          <div key={msg.id} className={`message message-${msg.role}`}>
            <div className="message-content">{msg.content}</div>
            {msg.toolCalls && msg.toolCalls.length > 0 && (
              <div className="tool-calls">
                {msg.toolCalls.map((tool) => (
                  <div key={tool.id} className="tool-call">
                    <strong>🔧 {tool.toolId}</strong>
                    <details>
                      <summary>查看详情</summary>
                      <pre>输入: {JSON.stringify(tool.input, null, 2)}</pre>
                      <pre>输出: {JSON.stringify(tool.output, null, 2)}</pre>
                    </details>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {streamingText && (
          <div className="message message-assistant streaming">
            {streamingText}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="输入消息..."
        />
        <button type="submit">发送</button>
      </form>
    </div>
  )
}
```

## Trading Bot 自动集成

当 Trading Bot 发生以下事件时，会自动推送消息到持久化 Agent：

### 策略更新事件

当策略状态发生变化时（如价格变动导致盈亏变化），Agent 会收到详细的策略更新信息：

```
📊 交易策略更新

策略 ID: abc-123
交易对: BTC
方向: 做多 (Long)
状态: 活跃中

仓位信息:
- 数量: 0.1234
- 平均入场价: $50,000.00
- 杠杆: 5x

盈亏情况:
- 未实现盈亏: +$500.00 (+2.00%)
- 已实现盈亏: $0.00
...
```

### 策略关闭事件

当策略被关闭时（止盈、止损、手动关闭等），Agent 会收到完整的交易总结：

```
🎉 交易策略已关闭

策略 ID: abc-123
交易对: BTC
方向: 做多 (Long)
关闭原因: 止盈

盈利情况:
- 已实现盈亏: +$500.00 (+2.00%)
- 总手续费: $15.50
...
```

## 最佳实践

### 1. 连接时获取快照

```typescript
// 组件挂载时获取最近消息
useEffect(() => {
  const loadHistory = async () => {
    const snapshot = await trpc.persistentAgent.getSnapshot.query({ limit: 10 })
    setMessages(snapshot.messages)
  }
  loadHistory()
}, [])
```

### 2. 实时订阅

```typescript
// 同时订阅实时更新
useEffect(() => {
  const subscription = trpc.persistentAgent.subscribe.subscribe(...)
  return () => subscription.unsubscribe()
}, [])
```

### 3. 工具调用可视化

```typescript
// 在 UI 中突出显示工具调用
{
  message.toolCalls?.map((tool) => (
    <ToolCallBadge key={tool.id} toolId={tool.toolId} input={tool.input} output={tool.output} />
  ))
}
```

### 4. 错误处理

```typescript
const sendMessage = async (text: string) => {
  try {
    await trpc.persistentAgent.sendMessage.mutate({
      message: text,
      source: 'user',
    })
  } catch (error) {
    console.error('Failed to send message:', error)
    // 显示错误提示
  }
}
```

## 与 tradingChatRouter 的区别

| 特性                 | tradingChatRouter       | persistentAgent           |
| -------------------- | ----------------------- | ------------------------- |
| Agent 实例           | 每个 session 独立       | 全局共享                  |
| 历史记录             | 由 Mastra memory 管理   | 服务层管理（最近 50 条）  |
| 消息处理             | 同步处理                | 队列异步处理              |
| 实时订阅             | 仅流式响应              | 完整事件订阅              |
| Trading Bot 集成     | 无                      | 自动接收状态更新          |
| 工具调用跟踪         | 无                      | 完整记录输入输出          |
| 适用场景             | 独立对话会话            | 全局智能助手/监控面板     |

## 注意事项

1. **共享实例**：所有用户共享同一个 Agent，消息会被所有订阅者看到
2. **消息顺序**：消息按队列顺序处理，同时只处理一条消息
3. **历史限制**：只保留最近 50 条消息，超出部分会被自动清除
4. **工具调用**：所有工具调用都会被记录并推送给订阅者
5. **Trading Bot 事件**：自动接收并处理 trading bot 的状态变化
