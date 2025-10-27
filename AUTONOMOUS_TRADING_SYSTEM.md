# 🤖 自动交易系统 - 完整指南

## 🎯 系统概述

这是一个**完全自动化**的加密货币交易系统，Agent 会自主分析市场信号并执行交易，无需用户批准。

### 核心特性

✅ **完全自主决策** - Agent 独立分析和交易，不询问用户
✅ **技术分析支持** - K线、RSI、MACD、布林带等专业指标
✅ **智能信号推送** - 每分钟扫描市场，高强度信号自动推送
✅ **严格风险管理** - 强制止损/止盈，仓位限制，杠杆控制
✅ **24/7 持久化服务** - 系统持续运行，不间断监控市场
✅ **决策记录** - 所有交易决策记录在 Working Memory

## 🔄 工作流程

```
市场扫描器 (每分钟)
    ↓
检测信号 (价格突破/极端情绪/市场结构)
    ↓
信号过滤 (强度 ≥ medium, 评分 ≥ 60)
    ↓
推送到 Agent (强制要求响应)
    ↓
Agent 自动分析:
  1. analyze_technicals() - 技术分析
  2. get_portfolio_summary() - 检查仓位
  3. list_strategies() - 避免重复
    ↓
风险评估:
  ✓ 技术置信度 ≥ 70%
  ✓ 信号强度 high/medium
  ✓ 无重复持仓
  ✓ 总仓位 < $1000
    ↓
决策:
  ├─ 满足条件 → 执行交易 (open_long/short)
  └─ 不满足 → 拒绝信号 (mark_signal_processed)
    ↓
记录到 Working Memory
```

## 🛠️ Agent 工具集 (共 11 个)

### 1️⃣ 交易工具 (4个)

| 工具              | 用途         | 参数                                               |
| ----------------- | ------------ | -------------------------------------------------- |
| `open_long`       | 开多单       | symbol, amountUsdt, leverage, stopLoss, takeProfit |
| `open_short`      | 开空单       | symbol, amountUsdt, leverage, stopLoss, takeProfit |
| `close_position`  | 平仓         | strategyId, closeType, reason                      |
| `get_market_data` | 获取市场数据 | symbol (可选)                                      |

### 2️⃣ 市场信号工具 (4个)

| 工具                    | 用途           | 输出                        |
| ----------------------- | -------------- | --------------------------- |
| `get_market_signals`    | 获取未处理信号 | 信号列表 (强度、评分、原因) |
| `get_current_prices`    | 获取实时价格   | 价格、24h变化、情绪指数     |
| `analyze_market_signal` | 深度分析信号   | 结合历史数据的详细分析      |
| `mark_signal_processed` | 标记信号已处理 | 避免重复处理                |

### 3️⃣ 技术分析工具 (3个)

| 工具                       | 用途         | 输出                                |
| -------------------------- | ------------ | ----------------------------------- |
| `get_kline_data`           | 获取K线数据  | OHLC数据 (开/高/低/收)              |
| `get_technical_indicators` | 计算技术指标 | RSI, MACD, SMA, EMA, 布林带         |
| `analyze_technicals`       | 完整技术分析 | 趋势、强度、支撑/阻力、建议、置信度 |

## 📊 技术指标说明

### RSI (相对强弱指标)

- **< 30**: 超卖，潜在买入机会
- **30-50**: 空头区域
- **50-70**: 多头区域
- **> 70**: 超买，注意回调

### MACD (指数平滑异同移动平均线)

- **金叉** (MACD > Signal): 买入信号
- **死叉** (MACD < Signal): 卖出信号
- **柱状图 > 0**: 多头强势
- **柱状图 < 0**: 空头强势

### 移动平均线 (SMA/EMA)

- **价格 > SMA20 > SMA50**: 上升趋势
- **价格 < SMA20 < SMA50**: 下降趋势
- **价格在 SMA20 附近**: 趋势不明

### 布林带 (Bollinger Bands)

- **触及上轨**: 超买，可能回调
- **触及下轨**: 超卖，可能反弹
- **带宽收窄**: 准备大幅波动
- **带宽扩张**: 波动性增加

## 🛡️ 风险管理规则

### 仓位管理

```
单笔交易: $50-100 USDT
总仓位: 最多 $1000 USDT
杠杆: 固定 1x (不使用杠杆)
单币种: 最多 1 个持仓
```

### 必须条件 (ALL must be met)

```
✓ 技术分析置信度 ≥ 70%
✓ 信号强度: high 或 medium
✓ RSI: 20-80 之间 (避免极端)
✓ 该币种无现有持仓
✓ 总仓位 < $1000 USDT
```

### 止损/止盈 (REQUIRED)

```
止损: 3-5% 距离
  - 做多: entry * 0.95
  - 做空: entry * 1.05
  - 使用技术分析的支撑位

止盈: 5-10% 距离
  - 做多: entry * 1.07
  - 做空: entry * 0.93
  - 使用技术分析的阻力位
```

## 🚨 自动决策示例

### 示例 1: 成功交易

```
收到信号:
  币种: BTC
  类型: price_breakout
  操作: buy
  强度: high
  评分: 75

Agent 分析:
  1. analyze_technicals('BTC')
     → 趋势: bullish, 置信度: 78%, 支撑: $65000, 阻力: $68000

  2. get_portfolio_summary()
     → 总仓位: $200 USDT

  3. list_strategies({symbol: 'BTC'})
     → 持仓数: 0

风险评估:
  ✅ 置信度 78% ≥ 70%
  ✅ 强度 'high'
  ✅ 无BTC持仓
  ✅ 总仓位 $200 < $1000
  ✅ RSI 55 (正常范围)

决策: TRADE
  open_long({
    symbol: 'BTC',
    amountUsdt: 80,
    leverage: 1,
    entryType: 'market',
    stopLossPrice: 65000,   // 技术支撑位
    takeProfitPrice: 68000  // 技术阻力位
  })

  mark_signal_processed({
    signalId: 'xxx',
    processed: true,
    action: 'traded',
    note: 'BTC long opened, confidence 78%, SL $65k TP $68k'
  })
```

### 示例 2: 拒绝信号

```
收到信号:
  币种: ETH
  类型: sentiment_extreme
  操作: buy
  强度: medium
  评分: 65

Agent 分析:
  1. analyze_technicals('ETH')
     → 趋势: bearish, 置信度: 55%, RSI: 85

  2. get_portfolio_summary()
     → 总仓位: $900 USDT

  3. list_strategies({symbol: 'ETH'})
     → 持仓数: 0

风险评估:
  ❌ 置信度 55% < 70%
  ❌ RSI 85 > 80 (超买)
  ❌ 总仓位 $900 + $80 > $1000

决策: REJECT
  mark_signal_processed({
    signalId: 'yyy',
    processed: true,
    action: 'ignored',
    note: '拒绝原因: 技术分析置信度不足(55%), RSI超买(85), 接近仓位上限'
  })
```

## ⚙️ 配置说明

### 环境变量 (.env)

```bash
# ===== 市场扫描 =====
SIGNAL_SCAN_CRON=* * * * *  # 每分钟扫描
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana

# ===== 信号推送 =====
SIGNAL_PUSH_ENABLED=true
SIGNAL_MIN_STRENGTH=high      # high/medium/low
SIGNAL_MIN_SCORE=60           # 0-100
SIGNAL_PUSH_COOLDOWN=60       # 分钟

# ===== 定期摘要 =====
SIGNAL_SUMMARY_ENABLED=true
SIGNAL_SUMMARY_INTERVAL=120   # 分钟 (2小时)

# ===== CoinGecko API (可选) =====
COINGECKO_API_KEY=
```

### 调整推送频率

**更激进 (更多信号)**:

```bash
SIGNAL_MIN_STRENGTH=medium
SIGNAL_MIN_SCORE=50
SIGNAL_PUSH_COOLDOWN=30
```

**更保守 (只要高质量)**:

```bash
SIGNAL_MIN_STRENGTH=high
SIGNAL_MIN_SCORE=80
SIGNAL_PUSH_COOLDOWN=120
```

**完全关闭推送 (仅手动查询)**:

```bash
SIGNAL_PUSH_ENABLED=false
SIGNAL_SUMMARY_ENABLED=false
```

## 🧪 测试

### 1. 测试技术分析

```bash
npx tsx scripts/test-technical-analysis.ts
```

验证:

- K线数据获取
- 技术指标计算 (RSI, MACD, MA, BB)
- 价格行为分析
- 交易建议生成

### 2. 测试信号集成

```bash
npx tsx scripts/test-agent-integration.ts
```

验证:

- 信号检测
- 推送到 Agent
- Agent 消息队列
- 工具可用性

### 3. 手动触发信号

```bash
npx tsx scripts/test-signal-scan.ts
```

手动触发一次市场扫描，查看是否有信号生成。

## 📈 监控和观察

### 查看信号

```bash
npx tsx scripts/view-signals.ts
```

### 查看 Agent 界面

```
http://localhost:3000/persistent-agent
```

在这里可以看到:

- Agent 收到的信号推送
- Agent 的分析过程
- Agent 的交易决策
- 工具调用记录

### 日志

```
[Scheduler] Running market scan...
[SignalDetector] Detected 2 signals
[SignalNotifier] Pushing signal to agent: BTC buy - REQUIRES ACTION
📊 [AgentIntegration] Sent signal_alert to agent
📥 Message enqueued from system: xxx
🔄 Processing message: xxx
🔧 Tool called: analyze_technicals
🔧 Tool called: get_portfolio_summary
🔧 Tool called: open_long
🔧 Tool called: mark_signal_processed
✅ Message processed: xxx (2340ms, 4 tool calls)
```

## 🔒 安全建议

1. **从小额开始**: 先用 $50-100 测试
2. **设置总仓位上限**: 默认 $1000，可以更低
3. **不使用杠杆**: 保持 leverage=1
4. **监控初期表现**: 观察几天后再增加额度
5. **定期检查**: 至少每天查看一次持仓
6. **备份数据**: 定期备份数据库和配置

## ❓ FAQ

### Q: Agent 会自动交易吗？

A: 是的，当收到高强度信号且满足所有风险条件时，Agent 会自动执行交易。

### Q: 我可以阻止某些交易吗？

A: 可以通过调整配置来控制:

- 提高 `SIGNAL_MIN_SCORE` 要求更高评分
- 设置 `SIGNAL_PUSH_ENABLED=false` 关闭自动推送
- 降低总仓位上限

### Q: Agent 会亏光我的钱吗？

A: 有严格的风险控制:

- 总仓位上限 $1000
- 单笔最多 $100
- 强制止损
- 无杠杆

### Q: 如何提高交易成功率？

A:

- 提高技术分析置信度要求 (改Agent instructions)
- 只交易 `SIGNAL_MIN_STRENGTH=high` 信号
- 提高 `SIGNAL_MIN_SCORE` 到 80+
- 关注市场情绪 (避免极端贪婪时买入)

### Q: Agent 会同时开多个仓位吗？

A: 会，但有限制:

- 同一币种最多 1 个持仓
- 总仓位不超过 $1000
- 每个仓位独立设置 SL/TP

### Q: 技术分析准确吗？

A: 技术分析是辅助工具，不是预测未来。系统会:

- 结合多个指标 (RSI, MACD, MA, BB)
- 计算置信度
- 只在高置信度时交易
- 但市场总有不确定性

## 🎯 最佳实践

1. **初期观察**: 运行3-7天，观察Agent决策质量
2. **调整参数**: 根据表现调整信号阈值和仓位大小
3. **定期回顾**: 每周检查 Working Memory，看Agent是否在学习
4. **不要贪婪**: 保持小仓位，积累经验
5. **市场多样性**: 不要只盯一个币种
6. **止损优先**: 宁可错过机会，不要抗单

## 🚀 启动系统

```bash
# 1. 配置环境变量
cp .env.example .env
# 编辑 .env 填写配置

# 2. 启动服务器
npm run dev

# 3. 观察日志
# 看到 "Market signal agent integration ready" 即成功

# 4. 打开界面
open http://localhost:3000/persistent-agent

# 5. 等待信号
# 系统每分钟扫描，有信号会自动推送给 Agent
```

## 📚 相关文档

- [市场信号系统](./MARKET_SIGNAL_GUIDE.md)
- [Agent集成说明](./MARKET_SIGNAL_AGENT_INTEGRATION.md)
- [快速开始](./QUICK_START_SIGNALS.md)

---

**⚠️ 重要提示**: 这是自动交易系统，涉及真实资金。请充分理解风险管理规则后再使用。建议先在测试网测试。

**💡 享受自动交易！但记住 - 永远不要投入超过你能承受的损失。** 🚀
