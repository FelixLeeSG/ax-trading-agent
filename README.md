# AX Trading Agent 🤖

基于 AI 的智能加密货币交易系统，集成 Mastra AI Agent 框架和 Hyperliquid 去中心化交易所。

## 特性

### 🤖 持久化交易助手

- **全局共享 Agent**：所有用户共享同一个 AI 实例，提供一致的交易体验
- **长期记忆**：保留最近 50 条消息历史，支持上下文连贯对话
- **实时交易监控**：自动接收 Trading Bot 状态更新并提供智能分析
- **工具调用跟踪**：完整记录所有工具调用的输入输出
- **流式响应**：实时显示 AI 生成内容，提升用户体验

### ⚡ 交易功能

- 开多/空仓位
- 设置止盈止损
- 实时行情查询
- 仓位管理
- 交易历史记录

### 🎨 现代化 UI

- 响应式设计
- 实时消息同步
- 工具调用可视化
- 队列状态监控

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

创建 `.env.local` 文件：

```bash
# AI 服务配置
OPENROUTER_API_KEY=your_api_key
OPENROUTER_MODEL=google/gemini-2.5-flash-lite

# Hyperliquid 配置
HYPERLIQUID_PRIVATE_KEY=your_private_key
HYPERLIQUID_WALLET_ADDRESS=your_wallet_address
HYPERLIQUID_TESTNET=true
```

### 3. 启动开发服务器

```bash
npm run dev
```

访问 [http://localhost:3000](http://localhost:3000)

## 页面导航

- **[持久化交易助手](http://localhost:3000/persistent-agent)** - 全局共享的 AI 交易助手
- **[交易对话](http://localhost:3000/trading-stream)** - 独立会话的交易界面
- **[交易管理](http://localhost:3000/trading)** - 策略和仓位管理
- **[聊天助手](http://localhost:3000/chat-stream)** - 通用 AI 对话

## 文档

- [持久化 Agent 完整 API 文档](./docs/persistent-agent-usage.md)
- [快速开始指南](./docs/persistent-agent-quickstart.md)

## 技术栈

- **前端**: Next.js 15, React, TypeScript, TailwindCSS
- **后端**: tRPC, Node.js
- **AI**: Mastra AI Agent Framework
- **交易所**: Hyperliquid SDK
- **数据库**: Turso (LibSQL)

## 项目结构

```
src/
├── app/                          # Next.js 页面
│   ├── persistent-agent/         # 持久化 Agent 页面
│   ├── trading-stream/           # 交易对话页面
│   └── ...
├── server/
│   ├── routers/                  # tRPC 路由
│   │   ├── persistent-agent.ts   # 持久化 Agent API
│   │   ├── trading.ts            # 交易 API
│   │   └── ...
│   ├── services/
│   │   ├── persistent-agent-service.ts      # Agent 服务
│   │   ├── trading-bot.ts                   # 交易机器人
│   │   └── trading-bot-integration.ts       # Trading Bot 集成
│   └── mastra/                   # Mastra Agent 配置
└── trpc/                         # tRPC 客户端配置
```

## 核心功能演示

### 发送消息

```typescript
const result = await trpc.persistentAgent.sendMessage.mutate({
  message: '帮我查看当前的持仓情况',
  source: 'user',
})
```

### 订阅实时更新

```typescript
trpc.persistentAgent.subscribe.subscribe(undefined, {
  onData: event => {
    if (event.type === 'message') {
      // 处理新消息
    } else if (event.type === 'tool-call') {
      // 处理工具调用
    }
  },
})
```

### 获取消息历史

```typescript
const snapshot = await trpc.persistentAgent.getSnapshot.query({ limit: 10 })
```

## 部署

### 部署到 Railway（推荐）

Railway 提供自动 GitHub 部署、长期运行服务、数据库持久化和公网访问。

#### 快速部署步骤：

1. 访问 [railway.app](https://railway.app) 并连接 GitHub 仓库
2. 选择数据库方案：
   - Railway Volume + SQLite（小规模）
   - Turso 云数据库（生产环境推荐）
3. 设置环境变量（详见部署指南）
4. 自动部署完成，获取公网 URL

**详细部署指南**:

- [RAILWAY_DEPLOYMENT.md](./RAILWAY_DEPLOYMENT.md) - 完整部署流程
- [DATABASE_PERSISTENCE_GUIDE.md](./DATABASE_PERSISTENCE_GUIDE.md) - 数据库持久化方案
- [DEPLOYMENT_CHECKLIST.md](./DEPLOYMENT_CHECKLIST.md) - 部署检查清单

### CI/CD

项目已配置 GitHub Actions 工作流：

- **CI 检查**: 自动运行 lint、类型检查、测试和构建
- **自动部署**: Push 到 main 分支自动触发 Railway 部署

查看工作流配置：[.github/workflows/](./.github/workflows/)

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!
