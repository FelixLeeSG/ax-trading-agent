import { HttpTransport, ExchangeClient, InfoClient } from '@nktkas/hyperliquid'
import { HyperliquidUtils } from './hyperliquid-utils'

// Type definitions
interface MarketData {
  symbol: string
  markPrice: number
  indexPrice: number | null
  funding: number | null
  fundingRate: number | null
  openInterest: number | null
  volume24h: number | null
  dayChange: number | null
  maxChangePercent: number | null
}

export interface OpenPositionParams {
  symbol: string
  side: 'long' | 'short'
  amountUsdt: number
  leverage?: number
  entryType?: 'market' | 'limit'
  entryPrice?: number
  takeProfitPrice?: number
  stopLossPrice?: number
}

export interface ClosePositionParams {
  symbol: string
  closeType?: 'market' | 'limit'
  closePrice?: number
  closeRatio?: number
}

export interface PositionResult {
  symbol: string
  side: 'long' | 'short'
  size: number
  entryPrice: number
  leverage: number
  unrealizedPnl: number
  marginUsed: number
  liquidationPrice: number | null
}

export class TradingBot {
  private static instance: TradingBot
  private exchange: ExchangeClient
  private info: InfoClient
  private utils: HyperliquidUtils | null = null
  private walletAddress: string

  private constructor() {
    const privateKey = process.env.HYPERLIQUID_PRIVATE_KEY || ''
    this.walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS || ''
    const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

    if (!privateKey) {
      throw new Error('HYPERLIQUID_PRIVATE_KEY is not set')
    }
    if (!this.walletAddress) {
      throw new Error('HYPERLIQUID_WALLET_ADDRESS is not set')
    }

    try {
      const transport = new HttpTransport({
        isTestnet,
        fetchOptions: {
          keepalive: false,
        },
      })

      this.exchange = new ExchangeClient({
        wallet: privateKey,
        transport,
      })

      this.info = new InfoClient({
        transport,
      })

      this.utils = new HyperliquidUtils(this.info)

      console.log('✓ Hyperliquid client initialized', {
        isTestnet,
        walletAddress: this.walletAddress,
      })
    } catch (error) {
      console.error('Failed to initialize Hyperliquid client:', error)
      throw error
    }
  }

  static getInstance(): TradingBot {
    if (!TradingBot.instance) {
      TradingBot.instance = new TradingBot()
    }
    return TradingBot.instance
  }

  // ===== Helper Methods =====
  private ensureClientInitialized() {
    if (!this.info || typeof this.info.meta !== 'function') {
      throw new Error('Info client not properly initialized')
    }
    if (!this.exchange || typeof this.exchange.order !== 'function') {
      throw new Error('Exchange client not properly initialized')
    }
    if (!this.utils) {
      throw new Error('Utils not initialized')
    }
  }

  private async getAssetIndex(symbol: string): Promise<number> {
    const meta = await this.info.meta()
    const assetInfo = meta.universe.find(u => u.name === symbol)
    if (!assetInfo) {
      throw new Error(`Symbol ${symbol} not found`)
    }
    return meta.universe.indexOf(assetInfo)
  }

  // ===== Core Trading Methods =====

  /**
   * 开仓（做多或做空）
   */
  async openPosition(params: OpenPositionParams): Promise<PositionResult> {
    this.ensureClientInitialized()

    console.log(`📈 Opening ${params.side} position:`, {
      symbol: params.symbol,
      amountUsdt: params.amountUsdt,
      leverage: params.leverage || 1,
    })

    try {
      // 1. Get current price and asset info
      const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
      const assetInfo = meta.universe.find(u => u.name === params.symbol)
      if (!assetInfo) {
        throw new Error(`Symbol ${params.symbol} not found`)
      }
      const assetIndex = meta.universe.indexOf(assetInfo)
      const midsRecord = mids as Record<string, string>
      const currentPrice = parseFloat(midsRecord[assetInfo.name] || '0')

      if (!currentPrice) {
        throw new Error(`Unable to get current price for ${params.symbol}`)
      }

      console.log(`  Current price: $${currentPrice}`)

      // 2. Set leverage if specified
      const leverage = params.leverage || 1
      if (leverage !== 1) {
        console.log(`  Setting leverage to ${leverage}x`)
        await this.exchange.updateLeverage({
          asset: assetIndex,
          isCross: true,
          leverage,
        })
      }

      // 3. Calculate quantity (margin / price, exchange applies leverage)
      const rawQuantity = params.amountUsdt / currentPrice
      const quantity = await this.utils!.formatQuantity(params.symbol, rawQuantity)
      console.log(`  Quantity: ${quantity}`)

      // 4. Determine entry price
      const entryType = params.entryType || 'market'
      let orderPrice: number

      if (entryType === 'limit' && params.entryPrice) {
        orderPrice = await this.utils!.formatPrice(params.symbol, params.entryPrice)
      } else {
        // Market order: use current price with slippage
        const slippage = params.side === 'long' ? 1.01 : 0.99
        orderPrice = await this.utils!.formatPrice(params.symbol, currentPrice * slippage)
      }

      // 5. Validate order
      const validation = await this.utils!.validateOrder({
        symbol: params.symbol,
        price: orderPrice,
        quantity,
      })
      if (!validation.valid) {
        throw new Error(`Order validation failed: ${validation.error}`)
      }

      // 6. Place entry order
      const isBuy = params.side === 'long'
      console.log(`  Placing ${entryType} order at $${orderPrice}`)

      const orderResult = await this.exchange.order({
        orders: [
          {
            a: assetIndex,
            b: isBuy,
            p: orderPrice,
            s: quantity,
            r: false,
            t: {
              limit: { tif: entryType === 'limit' ? 'Gtc' : 'Ioc' },
            },
          },
        ],
        grouping: 'na',
      })

      // 7. Check order result
      const orderStatus = orderResult.response?.data?.statuses?.[0]
      if (!orderStatus || 'error' in orderStatus) {
        const errorMsg =
          orderStatus && 'error' in orderStatus ? (orderStatus as any).error : 'Order failed'
        throw new Error(
          `Order failed: ${typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg)}`
        )
      }

      console.log('  ✓ Entry order placed successfully')

      // 8. Wait for fill
      await new Promise(resolve => setTimeout(resolve, 2000))

      // 9. Verify position was created
      const position = await this.getPosition(params.symbol)
      if (!position) {
        throw new Error('Position not found after order execution')
      }

      console.log(`  ✓ Position opened: ${position.size} @ $${position.entryPrice}`)

      // 10. Set take-profit and stop-loss if provided
      if (params.takeProfitPrice || params.stopLossPrice) {
        await this.setStopOrders(
          params.symbol,
          position.size,
          params.takeProfitPrice,
          params.stopLossPrice
        )
      }

      return position
    } catch (error) {
      console.error(`❌ Failed to open ${params.side} position:`, error)
      throw error
    }
  }

  /**
   * 平仓
   */
  async closePosition(params: ClosePositionParams): Promise<{ success: boolean; message: string }> {
    this.ensureClientInitialized()

    console.log(`📉 Closing position for ${params.symbol}`)

    try {
      // 1. Get current position
      const position = await this.getPosition(params.symbol)
      if (!position) {
        return {
          success: false,
          message: `No position found for ${params.symbol}`,
        }
      }

      console.log(`  Current position: ${position.side} ${position.size} @ $${position.entryPrice}`)

      // 2. Cancel any existing TP/SL orders
      await this.cancelAllOrders(params.symbol)

      // 3. Calculate close quantity
      const closeRatio = params.closeRatio || 1.0
      const closeQty = position.size * closeRatio

      // 4. Determine close price
      const closeType = params.closeType || 'market'
      let closePrice: number

      if (closeType === 'limit' && params.closePrice) {
        closePrice = await this.utils!.formatPrice(params.symbol, params.closePrice)
      } else {
        // Market close: get current price with slippage
        const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
        const assetInfo = meta.universe.find(u => u.name === params.symbol)
        if (!assetInfo) {
          throw new Error(`Symbol ${params.symbol} not found`)
        }
        const midsRecord = mids as Record<string, string>
        const currentPrice = parseFloat(midsRecord[assetInfo.name] || '0')
        // Use slippage opposite to entry side
        closePrice =
          position.side === 'long'
            ? await this.utils!.formatPrice(params.symbol, currentPrice * 0.99)
            : await this.utils!.formatPrice(params.symbol, currentPrice * 1.01)
      }

      console.log(`  Placing ${closeType} close order at $${closePrice}`)

      // 5. Place close order
      const assetIndex = await this.getAssetIndex(params.symbol)
      const isBuy = position.side === 'short' // Close long = sell, close short = buy

      const result = await this.exchange.order({
        orders: [
          {
            a: assetIndex,
            b: isBuy,
            p: closePrice,
            s: closeQty,
            r: true, // reduce-only
            t: {
              limit: { tif: closeType === 'market' ? 'Ioc' : 'Gtc' },
            },
          },
        ],
        grouping: 'na',
      })

      // 6. Check result
      const orderStatus = result.response?.data?.statuses?.[0]
      if (!orderStatus || 'error' in orderStatus) {
        const errorMsg =
          orderStatus && 'error' in orderStatus ? (orderStatus as any).error : 'Close order failed'
        throw new Error(
          `Close order failed: ${typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg)}`
        )
      }

      console.log(`  ✓ Position closed successfully`)

      return {
        success: true,
        message: `Position closed for ${params.symbol}`,
      }
    } catch (error) {
      console.error(`❌ Failed to close position:`, error)
      throw error
    }
  }

  // ===== Query Methods =====

  /**
   * 获取指定币种的当前仓位
   */
  async getPosition(symbol: string): Promise<PositionResult | null> {
    try {
      this.ensureClientInitialized()

      const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })
      const pos = clearinghouse.assetPositions.find(p => p.position.coin === symbol)

      if (!pos || parseFloat(pos.position.szi) === 0) {
        return null
      }

      const size = parseFloat(pos.position.szi)
      return {
        symbol: pos.position.coin,
        side: size > 0 ? 'long' : 'short',
        size: Math.abs(size),
        entryPrice: parseFloat(pos.position.entryPx),
        leverage:
          typeof pos.position.leverage.value === 'number'
            ? pos.position.leverage.value
            : parseFloat(String(pos.position.leverage.value)),
        unrealizedPnl: parseFloat(pos.position.unrealizedPnl),
        marginUsed: parseFloat(pos.position.marginUsed),
        liquidationPrice: pos.position.liquidationPx
          ? parseFloat(pos.position.liquidationPx)
          : null,
      }
    } catch (error) {
      console.error('Failed to get position:', error)
      return null
    }
  }

  /**
   * 获取所有真实仓位
   */
  async getRealPositions() {
    try {
      this.ensureClientInitialized()

      const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })

      const activePositions = clearinghouse.assetPositions
        .filter(p => parseFloat(p.position.szi) !== 0)
        .map(p => {
          const size = parseFloat(p.position.szi)
          return {
            symbol: p.position.coin,
            size: Math.abs(size),
            side: size > 0 ? ('long' as const) : ('short' as const),
            entryPrice: parseFloat(p.position.entryPx),
            leverage:
              typeof p.position.leverage.value === 'number'
                ? p.position.leverage.value
                : parseFloat(String(p.position.leverage.value)),
            unrealizedPnl: parseFloat(p.position.unrealizedPnl),
            marginUsed: parseFloat(p.position.marginUsed),
            liquidationPrice: p.position.liquidationPx
              ? parseFloat(p.position.liquidationPx)
              : null,
          }
        })

      return {
        positions: activePositions,
        totalPositions: activePositions.length,
        totalUnrealizedPnl: activePositions.reduce((sum, p) => sum + p.unrealizedPnl, 0),
        totalMarginUsed: activePositions.reduce((sum, p) => sum + p.marginUsed, 0),
      }
    } catch (error) {
      console.error('Failed to get real positions:', error)
      throw new Error(
        `Failed to fetch real positions: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  /**
   * 获取市场数据
   */
  async getMarketData(symbol?: string): Promise<MarketData | MarketData[]> {
    try {
      this.ensureClientInitialized()

      const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])

      if (symbol) {
        let assetInfo = meta.universe.find(asset => asset.name === symbol)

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

        const midPrice = (mids as Record<string, string>)[assetInfo.name]

        return {
          symbol: assetInfo.name,
          markPrice: midPrice ? parseFloat(midPrice) : 0,
          indexPrice: null,
          funding: null,
          fundingRate: null,
          openInterest: null,
          volume24h: null,
          dayChange: null,
          maxChangePercent: null,
        }
      }

      // Return all symbols
      const midsRecord = mids as Record<string, string>
      return meta.universe.map(asset => ({
        symbol: asset.name,
        markPrice: midsRecord[asset.name] ? parseFloat(midsRecord[asset.name]) : 0,
        indexPrice: null,
        funding: null,
        fundingRate: null,
        openInterest: null,
        volume24h: null,
        dayChange: null,
        maxChangePercent: null,
      }))
    } catch (error) {
      console.error('Market data error:', error)
      throw new Error(
        `Failed to fetch market data: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  // ===== Private Helper Methods =====

  /**
   * 设置止盈止损单
   */
  private async setStopOrders(
    symbol: string,
    quantity: number,
    takeProfitPrice?: number,
    stopLossPrice?: number
  ) {
    const assetIndex = await this.getAssetIndex(symbol)
    const position = await this.getPosition(symbol)
    if (!position) return

    const isBuy = position.side === 'short' // TP/SL for long = sell, for short = buy

    try {
      if (takeProfitPrice) {
        const tpPrice = await this.utils!.formatPrice(symbol, takeProfitPrice)
        console.log(`  Setting take-profit at $${tpPrice}`)

        await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: isBuy,
              p: tpPrice,
              s: quantity,
              r: true,
              t: {
                trigger: {
                  isMarket: true,
                  triggerPx: tpPrice,
                  tpsl: 'tp',
                },
              },
            },
          ],
          grouping: 'na',
        })
        console.log('  ✓ Take-profit order set')
      }

      if (stopLossPrice) {
        const slPrice = await this.utils!.formatPrice(symbol, stopLossPrice)
        console.log(`  Setting stop-loss at $${slPrice}`)

        await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: isBuy,
              p: slPrice,
              s: quantity,
              r: true,
              t: {
                trigger: {
                  isMarket: true,
                  triggerPx: slPrice,
                  tpsl: 'sl',
                },
              },
            },
          ],
          grouping: 'na',
        })
        console.log('  ✓ Stop-loss order set')
      }
    } catch (error) {
      console.error('Failed to set stop orders:', error)
      // Don't throw - position is already opened
    }
  }

  /**
   * 取消币种的所有挂单
   */
  private async cancelAllOrders(symbol: string) {
    try {
      const assetIndex = await this.getAssetIndex(symbol)
      const openOrders = await this.info.openOrders({ user: this.walletAddress })

      const ordersToCancel = openOrders
        .filter(order => order.coin === symbol)
        .map(order => ({
          a: assetIndex,
          o: order.oid,
        }))

      if (ordersToCancel.length > 0) {
        console.log(`  Cancelling ${ordersToCancel.length} existing orders`)
        await this.exchange.cancel({
          cancels: ordersToCancel,
        })
      }
    } catch (error) {
      console.error('Failed to cancel orders:', error)
      // Don't throw - not critical
    }
  }
}

export default TradingBot
