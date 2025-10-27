import { InfoClient } from '@nktkas/hyperliquid'

/**
 * Hyperliquid 工具类
 * 提供资产索引查询、精度处理等通用功能
 */
export class HyperliquidUtils {
  private info: InfoClient
  private metaCache: {
    data: Awaited<ReturnType<InfoClient['meta']>> | null
    timestamp: number
  } = {
    data: null,
    timestamp: 0,
  }
  private readonly CACHE_TTL = 60000 // 1分钟缓存

  // Hyperliquid 常量
  public static readonly MIN_ORDER_VALUE_USD = 10 // 最小订单金额 $10
  public static readonly PRICE_SLIPPAGE_MARKET_ORDER = 0.05 // 市价单滑点 5%

  constructor(info: InfoClient) {
    this.info = info
  }

  /**
   * 获取 meta 信息（带缓存）
   */
  async getMeta() {
    const now = Date.now()
    if (this.metaCache.data && now - this.metaCache.timestamp < this.CACHE_TTL) {
      return this.metaCache.data
    }

    const meta = await this.info.meta()
    this.metaCache.data = meta
    this.metaCache.timestamp = now
    return meta
  }

  /**
   * 根据 symbol 获取资产信息
   * 支持模糊匹配（例如 BTC-USDC -> BTC）
   */
  async getAssetInfo(symbol: string) {
    const meta = await this.getMeta()

    // 精确匹配
    let assetInfo = meta.universe.find(asset => asset.name === symbol)

    // 如果找不到，尝试去掉后缀（例如 BTC-USDC -> BTC）
    if (!assetInfo && symbol.includes('-')) {
      const baseSymbol = symbol.split('-')[0]
      assetInfo = meta.universe.find(asset => asset.name === baseSymbol)
    }

    if (!assetInfo) {
      const availableSymbols = meta.universe
        .slice(0, 10)
        .map(a => a.name)
        .join(', ')
      throw new Error(
        `Symbol ${symbol} not found. Available symbols (first 10): ${availableSymbols}...`
      )
    }

    return assetInfo
  }

  /**
   * 获取资产索引
   */
  async getAssetIndex(symbol: string): Promise<number> {
    const meta = await this.getMeta()
    const assetInfo = await this.getAssetInfo(symbol)
    return meta.universe.indexOf(assetInfo)
  }

  /**
   * 格式化价格精度
   * 根据资产配置返回正确精度的价格
   * 注意：价格精度和数量精度不同！
   */
  async formatPrice(symbol: string, price: number): Promise<number> {
    // 价格精度推断规则（基于观察）
    // BTC, ETH 等大币种通常价格精度为整数或1位小数
    // 小币种可能有更多小数位

    // 简化版本：根据价格大小决定精度
    if (price >= 1000) {
      // 高价币种（如 BTC, ETH）：取整到整数
      return Math.round(price)
    } else if (price >= 10) {
      // 中等价格：保留1位小数
      return parseFloat(price.toFixed(1))
    } else if (price >= 0.1) {
      // 低价格：保留2位小数
      return parseFloat(price.toFixed(2))
    } else {
      // 极低价格：保留4位小数
      return parseFloat(price.toFixed(4))
    }
  }

  /**
   * 格式化数量精度
   * 根据资产配置返回正确精度的数量
   */
  async formatQuantity(symbol: string, quantity: number): Promise<number> {
    const assetInfo = await this.getAssetInfo(symbol)
    const szDecimals = assetInfo.szDecimals

    // 使用资产的小数位数进行格式化
    return parseFloat(quantity.toFixed(szDecimals))
  }

  /**
   * 验证价格是否符合最小价格变动单位
   */
  async validatePrice(symbol: string, price: number): Promise<boolean> {
    try {
      const formattedPrice = await this.formatPrice(symbol, price)
      return Math.abs(formattedPrice - price) < 0.0000001
    } catch {
      return false
    }
  }

  /**
   * 验证数量是否符合最小数量单位
   */
  async validateQuantity(symbol: string, quantity: number): Promise<boolean> {
    try {
      const formattedQty = await this.formatQuantity(symbol, quantity)
      return Math.abs(formattedQty - quantity) < 0.0000001
    } catch {
      return false
    }
  }

  /**
   * 获取资产的详细配置
   */
  async getAssetConfig(symbol: string) {
    const assetInfo = await this.getAssetInfo(symbol)
    return {
      name: assetInfo.name,
      szDecimals: assetInfo.szDecimals,
      maxLeverage: assetInfo.maxLeverage,
      onlyIsolated: assetInfo.onlyIsolated,
    }
  }

  /**
   * 获取最小订单数量
   * 基于资产精度计算
   */
  async getMinQuantity(symbol: string): Promise<number> {
    const assetInfo = await this.getAssetInfo(symbol)
    return Math.pow(10, -assetInfo.szDecimals)
  }

  /**
   * 计算订单价值（USDC）
   */
  calculateOrderValue(price: number, quantity: number): number {
    return price * quantity
  }

  /**
   * 验证订单参数
   * 返回验证结果和错误信息
   */
  async validateOrder(params: {
    symbol: string
    price: number
    quantity: number
  }): Promise<{ valid: boolean; error?: string }> {
    // 1. 检查数量是否大于0
    if (params.quantity <= 0) {
      return {
        valid: false,
        error: 'Order quantity must be greater than 0',
      }
    }

    // 2. 格式化后检查数量是否为0
    const formattedQty = await this.formatQuantity(params.symbol, params.quantity)
    if (formattedQty === 0) {
      const minQty = await this.getMinQuantity(params.symbol)
      return {
        valid: false,
        error: `Order quantity too small. Minimum quantity: ${minQty}`,
      }
    }

    // 3. 检查订单金额是否满足最小要求
    const orderValue = this.calculateOrderValue(params.price, formattedQty)
    if (orderValue < HyperliquidUtils.MIN_ORDER_VALUE_USD) {
      return {
        valid: false,
        error: `Order value $${orderValue.toFixed(2)} is below minimum $${HyperliquidUtils.MIN_ORDER_VALUE_USD}`,
      }
    }

    return { valid: true }
  }

  /**
   * 清除缓存（测试用）
   */
  clearCache() {
    this.metaCache.data = null
    this.metaCache.timestamp = 0
  }
}
