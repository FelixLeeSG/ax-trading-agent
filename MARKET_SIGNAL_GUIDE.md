# 市场信号系统使用指南

## 📋 概述

市场信号系统自动监控 BTC、ETH、SOL 的市场数据，并在检测到交易机会时生成信号。系统集成了：

- **CoinGecko API**：获取实时价格和市场数据
- **Alternative.me API**：获取 Fear & Greed 指数
- 自动信号检测和数据库存储

## 🚀 快速开始

### 1. 初始化数据库

首次使用需要初始化数据库表：

```bash
npx tsx scripts/init-signal-db.ts
```

### 2. 配置环境变量

在 `.env` 文件中添加以下配置（**所有配置项都是可选的**）：

```bash
# CoinGecko API Key（可选，不填则使用免费层）
# 免费层限制：30次/分钟，10000次/月
COINGECKO_API_KEY=

# 扫描间隔（Cron 表达式，默认每分钟）
SIGNAL_SCAN_CRON=* * * * *

# 监控币种（默认：bitcoin,ethereum,solana）
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana
```

### 3. 启动服务

启动 Next.js 应用，调度器会自动启动：

```bash
npm run dev
```

你会看到类似输出：

```
✅ Market signal scheduler started
[Scheduler] Running market scan...
[CoinGecko] Fetched market data for 3 coins
[FearGreed] Current index: 51 (Neutral)
📊 [Signal] ETH buy - 24h涨幅 7.35%，当前价格 $4235.65
✓ [Scan] Completed in 1234ms - Signals: 2, Snapshots: 3
```

## 📊 信号类型

### 1. 价格突破信号 (price_breakout)

**触发条件：**

- 24小时涨跌幅 > 5%
- 1小时涨跌幅 > 2%

**示例：**

```
类型：price_breakout
币种：ETH
操作：buy
强度：medium
原因：24h涨幅 7.35%，当前价格 $4235.65
```

### 2. 极端情绪信号 (sentiment_extreme)

**触发条件：**

- Fear & Greed 指数 < 25（极度恐慌）+ BTC 占比 > 60%
- Fear & Greed 指数 > 75（极度贪婪）

**示例：**

```
类型：sentiment_extreme
币种：BTC
操作：buy
强度：high
原因：极度恐慌指数 24，BTC 占比 58.5%，市场避险情绪浓厚，可能是抄底机会
```

### 3. 市场结构信号 (market_structure)

**触发条件：**

- BTC 占比 < 50% 且总市值上涨 > 2%（山寨币季节）

**示例：**

```
类型：market_structure
币种：MARKET
操作：watch
原因：BTC 占比 48.5%，总市值24h增长 3.2%，资金流向山寨币
```

## 🔧 API 使用

### tRPC 路由

系统提供了完整的 tRPC API：

```typescript
// 获取最新信号
const signals = await trpc.marketSignal.getLatestSignals.query({
  symbol: 'BTC', // 可选
  limit: 20, // 可选
})

// 获取未处理的信号
const unprocessed = await trpc.marketSignal.getUnprocessedSignals.query()

// 标记信号为已处理
await trpc.marketSignal.markSignalProcessed.mutate({
  signalId: 'signal-id-here',
})

// 获取最新市场快照
const snapshots = await trpc.marketSignal.getLatestSnapshots.query({
  symbols: ['BTC', 'ETH', 'SOL'],
})

// 手动触发扫描
const result = await trpc.marketSignal.triggerScan.mutate()

// 获取调度器状态
const status = await trpc.marketSignal.getSchedulerStatus.query()

// 启动/停止调度器
await trpc.marketSignal.startScheduler.mutate()
await trpc.marketSignal.stopScheduler.mutate()
```

## 🧪 测试

运行测试脚本验证功能：

```bash
npx tsx scripts/test-signal-scan.ts
```

## 📁 文件结构

```
src/server/services/market-signal/
├── coingecko.provider.ts          # CoinGecko API 封装
├── fear-greed.provider.ts         # Fear & Greed API 封装
├── signal-detector.service.ts     # 信号检测逻辑
├── scheduler.service.ts           # 定时任务调度
└── types.ts                       # 类型定义

src/server/db/
└── signal-repository.ts           # 数据库访问层

src/server/routers/
└── market-signal.ts               # tRPC 路由

scripts/
├── init-signal-db.ts             # 数据库初始化
└── test-signal-scan.ts           # 测试脚本
```

## 🎛️ 配置说明

### Cron 表达式示例

```bash
# 每分钟（默认）
SIGNAL_SCAN_CRON=* * * * *

# 每5分钟
SIGNAL_SCAN_CRON=*/5 * * * *

# 每15分钟
SIGNAL_SCAN_CRON=*/15 * * * *

# 每小时
SIGNAL_SCAN_CRON=0 * * * *

# 工作日 9:00-18:00 每小时
SIGNAL_SCAN_CRON=0 9-18 * * 1-5
```

### 监控币种配置

使用 CoinGecko 的币种 ID（小写）：

```bash
# 只监控 BTC
SIGNAL_MONITORED_SYMBOLS=bitcoin

# 监控主流币
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana

# 添加更多币种
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana,cardano,polkadot
```

## 📊 数据库表

### market_signals

存储检测到的交易信号：

| 字段         | 类型    | 说明                       |
| ------------ | ------- | -------------------------- |
| id           | TEXT    | 唯一ID                     |
| type         | TEXT    | 信号类型                   |
| symbol       | TEXT    | 币种符号                   |
| action       | TEXT    | 操作建议 (buy/sell/watch)  |
| strength     | TEXT    | 信号强度 (high/medium/low) |
| score        | REAL    | 信号评分 (-100 to 100)     |
| reason       | TEXT    | 触发原因                   |
| metadata     | TEXT    | 元数据 (JSON)              |
| created_at   | TEXT    | 创建时间                   |
| expires_at   | TEXT    | 过期时间                   |
| is_processed | INTEGER | 是否已处理                 |

### market_snapshots

存储市场快照数据：

| 字段                        | 类型    | 说明         |
| --------------------------- | ------- | ------------ |
| id                          | TEXT    | 唯一ID       |
| symbol                      | TEXT    | 币种符号     |
| price                       | REAL    | 当前价格     |
| price_change_24h            | REAL    | 24h价格变化  |
| price_change_percentage_24h | REAL    | 24h涨跌幅    |
| volume_24h                  | REAL    | 24h交易量    |
| market_cap                  | REAL    | 市值         |
| fear_greed_index            | INTEGER | 恐慌贪婪指数 |
| btc_dominance               | REAL    | BTC 市场占比 |
| created_at                  | TEXT    | 创建时间     |

## 🔍 常见问题

### Q: CoinGecko API Key 必须填吗？

A: 不必须。不填写会使用免费层（30次/分钟，10000次/月），对于每分钟扫描3个币种完全够用。

### Q: 如何修改信号触发阈值？

A: 编辑 `signal-detector.service.ts` 中的 `SignalDetectionConfig` 默认值：

```typescript
this.config = {
  priceBreakoutThreshold: 5, // 价格突破阈值（%）
  priceBreakout1hThreshold: 2, // 1h突破阈值（%）
  fearThreshold: 25, // 恐慌阈值
  greedThreshold: 75, // 贪婪阈值
  btcDominanceHigh: 60, // BTC高占比阈值
  btcDominanceLow: 50, // BTC低占比阈值
  signalCooldown: 60, // 信号去重时间（分钟）
  ...config,
}
```

### Q: 如何查看历史信号？

A: 使用 tRPC API 或直接查询数据库：

```bash
# 查询数据库
sqlite3 local.db "SELECT * FROM market_signals ORDER BY created_at DESC LIMIT 10"
```

### Q: 系统会自动清理旧数据吗？

A: 会。调度器每小时自动执行清理任务：

- 过期信号（expires_at 过期超过1天）
- 旧快照（7天前的数据）

## 📝 下一步

1. **集成 Agent**：让 Agent 订阅信号事件并自动分析
2. **添加通知**：信号触发时发送通知（邮件/Telegram）
3. **技术指标**：添加 RSI、MACD 等技术指标计算
4. **回测系统**：基于历史数据测试信号准确率

## 🙋 需要帮助？

- 查看日志：检查控制台输出中的 `[SignalDetector]` 和 `[Scheduler]` 标记
- 运行测试：`npx tsx scripts/test-signal-scan.ts`
- 手动触发：通过 tRPC API 调用 `triggerScan`
