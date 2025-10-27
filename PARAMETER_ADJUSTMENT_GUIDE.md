# 交易参数调整对话指南

## 如何访问

1. **启动服务**

   ```bash
   npm run dev
   ```

2. **打开持久化 Agent 页面**

   ```
   http://localhost:3000/persistent-agent
   ```

3. **在聊天界面直接对话**

---

## 对话示例

### 📊 查看当前参数

#### 查看所有参数

```
你: 显示当前的交易参数配置
或: 我想看看现在的风控设置
或: 查看交易参数
```

Agent 会调用 `get_trading_parameters()` 并显示所有参数。

#### 按类别查看

```
你: 显示风险管理相关的参数
或: 查看信号过滤条件
或: 看看止盈止损设置
```

Agent 会调用 `get_trading_parameters(category='risk'/'signal'/'stop_loss')` 显示特定类别。

---

### ✏️ 调整参数

#### 情景1：提高风险，追求更高收益

```
你: 我想提高风险，增加交易金额和敞口
    将最大交易金额改为 200 USDT
    最大投资组合敞口改为 2000 USDT
```

Agent 会：

- 调用 `update_trading_parameters(maxTradeSize=200, maxPortfolioExposure=2000)`
- 确认修改
- 说明新的风险水平

#### 情景2：降低风险，更保守

```
你: 市场波动太大了，我想降低风险
    最大交易金额降到 50 USDT
    最大敞口降到 500 USDT
    单币种只持有1个仓位
```

Agent 会：

- 调用 `update_trading_parameters(maxTradeSize=50, maxPortfolioExposure=500, maxPositionsPerSymbol=1)`
- 更新配置
- 解释新的保守策略

#### 情景3：提高信号质量要求

```
你: 最近假信号太多了，提高筛选标准
    最低置信度改为 80%
    只接受 high 强度的信号
    RSI 超卖阈值改为 25，超买改为 75
```

Agent 会：

- 调用 `update_trading_parameters(minSignalConfidence=80, minSignalStrength='high', rsiOversold=25, rsiOverbought=75)`
- 说明这会过滤掉更多信号，但质量更高

#### 情景4：调整止盈止损

```
你: 我想调整止盈止损比例
    止损改为 3%
    止盈改为 8%
```

Agent 会：

- 调用 `update_trading_parameters(defaultStopLossPercent=3, defaultTakeProfitPercent=8)`
- 计算新的盈亏比
- 评估风险收益比变化

#### 情景5：限制交易频率

```
你: 限制一下交易频率，避免过度交易
    每天最多交易 5 次
    每天最大亏损不超过 100 USDT
```

Agent 会：

- 调用 `update_trading_parameters(maxDailyTrades=5, maxDailyLoss=100)`
- 说明这些限制的保护作用

---

## 快速参数调整命令

### 保守模式

```
你: 切换到保守模式
```

Agent 会设置：

- minTradeSize: 30, maxTradeSize: 50
- maxPortfolioExposure: 500
- minSignalConfidence: 80
- defaultStopLossPercent: 3

### 平衡模式（默认）

```
你: 恢复默认设置
或: 使用平衡模式
```

Agent 会设置：

- minTradeSize: 50, maxTradeSize: 100
- maxPortfolioExposure: 1000
- minSignalConfidence: 70
- defaultStopLossPercent: 5

### 激进模式

```
你: 切换到激进模式，我想要更高收益
```

Agent 会设置：

- minTradeSize: 100, maxTradeSize: 200
- maxPortfolioExposure: 2000
- minSignalConfidence: 65
- defaultStopLossPercent: 7

---

## 自然对话示例

### 示例 1：新手用户

```
你: 嗨，我是新手，不太懂这些参数

Agent: 我来帮你。当前你的设置是平衡模式：
- 每次交易 50-100 USDT
- 总投资不超过 1000 USDT
- 只接受 70% 以上置信度的信号
这是比较稳健的设置，适合新手。

你: 可以再保守一点吗？

Agent: 当然，我帮你调整：
✅ 已更新为保守模式
- 每次交易降低到 30-50 USDT
- 总投资降低到 500 USDT
- 提高信号要求到 80%
这样风险更小，适合学习。
```

### 示例 2：经验用户

```
你: 我发现最近 70% 置信度的信号成功率不高
    把最低置信度提到 75%
    同时 RSI 超卖阈值改为 30

Agent: 好的，我来调整。
分析：
- 提高到 75% 会过滤掉约 30% 的信号
- RSI 30 会在更保守的位置入场
- 预计信号数量减少，但质量提升

✅ 已更新参数
你可以观察一周，看看效果如何。
```

### 示例 3：根据市场环境调整

```
你: BTC 最近波动很大，我想：
    1. 降低每次交易金额到 60 USDT
    2. 止损收紧到 4%
    3. 每天最多交易 3 次

Agent: 理解，市场高波动时确实应该谨慎。

✅ 已更新：
- 最大交易金额：100 → 60 USDT
- 止损：5% → 4%
- 每日交易限制：10 → 3 次

建议：考虑同时提高止盈到 12%，保持 1:3 的盈亏比。
需要我帮你调整吗？

你: 好的，一起改了吧

Agent: ✅ 止盈已更新到 12%
现在盈亏比是 1:3，更有利于长期收益。
```

---

## 参数说明速查表

| 参数                     | 说明         | 建议范围        | 影响                           |
| ------------------------ | ------------ | --------------- | ------------------------------ |
| minSignalConfidence      | 最低置信度   | 60-85%          | 越高越保守，信号越少但质量越高 |
| minSignalStrength        | 最低强度     | low/medium/high | high = 只接受强信号            |
| rsiOversold              | RSI 超卖     | 20-35           | 越低越激进（追低）             |
| rsiOverbought            | RSI 超买     | 65-85           | 越高越激进（追高）             |
| minTradeSize             | 最小金额     | 10-100          | 每次最少投入                   |
| maxTradeSize             | 最大金额     | 50-300          | 每次最多投入                   |
| maxPortfolioExposure     | 最大敞口     | 500-3000        | 总投资上限                     |
| maxPositionsPerSymbol    | 单币最大仓位 | 1-3             | 1 = 不加仓                     |
| defaultStopLossPercent   | 默认止损     | 2-10%           | 越小越容易止损                 |
| defaultTakeProfitPercent | 默认止盈     | 5-20%           | 目标利润                       |
| maxDailyTrades           | 每日最大交易 | 3-20            | 防止过度交易                   |
| maxDailyLoss             | 每日最大亏损 | 50-500          | 每日亏损熔断                   |

---

## 实用技巧

### 1. 渐进式调整

不要一次改太多，观察效果后再继续调整：

```
你: 先把置信度提高到 72%，观察一天
（第二天）
你: 效果不错，再提高到 75%
```

### 2. 基于数据决策

```
你: 查看最近 7 天的交易记录，胜率如何？
Agent: [显示数据]
你: 胜率只有 45%，看来 70% 置信度还是太低
    提高到 75%，同时降低交易金额到 60 USDT
```

### 3. 季节性调整

```
你: 周末市场波动大，临时提高一下止损到 6%
（周一）
你: 恢复止损到 5%
```

### 4. 组合策略

```
你: 创建一个"熊市策略"：
    - 提高置信度到 80%
    - 降低敞口到 600 USDT
    - 收紧止损到 4%
    - 限制每天 3 次交易
```

---

## 注意事项

⚠️ **参数修改后立即生效**

- Agent 在下一次决策时会使用新参数
- 已有持仓不受影响

⚠️ **参数会持久化保存**

- 重启服务后仍然有效
- 记得定期检查配置

⚠️ **合理设置参数范围**

- maxTradeSize 必须 >= minTradeSize
- 止盈应该大于止损（保持正向盈亏比）
- 不要设置极端值

⚠️ **修改会记录到反思日志**

- 所有修改都有历史记录
- 可以追溯查看

---

## 常见问题

**Q: 修改参数会影响已有持仓吗？**
A: 不会。只影响新的交易决策。

**Q: 可以恢复默认设置吗？**
A: 可以，说"恢复默认设置"或"使用平衡模式"。

**Q: 如何知道当前参数是否合适？**
A: 定期让 Agent 分析交易表现，根据胜率、盈亏比调整。

**Q: 参数调整有历史记录吗？**
A: 有，每次修改都会记录在 Working Memory 的反思日志中。

**Q: 可以为不同币种设置不同参数吗？**
A: 目前是全局参数，未来可以扩展为按币种配置。

---

## 测试建议

在正式使用前，建议：

1. **熟悉查看命令**

   ```
   显示当前交易参数
   查看风险管理设置
   ```

2. **小幅调整测试**

   ```
   把最大交易金额改为 60 USDT（小幅降低）
   ```

3. **观察 Agent 反应**
   - Agent 是否正确理解了你的意图？
   - 参数是否更新成功？
   - 新参数是否在决策中生效？

4. **验证效果**
   ```
   显示最近的交易决策，使用的参数是什么？
   ```

开始使用吧！在 http://localhost:3000/persistent-agent 页面直接对话即可。
