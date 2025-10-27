# 🚀 市场信号系统快速启动指南

## 1️⃣ 启动服务

```bash
npm run dev
```

启动成功后，你会立即看到类似输出：

```
✅ Market signal scheduler started
[Scheduler] Running market scan...
[CoinGecko] Fetched market data for 3 coins
[FearGreed] Current index: 51 (Neutral)
[SignalDetector] Detected 2 signals
📊 [Signal] ETH buy - 24h涨幅 7.21%，当前价格 $4225.38
📊 [Signal] SOL buy - 24h涨幅 5.43%，当前价格 $204.17
✓ [Scan] Completed in 1234ms - Signals: 2, Snapshots: 3
```

## 2️⃣ 如何查看信号？

### 方式 1：实时控制台日志（最直接）

服务运行时，每当检测到新信号，会立即打印到控制台：

```
📊 [Signal] BTC sell - 极度贪婪指数 82，市场过热，警惕回调风险
📊 [Signal] ETH buy - 24h涨幅 7.35%，当前价格 $4235.65
```

### 方式 2：数据库查询

**查看最新信号：**

```bash
sqlite3 local.db "SELECT
  symbol,
  action,
  reason,
  datetime(created_at) as time
FROM market_signals
ORDER BY created_at DESC
LIMIT 10"
```

**查看未处理的信号：**

```bash
sqlite3 local.db "SELECT
  symbol,
  action,
  strength,
  reason
FROM market_signals
WHERE is_processed = 0
ORDER BY created_at DESC"
```

**查看市场快照：**

```bash
sqlite3 local.db "SELECT
  symbol,
  price,
  price_change_percentage_24h as change_24h,
  fear_greed_index,
  datetime(created_at) as time
FROM market_snapshots
ORDER BY created_at DESC
LIMIT 10"
```

### 方式 3：通过 tRPC API

在你的代码中调用：

```typescript
// 获取最新信号
const signals = await trpc.marketSignal.getLatestSignals.query({
  limit: 10,
})

// 获取未处理的信号
const unprocessed = await trpc.marketSignal.getUnprocessedSignals.query()

// 获取当前市场快照
const snapshots = await trpc.marketSignal.getLatestSnapshots.query({
  symbols: ['BTC', 'ETH', 'SOL'],
})

// 手动触发扫描
const result = await trpc.marketSignal.triggerScan.mutate()
console.log(`检测到 ${result.signals} 个信号`)
```

### 方式 4：创建简单的查看脚本

创建文件 `scripts/view-signals.ts`：

```typescript
import { SignalRepository, SnapshotRepository } from '../src/server/db/signal-repository'

async function viewSignals() {
  // 查看最新信号
  const signals = await SignalRepository.findSignals({ limit: 5 })
  console.log('\n🚨 最新信号：')
  signals.forEach(s => {
    console.log(`[${s.symbol}] ${s.action} - ${s.reason}`)
    console.log(`  时间: ${s.created_at.toLocaleString()}`)
    console.log(`  强度: ${s.strength} | 评分: ${s.score}\n`)
  })

  // 查看当前价格
  const snapshots = await SnapshotRepository.findLatestSnapshots(['BTC', 'ETH', 'SOL'])
  console.log('📊 当前价格：')
  snapshots.forEach(s => {
    console.log(
      `${s.symbol}: $${s.price.toFixed(2)} (24h: ${s.price_change_percentage_24h.toFixed(2)}%)`
    )
  })
}

viewSignals()
```

运行：

```bash
npx tsx scripts/view-signals.ts
```

## 3️⃣ 信号类型说明

### 🔥 价格突破信号

```
📊 [Signal] ETH buy - 24h涨幅 7.35%，当前价格 $4235.65
```

**触发条件：** 24h 涨跌幅 > 5% 或 1h 涨跌幅 > 2%

### 😱 极端情绪信号

```
📊 [Signal] BTC buy - 极度恐慌指数 24，BTC 占比 58.5%，市场避险情绪浓厚，可能是抄底机会
```

**触发条件：** Fear & Greed 指数 < 25 或 > 75

### 📈 市场结构信号

```
📊 [Signal] MARKET watch - BTC 占比 48.5%，总市值24h增长 3.2%，资金流向山寨币
```

**触发条件：** BTC 占比变化显著

## 4️⃣ 调整扫描频率

默认每分钟扫描一次，修改 `.env` 文件：

```bash
# 每5分钟扫描一次
SIGNAL_SCAN_CRON=*/5 * * * *

# 每15分钟扫描一次
SIGNAL_SCAN_CRON=*/15 * * * *

# 每小时扫描一次
SIGNAL_SCAN_CRON=0 * * * *
```

## 5️⃣ 监控更多币种

修改 `.env` 文件：

```bash
# 添加更多币种（使用 CoinGecko ID）
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana,cardano,polkadot,avalanche-2
```

查找币种 ID：访问 https://www.coingecko.com 搜索币种，URL 中的名称就是 ID

## 6️⃣ 手动触发扫描

### 方法 1：通过脚本

```bash
npx tsx scripts/test-signal-scan.ts
```

### 方法 2：通过 tRPC

```typescript
await trpc.marketSignal.triggerScan.mutate()
```

### 方法 3：通过控制台

在你的应用中添加一个按钮调用 tRPC API

## 7️⃣ 集成到 Agent

在你的 Agent 中订阅信号事件：

```typescript
import { getScheduler } from './services/market-signal/scheduler.service'

const scheduler = getScheduler()

// 监听信号
scheduler.on('signal:detected', async signal => {
  console.log(`🤖 Agent 收到信号: ${signal.symbol} ${signal.action}`)

  // 让 Agent 分析这个信号
  const analysis = await agent.generate(`
    检测到交易信号：
    - 币种：${signal.symbol}
    - 操作建议：${signal.action}
    - 强度：${signal.strength}
    - 原因：${signal.reason}
    - 评分：${signal.score}

    请分析这个信号，给出你的交易建议。
  `)

  console.log('Agent 分析:', analysis)
})
```

## 8️⃣ 常用命令速查

```bash
# 启动服务
npm run dev

# 初始化数据库（首次使用）
npx tsx scripts/init-signal-db.ts

# 测试扫描
npx tsx scripts/test-signal-scan.ts

# 查看最新10条信号
sqlite3 local.db "SELECT symbol, action, reason, datetime(created_at) FROM market_signals ORDER BY created_at DESC LIMIT 10"

# 查看当前价格
sqlite3 local.db "SELECT symbol, price, price_change_percentage_24h FROM market_snapshots ORDER BY created_at DESC LIMIT 3"

# 清空信号数据（重新开始）
sqlite3 local.db "DELETE FROM market_signals; DELETE FROM market_snapshots;"
```

## 9️⃣ 排查问题

### 没看到信号？

1. **检查日志：** 看看是否有 `[SignalDetector] Detected 0 signals`
2. **调低阈值：** 编辑 `signal-detector.service.ts` 中的配置
3. **手动测试：** `npx tsx scripts/test-signal-scan.ts`

### API 调用失败？

1. **检查网络：** CoinGecko 和 Alternative.me 是否可访问
2. **查看错误：** 控制台会显示详细错误信息
3. **添加 API Key：** 如果频繁调用，在 `.env` 添加 `COINGECKO_API_KEY`

### 数据库错误？

```bash
# 重新初始化数据库
npx tsx scripts/init-signal-db.ts
```

## 🎯 下一步

- 将信号接入你的 Agent 进行自动交易决策
- 添加通知功能（Telegram/Email）
- 创建前端界面展示信号
- 添加更多技术指标（RSI、MACD）

---

**提示：** 服务启动后会自动开始监控，无需任何额外操作！🎉
