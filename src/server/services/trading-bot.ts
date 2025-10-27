import { EventEmitter } from 'events'
import { v4 as uuidv4 } from 'uuid'
import { HttpTransport, ExchangeClient, InfoClient } from '@nktkas/hyperliquid'
import { HyperliquidUtils } from './hyperliquid-utils'

// Type definitions for our internal use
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

export interface OpenLongParams {
  symbol: string
  amountUsdt: number
  leverage?: number
  entryType: 'market' | 'limit'
  entryPrice?: number
  takeProfitPrice?: number
  stopLossPrice?: number
  expireAt?: string
  idempotencyKey: string
}

export type OpenShortParams = OpenLongParams

export interface ClosePositionParams {
  strategyId: string
  closeType: 'market' | 'limit'
  closePrice?: number
  closeRatio?: number
  reason?: string
  idempotencyKey: string
}

export interface Strategy {
  id: string
  strategyCode: 'open_long' | 'open_short'
  symbol: string
  status: 'pending' | 'active' | 'closed' | 'failed'
  archiveReason?: 'take_profit' | 'stop_loss' | 'expired' | 'manual'
  amountUsdt: number
  leverage: number
  entryType: 'market' | 'limit'
  entryPrice?: number
  takeProfitPrice?: number
  stopLossPrice?: number
  expireAt?: Date
  quantity?: number
  avgEntryPrice?: number
  unrealizedPnl: number
  realizedPnl: number
  entryFee: number
  exitFee: number
  fundingFee: number
  idempotencyKey: string
  createdAt: Date
  updatedAt: Date
  closedAt?: Date
}

export interface Order {
  id: string
  strategyId: string
  hyperliquidOrderId?: string
  orderType: 'entry' | 'take_profit' | 'stop_loss' | 'close'
  side: 'buy' | 'sell'
  price: number
  quantity: number
  filledQuantity: number
  status: 'pending' | 'partial' | 'filled' | 'cancelled'
  createdAt: Date
  updatedAt: Date
}

export class TradingBot extends EventEmitter {
  private static instance: TradingBot
  private exchange: ExchangeClient
  private info: InfoClient
  private utils: HyperliquidUtils | null = null
  private strategies: Map<string, Strategy> = new Map()
  private orders: Map<string, Order[]> = new Map()
  private monitorInterval?: NodeJS.Timeout
  private walletAddress: string

  private constructor() {
    super()

    const privateKey = process.env.HYPERLIQUID_PRIVATE_KEY || ''
    this.walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS || ''
    const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

    if (!privateKey) {
      console.error('HYPERLIQUID_PRIVATE_KEY is not set')
    }
    if (!this.walletAddress) {
      console.error('HYPERLIQUID_WALLET_ADDRESS is not set')
    }

    try {
      const transport = new HttpTransport({
        isTestnet,
        // Disable keepalive to avoid Node.js fetch API compatibility issues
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

      // Initialize utils for number formatting
      this.utils = new HyperliquidUtils(this.info)

      console.log('Hyperliquid client initialized successfully', {
        isTestnet,
        walletAddress: this.walletAddress,
        hasInfo: !!this.info,
        hasInfoMeta: !!(this.info && typeof this.info.meta === 'function'),
        hasExchange: !!this.exchange,
        hasOrder: !!(this.exchange && typeof this.exchange.order === 'function'),
      })
    } catch (error) {
      console.error('Failed to initialize Hyperliquid client:', error)
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
      })
      // Initialize with dummy clients to prevent crashes
      this.exchange = {} as ExchangeClient
      this.info = {} as InfoClient
    }
  }

  static getInstance(): TradingBot {
    if (!TradingBot.instance) {
      TradingBot.instance = new TradingBot()
      TradingBot.instance.startMonitoring()
    }
    return TradingBot.instance
  }

  // ===== Helper Methods =====
  private ensureClientInitialized() {
    if (!this.info || typeof this.info.meta !== 'function') {
      console.error('Trading client check failed:', {
        hasInfo: !!this.info,
        hasInfoMeta: !!(this.info && typeof this.info.meta === 'function'),
        walletAddress: this.walletAddress,
        infoType: typeof this.info,
        infoKeys: this.info ? Object.keys(this.info) : [],
      })
      throw new Error(
        'Trading client not properly initialized. Please check your Hyperliquid configuration.'
      )
    }
    if (!this.exchange || typeof this.exchange.order !== 'function') {
      console.error('Exchange client check failed:', {
        hasExchange: !!this.exchange,
        hasExchangeOrder: !!(this.exchange && typeof this.exchange.order === 'function'),
        walletAddress: this.walletAddress,
        exchangeType: typeof this.exchange,
        exchangeKeys: this.exchange ? Object.keys(this.exchange) : [],
      })
      throw new Error(
        'Exchange client not properly initialized. Please check your Hyperliquid configuration.'
      )
    }
  }

  // ===== Tool 1: Open Long Position =====
  async openLong(params: OpenLongParams) {
    const existing = Array.from(this.strategies.values()).find(
      s => s.idempotencyKey === params.idempotencyKey
    )
    if (existing) return this.toResponse(existing)

    const strategy: Strategy = {
      id: uuidv4(),
      strategyCode: 'open_long',
      symbol: params.symbol,
      status: 'pending',
      amountUsdt: params.amountUsdt,
      leverage: params.leverage || 1,
      entryType: params.entryType,
      entryPrice: params.entryPrice,
      takeProfitPrice: params.takeProfitPrice,
      stopLossPrice: params.stopLossPrice,
      expireAt: params.expireAt ? new Date(params.expireAt) : undefined,
      unrealizedPnl: 0,
      realizedPnl: 0,
      entryFee: 0,
      exitFee: 0,
      fundingFee: 0,
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    this.strategies.set(strategy.id, strategy)
    this.orders.set(strategy.id, [])

    try {
      await this.executeOpenLong(strategy.id)
    } catch (err) {
      console.error(`Strategy ${strategy.id} failed:`, err)
      strategy.status = 'failed'
      throw err
    }

    return this.toResponse(strategy)
  }

  // ===== Tool 2: Open Short Position =====
  async openShort(params: OpenShortParams) {
    const existing = Array.from(this.strategies.values()).find(
      s => s.idempotencyKey === params.idempotencyKey
    )
    if (existing) return this.toResponse(existing)

    const strategy: Strategy = {
      id: uuidv4(),
      strategyCode: 'open_short',
      symbol: params.symbol,
      status: 'pending',
      amountUsdt: params.amountUsdt,
      leverage: params.leverage || 1,
      entryType: params.entryType,
      entryPrice: params.entryPrice,
      takeProfitPrice: params.takeProfitPrice,
      stopLossPrice: params.stopLossPrice,
      expireAt: params.expireAt ? new Date(params.expireAt) : undefined,
      unrealizedPnl: 0,
      realizedPnl: 0,
      entryFee: 0,
      exitFee: 0,
      fundingFee: 0,
      idempotencyKey: params.idempotencyKey,
      createdAt: new Date(),
      updatedAt: new Date(),
    }

    this.strategies.set(strategy.id, strategy)
    this.orders.set(strategy.id, [])

    try {
      await this.executeOpenShort(strategy.id)
    } catch (err) {
      console.error(`Strategy ${strategy.id} failed:`, err)
      strategy.status = 'failed'
      throw err
    }

    return this.toResponse(strategy)
  }

  // ===== Tool 3: Close Position =====
  async closePosition(params: ClosePositionParams) {
    const strategy = this.strategies.get(params.strategyId)
    if (!strategy) throw new Error('Strategy not found')
    if (strategy.status === 'closed') {
      return {
        strategyId: params.strategyId,
        status: 'closed',
        message: 'Already closed',
      }
    }

    // Cancel take-profit and stop-loss orders
    const orders = this.orders.get(params.strategyId) || []
    for (const order of orders) {
      if (
        (order.orderType === 'take_profit' || order.orderType === 'stop_loss') &&
        order.hyperliquidOrderId
      ) {
        try {
          await this.exchange.cancel({
            cancels: [
              {
                a: this.getAssetIndex(strategy.symbol),
                o: parseInt(order.hyperliquidOrderId),
              },
            ],
          })
        } catch (err) {
          console.error('Cancel order failed:', err)
        }
      }
    }

    if (!strategy.quantity) throw new Error('No position to close')

    const closeQty = strategy.quantity * (params.closeRatio || 1.0)

    // Get current price for market close
    let closePrice = params.closePrice || 0
    if (params.closeType === 'market') {
      const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
      const assetInfo = meta.universe.find(u => u.name === strategy.symbol)
      if (assetInfo) {
        const midsRecord = mids as Record<string, string>
        const currentPrice = parseFloat(midsRecord[assetInfo.name] || '0')
        // Use slippage for market close
        closePrice =
          strategy.strategyCode === 'open_long' ? currentPrice * 0.99 : currentPrice * 1.01
      }
    }

    // Market close
    const result = await this.exchange.order({
      orders: [
        {
          a: this.getAssetIndex(strategy.symbol),
          b: strategy.strategyCode === 'open_short',
          p: closePrice,
          s: closeQty,
          r: true,
          t: {
            limit: { tif: params.closeType === 'market' ? 'Ioc' : 'Gtc' },
          },
        },
      ],
      grouping: 'na',
    })

    // Extract order ID from response
    const orderStatus = result.response?.data?.statuses?.[0]
    const closeOrderId = orderStatus
      ? 'resting' in orderStatus
        ? orderStatus.resting.oid.toString()
        : 'filled' in orderStatus
          ? orderStatus.filled.oid.toString()
          : undefined
      : undefined

    const closeOrder: Order = {
      id: uuidv4(),
      strategyId: params.strategyId,
      hyperliquidOrderId: closeOrderId,
      orderType: 'close',
      side: strategy.strategyCode === 'open_long' ? 'sell' : 'buy',
      price: params.closePrice || 0,
      quantity: closeQty,
      filledQuantity: closeQty,
      status: 'filled',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    orders.push(closeOrder)

    strategy.status = 'closed'
    strategy.archiveReason =
      (params.reason as 'take_profit' | 'stop_loss' | 'expired' | 'manual') || 'manual'
    strategy.closedAt = new Date()
    strategy.updatedAt = new Date()

    this.emit('strategy:closed', {
      strategyId: strategy.id,
      reason: params.reason,
    })

    return {
      strategyId: strategy.id,
      status: 'closed',
      message: 'Position closed',
    }
  }

  // ===== Query Methods =====
  getStrategy(strategyId: string) {
    const strategy = this.strategies.get(strategyId)
    if (!strategy) throw new Error('Strategy not found')
    return {
      ...strategy,
      orders: this.orders.get(strategyId) || [],
    }
  }

  listStrategies(filters?: { status?: string; symbol?: string }) {
    let list = Array.from(this.strategies.values())
    if (filters?.status) {
      list = list.filter(s => s.status === filters.status)
    }
    if (filters?.symbol) {
      list = list.filter(s => s.symbol === filters.symbol)
    }
    return list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }

  // ===== Market Data Query =====
  async getMarketData(symbol?: string): Promise<MarketData | MarketData[]> {
    try {
      // Check if info client is properly initialized
      this.ensureClientInitialized()

      // Get all mids (mark prices) and meta information
      const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])

      if (symbol) {
        // Try to find the asset by exact match or fuzzy match
        let assetInfo = meta.universe.find(asset => asset.name === symbol)

        // If not found, try without suffix (e.g., BTC-USDC -> BTC)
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

        // Access price using the asset name as key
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

      // Return all symbols if no specific symbol is requested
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

  // ===== Real Position Query from Hyperliquid =====
  async getRealPositions() {
    try {
      // Check if info client is properly initialized
      this.ensureClientInitialized()

      // Query actual positions from Hyperliquid
      const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })

      // Filter out positions with zero size
      const activePositions = clearinghouse.assetPositions
        .filter(p => parseFloat(p.position.szi) !== 0)
        .map(p => ({
          symbol: p.position.coin,
          size: parseFloat(p.position.szi),
          side: parseFloat(p.position.szi) > 0 ? ('long' as const) : ('short' as const),
          entryPrice: parseFloat(p.position.entryPx),
          leverage: typeof p.position.leverage.value === 'number'
            ? p.position.leverage.value
            : parseFloat(String(p.position.leverage.value)),
          unrealizedPnl: parseFloat(p.position.unrealizedPnl),
          marginUsed: parseFloat(p.position.marginUsed),
          liquidationPrice: p.position.liquidationPx ? parseFloat(p.position.liquidationPx) : null,
        }))

      return {
        positions: activePositions,
        totalPositions: activePositions.length,
        totalUnrealizedPnl: activePositions.reduce((sum, p) => sum + p.unrealizedPnl, 0),
        totalMarginUsed: activePositions.reduce((sum, p) => sum + p.marginUsed, 0),
      }
    } catch (error) {
      console.error('Get real positions error:', error)
      throw new Error(
        `Failed to fetch real positions: ${error instanceof Error ? error.message : 'Unknown error'}`
      )
    }
  }

  // ===== Private Methods: Execute Open Long =====
  private async executeOpenLong(strategyId: string) {
    const strategy = this.strategies.get(strategyId)!

    // Ensure client is initialized
    this.ensureClientInitialized()

    if (!this.utils) {
      throw new Error('Utils not initialized')
    }

    // Get current price
    const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
    const assetInfo = meta.universe.find(u => u.name === strategy.symbol)
    if (!assetInfo) throw new Error('Symbol not found')
    const assetIndex = meta.universe.indexOf(assetInfo)
    const midsRecord = mids as Record<string, string>
    const currentPrice = parseFloat(midsRecord[assetInfo.name] || '0')

    // Set leverage first (Hyperliquid requires setting leverage before placing orders)
    if (strategy.leverage && strategy.leverage !== 1) {
      console.log(`Setting leverage to ${strategy.leverage}x for ${strategy.symbol}`)
      await this.exchange.updateLeverage({
        asset: assetIndex,
        isCross: true,
        leverage: strategy.leverage,
      })
    }

    // Calculate quantity based on margin (not notional value)
    // In Hyperliquid, the quantity is calculated as: margin / price
    // The leverage is applied by the exchange itself
    const rawQuantity = strategy.amountUsdt / currentPrice
    const quantity = await this.utils.formatQuantity(strategy.symbol, rawQuantity)

    // For market orders, use current price with slippage
    const rawOrderPrice = strategy.entryType === 'limit' ? strategy.entryPrice! : currentPrice * 1.01
    const orderPrice = await this.utils.formatPrice(strategy.symbol, rawOrderPrice)

    // Validate order
    const validation = await this.utils.validateOrder({
      symbol: strategy.symbol,
      price: orderPrice,
      quantity,
    })
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid order parameters')
    }

    // Place entry order
    const orderResult = await this.exchange.order({
      orders: [
        {
          a: assetIndex,
          b: true,
          p: orderPrice,
          s: quantity,
          r: false,
          t: {
            limit: { tif: strategy.entryType === 'limit' ? 'Gtc' : 'Ioc' },
          },
        },
      ],
      grouping: 'na',
    })

    const orderStatus = orderResult.response?.data?.statuses?.[0]

    // Check if order failed immediately
    if (!orderStatus || ('error' in orderStatus)) {
      const errorMsg = orderStatus && 'error' in orderStatus
        ? (orderStatus as any).error
        : 'No order status returned'
      strategy.status = 'failed'
      throw new Error(`Order failed: ${typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg)}`)
    }

    const orderId = orderStatus
      ? 'resting' in orderStatus
        ? orderStatus.resting.oid.toString()
        : 'filled' in orderStatus
          ? orderStatus.filled.oid.toString()
          : undefined
      : undefined

    // Record entry order
    const entryOrder: Order = {
      id: uuidv4(),
      strategyId,
      hyperliquidOrderId: orderId,
      orderType: 'entry',
      side: 'buy',
      price: strategy.entryPrice || currentPrice,
      quantity,
      filledQuantity: 0,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    this.orders.get(strategyId)!.push(entryOrder)

    // Wait for fill
    await new Promise(resolve => setTimeout(resolve, 2000))

    const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })
    const pos = clearinghouse.assetPositions.find(p => p.position.coin === strategy.symbol)

    if (!pos) {
      strategy.status = 'failed'
      throw new Error(`Position not found after order execution. Order may have failed or not filled.`)
    }

    if (pos) {
      strategy.quantity = Math.abs(parseFloat(pos.position.szi))
      strategy.avgEntryPrice = parseFloat(pos.position.entryPx)
      strategy.entryFee = strategy.quantity * strategy.avgEntryPrice * 0.0005
      strategy.status = 'active'
      entryOrder.status = 'filled'
      entryOrder.filledQuantity = strategy.quantity

      // Set take-profit
      if (strategy.takeProfitPrice) {
        const tpPrice = await this.utils.formatPrice(strategy.symbol, strategy.takeProfitPrice)
        const tpResult = await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: false,
              p: tpPrice,
              s: strategy.quantity,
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

        const tpStatus = tpResult.response?.data?.statuses?.[0]
        const tpOrderId = tpStatus
          ? 'resting' in tpStatus
            ? tpStatus.resting.oid.toString()
            : 'filled' in tpStatus
              ? tpStatus.filled.oid.toString()
              : undefined
          : undefined

        this.orders.get(strategyId)!.push({
          id: uuidv4(),
          strategyId,
          hyperliquidOrderId: tpOrderId,
          orderType: 'take_profit',
          side: 'sell',
          price: strategy.takeProfitPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }

      // Set stop-loss
      if (strategy.stopLossPrice) {
        const slPrice = await this.utils.formatPrice(strategy.symbol, strategy.stopLossPrice)
        const slResult = await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: false,
              p: slPrice,
              s: strategy.quantity,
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

        const slStatus = slResult.response?.data?.statuses?.[0]
        const slOrderId = slStatus
          ? 'resting' in slStatus
            ? slStatus.resting.oid.toString()
            : 'filled' in slStatus
              ? slStatus.filled.oid.toString()
              : undefined
          : undefined

        this.orders.get(strategyId)!.push({
          id: uuidv4(),
          strategyId,
          hyperliquidOrderId: slOrderId,
          orderType: 'stop_loss',
          side: 'sell',
          price: strategy.stopLossPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }
    }

    strategy.updatedAt = new Date()
    this.emit('strategy:updated', { strategyId })
  }

  // ===== Private Methods: Execute Open Short =====
  private async executeOpenShort(strategyId: string) {
    const strategy = this.strategies.get(strategyId)!

    // Ensure client is initialized
    this.ensureClientInitialized()

    if (!this.utils) {
      throw new Error('Utils not initialized')
    }

    const [mids, meta] = await Promise.all([this.info.allMids(), this.info.meta()])
    const assetInfo = meta.universe.find(u => u.name === strategy.symbol)
    if (!assetInfo) throw new Error('Symbol not found')
    const assetIndex = meta.universe.indexOf(assetInfo)
    const midsRecord = mids as Record<string, string>
    const currentPrice = parseFloat(midsRecord[assetInfo.name] || '0')

    // Set leverage first (Hyperliquid requires setting leverage before placing orders)
    if (strategy.leverage && strategy.leverage !== 1) {
      console.log(`Setting leverage to ${strategy.leverage}x for ${strategy.symbol}`)
      await this.exchange.updateLeverage({
        asset: assetIndex,
        isCross: true,
        leverage: strategy.leverage,
      })
    }

    // Calculate quantity based on margin (not notional value)
    // In Hyperliquid, the quantity is calculated as: margin / price
    // The leverage is applied by the exchange itself
    const rawQuantity = strategy.amountUsdt / currentPrice
    const quantity = await this.utils.formatQuantity(strategy.symbol, rawQuantity)

    // For market orders, use current price with slippage
    const rawOrderPrice = strategy.entryType === 'limit' ? strategy.entryPrice! : currentPrice * 0.99
    const orderPrice = await this.utils.formatPrice(strategy.symbol, rawOrderPrice)

    // Validate order
    const validation = await this.utils.validateOrder({
      symbol: strategy.symbol,
      price: orderPrice,
      quantity,
    })
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid order parameters')
    }

    const orderResult = await this.exchange.order({
      orders: [
        {
          a: assetIndex,
          b: false,
          p: orderPrice,
          s: quantity,
          r: false,
          t: {
            limit: { tif: strategy.entryType === 'limit' ? 'Gtc' : 'Ioc' },
          },
        },
      ],
      grouping: 'na',
    })

    const orderStatus = orderResult.response?.data?.statuses?.[0]

    // Check if order failed immediately
    if (!orderStatus || ('error' in orderStatus)) {
      const errorMsg = orderStatus && 'error' in orderStatus
        ? (orderStatus as any).error
        : 'No order status returned'
      strategy.status = 'failed'
      throw new Error(`Order failed: ${typeof errorMsg === 'string' ? errorMsg : JSON.stringify(errorMsg)}`)
    }

    const orderId = orderStatus
      ? 'resting' in orderStatus
        ? orderStatus.resting.oid.toString()
        : 'filled' in orderStatus
          ? orderStatus.filled.oid.toString()
          : undefined
      : undefined

    const entryOrder: Order = {
      id: uuidv4(),
      strategyId,
      hyperliquidOrderId: orderId,
      orderType: 'entry',
      side: 'sell',
      price: strategy.entryPrice || currentPrice,
      quantity,
      filledQuantity: 0,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
    }
    this.orders.get(strategyId)!.push(entryOrder)

    await new Promise(resolve => setTimeout(resolve, 2000))

    const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })
    const pos = clearinghouse.assetPositions.find(p => p.position.coin === strategy.symbol)

    if (!pos) {
      strategy.status = 'failed'
      throw new Error(`Position not found after order execution. Order may have failed or not filled.`)
    }

    if (pos) {
      strategy.quantity = Math.abs(parseFloat(pos.position.szi))
      strategy.avgEntryPrice = parseFloat(pos.position.entryPx)
      strategy.entryFee = strategy.quantity * strategy.avgEntryPrice * 0.0005
      strategy.status = 'active'
      entryOrder.status = 'filled'
      entryOrder.filledQuantity = strategy.quantity

      if (strategy.takeProfitPrice) {
        const tpPrice = await this.utils.formatPrice(strategy.symbol, strategy.takeProfitPrice)
        const tpResult = await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: true,
              p: tpPrice,
              s: strategy.quantity,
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

        const tpStatus = tpResult.response?.data?.statuses?.[0]
        const tpOrderId = tpStatus
          ? 'resting' in tpStatus
            ? tpStatus.resting.oid.toString()
            : 'filled' in tpStatus
              ? tpStatus.filled.oid.toString()
              : undefined
          : undefined

        this.orders.get(strategyId)!.push({
          id: uuidv4(),
          strategyId,
          hyperliquidOrderId: tpOrderId,
          orderType: 'take_profit',
          side: 'buy',
          price: strategy.takeProfitPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }

      if (strategy.stopLossPrice) {
        const slPrice = await this.utils.formatPrice(strategy.symbol, strategy.stopLossPrice)
        const slResult = await this.exchange.order({
          orders: [
            {
              a: assetIndex,
              b: true,
              p: slPrice,
              s: strategy.quantity,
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

        const slStatus = slResult.response?.data?.statuses?.[0]
        const slOrderId = slStatus
          ? 'resting' in slStatus
            ? slStatus.resting.oid.toString()
            : 'filled' in slStatus
              ? slStatus.filled.oid.toString()
              : undefined
          : undefined

        this.orders.get(strategyId)!.push({
          id: uuidv4(),
          strategyId,
          hyperliquidOrderId: slOrderId,
          orderType: 'stop_loss',
          side: 'buy',
          price: strategy.stopLossPrice,
          quantity: strategy.quantity,
          filledQuantity: 0,
          status: 'pending',
          createdAt: new Date(),
          updatedAt: new Date(),
        })
      }
    }

    strategy.updatedAt = new Date()
    this.emit('strategy:updated', { strategyId })
  }

  // ===== Helper Methods =====
  private getAssetIndex(symbol: string): number {
    // Simplified version: hardcoded common coins
    const mapping: Record<string, number> = {
      BTC: 0,
      ETH: 1,
      SOL: 2,
      ARB: 3,
    }
    return mapping[symbol] ?? 0
  }

  // ===== Background Monitoring =====
  private startMonitoring() {
    this.monitorInterval = setInterval(() => {
      this.checkExpiredStrategies()
      this.updatePnl()
    }, 30000)
  }

  private checkExpiredStrategies() {
    const now = new Date()
    for (const strategy of this.strategies.values()) {
      if (strategy.status === 'active' && strategy.expireAt && strategy.expireAt <= now) {
        this.closePosition({
          strategyId: strategy.id,
          closeType: 'market',
          reason: 'expired',
          idempotencyKey: uuidv4(),
        }).catch(err => console.error('Close expired strategy failed:', err))
      }
    }
  }

  private async updatePnl() {
    for (const strategy of this.strategies.values()) {
      if (strategy.status === 'active') {
        try {
          // Skip if client not initialized
          if (!this.info || typeof this.info.meta !== 'function') {
            continue
          }

          const clearinghouse = await this.info.clearinghouseState({ user: this.walletAddress })
          const pos = clearinghouse.assetPositions.find(p => p.position.coin === strategy.symbol)
          if (pos) {
            strategy.unrealizedPnl = parseFloat(pos.position.unrealizedPnl)
            strategy.updatedAt = new Date()
          }
        } catch (err) {
          console.error('Update PnL failed:', err)
        }
      }
    }
  }

  private toResponse(strategy: Strategy) {
    return {
      strategyId: strategy.id,
      status: strategy.status,
      estimatedEntryPrice: strategy.avgEntryPrice,
      estimatedQuantity: strategy.quantity,
      message:
        strategy.status === 'pending' ? 'Strategy created, executing entry...' : 'Entry executed',
      createdAt: strategy.createdAt,
    }
  }

  destroy() {
    if (this.monitorInterval) {
      clearInterval(this.monitorInterval)
    }
  }
}

export default TradingBot
