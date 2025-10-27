# Bug 修复文档

## 概述

本文档详细说明了在测试过程中发现并修复的所有 bug，以及为防止这些问题再次出现而添加的验证机制。

## 发现的 Bug 及修复方案

### Bug 1: 资产索引硬编码 ❌ → ✅

**问题描述**:

```typescript
// 旧代码 - 硬编码资产索引
private getAssetIndex(symbol: string): number {
  const mapping: Record<string, number> = {
    BTC: 0,  // ❌ 不准确！实际 BTC 索引是 3
    ETH: 1,
    SOL: 2,
    ARB: 3,
  }
  return mapping[symbol] ?? 0
}
```

**问题影响**: 下单时使用错误的资产索引，导致订单失败

**修复方案**:

```typescript
// 新代码 - 动态获取资产索引
async getAssetIndex(symbol: string): Promise<number> {
  const meta = await this.getMeta()
  const assetInfo = await this.getAssetInfo(symbol)
  return meta.universe.indexOf(assetInfo)  // ✅ 正确的动态索引
}
```

**测试验证**: ✅ 通过真实订单测试，BTC 索引正确返回 3

---

### Bug 2: 价格精度错误 ❌ → ✅

**问题描述**:

```typescript
// 旧代码 - 错误地使用数量精度格式化价格
async formatPrice(symbol: string, price: number): Promise<number> {
  const assetInfo = await this.getAssetInfo(symbol)
  const szDecimals = assetInfo.szDecimals  // ❌ 这是数量精度，不是价格精度！
  return parseFloat(price.toFixed(szDecimals))
}
```

**问题影响**:

- BTC 价格 `117750.33` 被错误格式化为 `117750.33000`（5位小数）
- Hyperliquid 拒绝订单，报错：`Order has invalid price`

**错误日志**:

```
[OrderExecution] 格式化价格 { original: 117770.22, formatted: 117770.22 }
ApiRequestError: Order 0: Order has invalid price.
```

**发现过程**:
通过查询订单簿发现：

```bash
买单前 5 档:
  1. 价格: 115375.0  # ✅ 注意都是整数！
  2. 价格: 115354.0
  3. 价格: 115352.0
```

**修复方案**:

```typescript
// 新代码 - 基于价格大小的智能精度判断
async formatPrice(symbol: string, price: number): Promise<number> {
  if (price >= 1000) {
    return Math.round(price)  // ✅ 高价币种（BTC, ETH）：整数
  } else if (price >= 10) {
    return parseFloat(price.toFixed(1))  // 中等价格：1位小数
  } else if (price >= 0.1) {
    return parseFloat(price.toFixed(2))  // 低价格：2位小数
  } else {
    return parseFloat(price.toFixed(4))  // 极低价格：4位小数
  }
}
```

**测试验证**: ✅ BTC 价格 `117770.22` 正确格式化为 `117770`（整数）

---

### Bug 3: 订单数量太小被舍入为 0 ❌ → ✅

**问题描述**:

```
订单金额: 0.5 USDC
计算数量: 0.000004330335297862114 BTC
格式化数量: 0  # ❌ 被舍入为 0！
```

**问题影响**:

```
ApiRequestError: Order 0: Order has zero size.
```

**修复方案**:

1. **添加订单验证**:

```typescript
async validateOrder(params: {
  symbol: string
  price: number
  quantity: number
}): Promise<{ valid: boolean; error?: string }> {
  // 检查格式化后数量是否为0
  const formattedQty = await this.formatQuantity(params.symbol, params.quantity)
  if (formattedQty === 0) {
    const minQty = await this.getMinQuantity(params.symbol)
    return {
      valid: false,
      error: `Order quantity too small. Minimum quantity: ${minQty}`,
    }
  }

  // 检查订单金额是否满足最小要求
  const orderValue = this.calculateOrderValue(params.price, formattedQty)
  if (orderValue < HyperliquidUtils.MIN_ORDER_VALUE_USD) {
    return {
      valid: false,
      error: `Order value $${orderValue.toFixed(2)} is below minimum $10`,
    }
  }

  return { valid: true }
}
```

2. **在下单前调用验证**:

```typescript
const validation = await this.utils.validateOrder({
  symbol: params.symbol,
  price: orderPrice,
  quantity: formattedQty,
})

if (!validation.valid) {
  this.logger.error('订单验证失败', { error: validation.error })
  return {
    orderId: undefined,
    status: 'error',
    error: validation.error,
  }
}
```

**测试验证**: ✅ 订单金额 $11 通过验证并成功下单

---

### Bug 4: 最小订单金额限制 ❌ → ✅

**问题描述**:

```
订单金额: 2 USDC
ApiRequestError: Order 0: Order must have minimum value of $10. asset=3
```

**修复方案**:

1. **添加常量定义**:

```typescript
export class HyperliquidUtils {
  public static readonly MIN_ORDER_VALUE_USD = 10 // 最小订单金额 $10
  public static readonly PRICE_SLIPPAGE_MARKET_ORDER = 0.05 // 市价单滑点 5%
}
```

2. **在验证中检查**:

```typescript
const orderValue = this.calculateOrderValue(params.price, formattedQty)
if (orderValue < HyperliquidUtils.MIN_ORDER_VALUE_USD) {
  return {
    valid: false,
    error: `Order value $${orderValue.toFixed(2)} is below minimum $10`,
  }
}
```

**测试验证**: ✅ 使用 $11 订单成功下单

---

### Bug 5: 市价单价格处理错误 ❌ → ✅

**问题描述**:

```typescript
// 旧代码 - 市价单使用价格 0
orderPrice = 0 // ❌ Hyperliquid 可能拒绝此价格
```

**修复方案**:

```typescript
// 新代码 - 市价单转换为带滑点的限价单
if (params.orderType === 'market') {
  // 获取当前价格
  const currentPrice = await this.marketData.getCurrentPrice(params.symbol)
  const slippage = HyperliquidUtils.PRICE_SLIPPAGE_MARKET_ORDER // 5%

  // 买入：使用高于市价的价格；卖出：使用低于市价的价格
  const priceWithSlippage =
    params.side === 'buy'
      ? currentPrice * (1 + slippage) // +5%
      : currentPrice * (1 - slippage) // -5%

  orderPrice = await this.utils.formatPrice(params.symbol, priceWithSlippage)

  this.logger.debug('市价单转换为限价单', {
    currentPrice,
    slippage: `${(slippage * 100).toFixed(1)}%`,
    priceWithSlippage: orderPrice,
  })
}
```

**好处**:

- ✅ 避免 "invalid price" 错误
- ✅ 保证成交（市价买入时价格略高于市价）
- ✅ 限制最大滑点（最多 5%）

**测试验证**: ✅ 市价单成功转换并成交

---

## 新增功能

### 1. 订单参数验证

**文件**: `src/server/services/hyperliquid-utils.ts`

```typescript
/**
 * 验证订单参数
 * 返回验证结果和错误信息
 */
async validateOrder(params: {
  symbol: string
  price: number
  quantity: number
}): Promise<{ valid: boolean; error?: string }>
```

**验证项目**:

- ✅ 数量 > 0
- ✅ 格式化后数量 != 0
- ✅ 订单金额 >= $10

### 2. 辅助方法

```typescript
// 获取最小订单数量
async getMinQuantity(symbol: string): Promise<number>

// 计算订单价值
calculateOrderValue(price: number, quantity: number): number
```

---

## 测试覆盖

### 测试统计

- **测试文件**: 3 个
- **测试用例**: 30 个
- **通过率**: 100% ✅

### 测试文件

1. `test/hyperliquid-utils.test.ts` - 12个测试
2. `test/market-data.service.test.ts` - 7个测试
3. `test/order-execution.service.test.ts` - 11个测试

---

## 真实订单测试结果

### 测试订单详情

```bash
✅ 订单详情:
- 订单 ID: 41767440470
- 状态: 已成交 (filled)
- 成交数量: 0.0001 BTC
- 平均成交价: $115,566.00
- 持仓数量: 0.0001 BTC
- 未实现盈亏: -0.021 USDC
```

### 关键日志

```
[OrderExecution] 资产索引 { symbol: "BTC", index: 3 }  ✅ 正确
[OrderExecution] 格式化数量 { original: 0.0001, formatted: 0.0001 }  ✅ 正确
[OrderExecution] 格式化价格 { original: 117770.22, formatted: 117770 }  ✅ 整数
[OrderExecution] 订单已成交 { totalSz: "0.0001", avgPx: "115566.0" }  ✅ 成功
```

---

## 使用指南

### 1. 下单前验证

```typescript
// 在 order-execution.service.ts 中
const validation = await this.utils.validateOrder({
  symbol: params.symbol,
  price: orderPrice,
  quantity: formattedQty,
})

if (!validation.valid) {
  return {
    orderId: undefined,
    status: 'error',
    error: validation.error,
  }
}
```

### 2. 检查最小订单金额

```typescript
import { HyperliquidUtils } from './hyperliquid-utils'

// 确保订单金额 >= $10
const minOrderValue = HyperliquidUtils.MIN_ORDER_VALUE_USD
if (orderAmount < minOrderValue) {
  throw new Error(`Minimum order value is $${minOrderValue}`)
}
```

### 3. 使用正确的价格精度

```typescript
// ✅ 让工具类自动处理
const formattedPrice = await utils.formatPrice(symbol, price)

// ❌ 不要手动格式化
const wrongPrice = parseFloat(price.toFixed(5)) // 错误！
```

---

## 预防措施

### 代码审查清单

在添加新的交易功能时，请确保：

- [ ] 使用 `utils.getAssetIndex()` 获取资产索引（不要硬编码）
- [ ] 使用 `utils.formatPrice()` 格式化价格
- [ ] 使用 `utils.formatQuantity()` 格式化数量
- [ ] 调用 `utils.validateOrder()` 验证订单参数
- [ ] 检查订单金额是否 >= `HyperliquidUtils.MIN_ORDER_VALUE_USD`
- [ ] 市价单转换为带滑点的限价单
- [ ] 添加详细的日志记录
- [ ] 编写对应的测试用例

### 日志最佳实践

```typescript
this.logger.debug('操作名称', {
  输入参数: xxx,
  处理结果: xxx,
})
```

### 测试最佳实践

- 为每个新功能编写单元测试
- 使用 Mock 隔离外部依赖
- 测试边界条件（最小值、最大值、0、负数等）
- 在测试网进行真实订单测试

---

## 总结

通过系统性地修复这些 bug 并添加验证机制，我们确保了：

1. ✅ **准确性**: 资产索引、价格、数量都使用正确的精度
2. ✅ **可靠性**: 订单验证防止无效订单
3. ✅ **可调试性**: 详细日志帮助快速定位问题
4. ✅ **可测试性**: 30个测试用例保证代码质量
5. ✅ **真实验证**: 在测试网成功下单并成交

所有修复都已集成到重构版本中，可以安全使用！
