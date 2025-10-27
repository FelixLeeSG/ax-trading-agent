# 市场信号与 Agent 集成

完整的市场信号系统集成到 Persistent Agent，提供 **工具查询 + 智能推送 + 定期摘要** 三种方式。

## 🎯 功能特性

### 1️⃣ 工具查询（主要方式）

Agent 可以主动使用以下工具查询市场信号：

- **`get_market_signals`** - 获取最新的市场交易信号
  - 支持按币种、强度筛选
  - 只返回未处理的信号
  - 提供详细的信号信息

- **`get_current_prices`** - 获取实时价格数据
  - 24小时/1小时价格变化
  - 市场情绪指标
  - BTC 占比数据

- **`analyze_market_signal`** - 深度分析特定信号
  - 结合历史数据
  - 提供交易建议

- **`mark_signal_processed`** - 标记信号为已处理
  - 避免重复处理
  - 可添加处理备注

### 2️⃣ 智能推送（补充方式）

系统自动推送 **高强度** 信号到 Agent：

- **强度过滤**: 默认只推送 `high` 强度信号
- **评分过滤**: 默认只推送评分 ≥ 60 的信号
- **冷却机制**: 同类型信号 60 分钟内不重复推送
- **自动入队**: 推送的信号直接进入 Agent 消息队列

### 3️⃣ 定期摘要（全局视图）

每 2 小时自动生成市场摘要：

- 时间段内所有信号统计
- 按币种分类统计
- 高强度信号数量
- 市场趋势分析

## ⚙️ 配置说明

在 `.env` 文件中配置以下选项：

```bash
# ===== Market Signal Configuration =====
# CoinGecko API Key (可选)
COINGECKO_API_KEY=

# 市场扫描间隔（Cron 表达式，默认每分钟）
SIGNAL_SCAN_CRON=* * * * *

# 监控的币种（逗号分隔）
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana

# ===== Agent 推送配置 =====
# 是否启用信号推送（默认：true）
SIGNAL_PUSH_ENABLED=true

# 推送最低强度（high/medium/low，默认：high）
SIGNAL_MIN_STRENGTH=high

# 推送最低评分（0-100，默认：60）
SIGNAL_MIN_SCORE=60

# 推送冷却时间（分钟，默认：60）
SIGNAL_PUSH_COOLDOWN=60

# 是否启用定期摘要（默认：true）
SIGNAL_SUMMARY_ENABLED=true

# 摘要间隔（分钟，默认：120，即2小时）
SIGNAL_SUMMARY_INTERVAL=120
```

## 🚀 使用方式

### 方式 1: Agent 主动查询（推荐）

用户可以直接询问 Agent：

```
用户: 现在有什么交易信号？
Agent: 让我查询一下最新的市场信号...
      [调用 get_market_signals 工具]

      目前检测到 2 个高强度信号：

      1. BTC 价格突破 - 做多
         强度: high
         评分: 72
         原因: 24h涨幅 7.2%，1h涨幅 2.5%

      2. ETH 极端情绪 - 观察
         强度: medium
         评分: 45
         原因: Fear & Greed 指数降至 23，极度恐慌
```

```
用户: BTC 现在多少钱？
Agent: 让我查询一下 BTC 的实时数据...
      [调用 get_current_prices 工具]

      BTC 当前价格: $68,542.31
      24小时变化: +7.2% (+$4,582.15)
      1小时变化: +2.5% (+$1,672.08)

      市场情绪: Fear & Greed 指数 68 (贪婪)
      BTC 占比: 54.2%
```

### 方式 2: 系统自动推送

当检测到高强度信号时，系统会自动推送：

```
系统 → Agent: 🚨 检测到高强度交易信号

[价格突破] BTC - 做多 ⬆️
强度: high
评分: 72
原因: 24h涨幅 7.2%，1h涨幅 2.5%

当前价格: $68,542.31
24h变化: +7.2%
成交量: $42.3B

建议: 24小时涨幅超过7%，且1小时保持强势上涨，考虑做多机会。建议设置止损价格。

---
您可以使用 `analyze_market_signal` 工具进行深度分析
```

Agent 会在下次用户交互时提醒用户这个信号。

### 方式 3: 定期摘要

每 2 小时，Agent 会收到市场摘要：

```
系统 → Agent: 📊 市场信号定期摘要 (过去 2.0 小时)

检测到 5 个信号，其中 2 个高强度信号

按币种统计:
- BTC: 做多 2, 做空 0, 观察 1
- ETH: 做多 1, 做空 1, 观察 0
- SOL: 做多 0, 做空 0, 观察 0

建议: 根据信号数量和市场趋势，考虑是否需要调整交易策略。
```

## 🔄 工作流程

```mermaid
graph LR
    A[市场扫描器] -->|每分钟扫描| B[信号检测器]
    B -->|检测到信号| C[信号通知器]
    C -->|过滤 + 冷却| D{是否推送?}
    D -->|是| E[Agent 消息队列]
    D -->|否| F[数据库存储]

    C -->|定期| G[生成摘要]
    G --> E

    H[用户] -->|询问| I[Agent]
    I -->|调用工具| J[查询数据库]
    J -->|返回信号| I
    I -->|回复| H
```

## 📝 示例场景

### 场景 1: 主动查询 + 深度分析

```
用户: 帮我看看现在有什么交易机会
Agent: [调用 get_market_signals]
      检测到 BTC 价格突破信号，让我深度分析一下...
      [调用 analyze_market_signal]

      根据分析，BTC 在过去 24 小时上涨 7.2%，且：
      - 突破了前期高点 $65,000
      - 成交量显著放大
      - Fear & Greed 指数 68，市场情绪偏贪婪

      建议: 可以考虑小仓位做多，止损设在 $66,000

Agent: [调用 mark_signal_processed，添加备注]
```

### 场景 2: 自动推送 + 用户决策

```
系统: [检测到高强度信号，自动推送到 Agent]
用户: (打开界面) 有什么更新吗？
Agent: 刚刚收到一个高强度交易信号：
      BTC 24小时涨幅 7.2%，建议关注做多机会。

      您想了解详细分析吗？
用户: 是的
Agent: [调用 analyze_market_signal + get_current_prices]
      ...详细分析...
```

### 场景 3: 定期摘要 + 策略调整

```
系统: [每 2 小时生成摘要]
用户: 今天市场怎么样？
Agent: 根据过去 2 小时的数据：
      - 检测到 5 个信号，2 个高强度
      - BTC 偏多头，ETH 偏中性
      - 整体市场情绪偏贪婪

      建议: 可以考虑在 BTC 上加大仓位，ETH 保持观望
```

## 🛠️ 高级用法

### 调整推送阈值

如果觉得推送太频繁，可以提高阈值：

```bash
SIGNAL_MIN_STRENGTH=high  # 只推送高强度
SIGNAL_MIN_SCORE=80       # 提高评分要求到 80
SIGNAL_PUSH_COOLDOWN=120  # 冷却时间延长到 2 小时
```

### 关闭推送，仅使用工具查询

```bash
SIGNAL_PUSH_ENABLED=false
SIGNAL_SUMMARY_ENABLED=false
```

此时 Agent 只能通过工具主动查询信号。

### 增加摘要频率

```bash
SIGNAL_SUMMARY_INTERVAL=60  # 每小时一次摘要
```

## 🔍 查看信号

除了通过 Agent，还可以通过以下方式查看信号：

### 1. 脚本查看

```bash
npx tsx scripts/view-signals.ts
```

### 2. tRPC API

前端可以调用：

```typescript
const signals = await trpc.marketSignal.getSignals.query({ limit: 10 })
const prices = await trpc.marketSignal.getCurrentPrices.query({
  symbols: ['BTC', 'ETH', 'SOL'],
})
```

## 📊 信号类型

系统检测 3 种类型的信号：

1. **价格突破 (price_breakout)**
   - 24小时涨跌幅 > 5%
   - 1小时涨跌幅 > 2%
   - 动作: buy (做多) 或 sell (做空)

2. **极端情绪 (sentiment_extreme)**
   - Fear & Greed < 25: 极度恐慌 → buy
   - Fear & Greed > 75: 极度贪婪 → sell
   - 动作: buy, sell, 或 watch (观察)

3. **市场结构 (market_structure)**
   - BTC 占比 > 60%: 山寨季结束 → watch
   - BTC 占比 < 50%: 山寨季开始 → watch
   - 动作: watch

## 🎓 最佳实践

1. **优先使用工具查询**: Agent 可以根据用户问题灵活查询
2. **关注高强度推送**: 系统推送的都是重要信号，不要错过
3. **定期查看摘要**: 了解市场整体趋势
4. **标记已处理信号**: 避免重复处理同一信号
5. **结合其他数据**: 不要仅依赖信号，结合持仓、市场数据综合判断

## 🚧 故障排查

### Agent 收不到推送

1. 检查配置: `SIGNAL_PUSH_ENABLED=true`
2. 检查阈值: 降低 `SIGNAL_MIN_SCORE` 和 `SIGNAL_MIN_STRENGTH`
3. 查看日志: 是否有 `[AgentIntegration] Sent signal_push to agent`

### 工具调用失败

1. 检查数据库: `npx tsx scripts/view-signals.ts`
2. 检查调度器: 日志中是否有 `[Scan] Completed`
3. 手动扫描: `npx tsx scripts/test-signal-scan.ts`

### 摘要不生成

1. 检查配置: `SIGNAL_SUMMARY_ENABLED=true`
2. 检查时间间隔: `SIGNAL_SUMMARY_INTERVAL` (分钟)
3. 检查信号数量: 如果时间段内无信号，不会生成摘要

## 🎉 总结

现在你有了一个完整的市场信号系统，集成了：

✅ **工具查询**: Agent 可以主动获取信号和价格数据
✅ **智能推送**: 高强度信号自动通知
✅ **定期摘要**: 全局市场视图
✅ **灵活配置**: 根据需求调整阈值和频率
✅ **完整追踪**: 信号处理状态管理

享受智能交易吧！🚀
