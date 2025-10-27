/**
 * 测试下单脚本
 * 在 Hyperliquid 测试网下一个小额订单
 */

import { HttpTransport, ExchangeClient, InfoClient } from '@nktkas/hyperliquid'
import { OrderExecutionService } from './src/server/services/order-execution.service'
import { MarketDataService } from './src/server/services/market-data.service'
import { HyperliquidUtils } from './src/server/services/hyperliquid-utils'
import { config } from 'dotenv'

// 加载环境变量
config({ path: '.env' })

async function main() {
  console.log('='.repeat(80))
  console.log('📝 Hyperliquid 测试网下单测试')
  console.log('='.repeat(80))

  const privateKey = process.env.HYPERLIQUID_PRIVATE_KEY || ''
  const walletAddress = process.env.HYPERLIQUID_WALLET_ADDRESS || ''
  const isTestnet = process.env.HYPERLIQUID_TESTNET === 'true'

  console.log('\n✅ 环境配置:')
  console.log(`   钱包地址: ${walletAddress}`)
  console.log(`   测试网: ${isTestnet ? '是 ✅' : '否 ❌'}`)

  if (!isTestnet) {
    console.error('\n❌ 错误: 必须在测试网环境下运行此脚本！')
    process.exit(1)
  }

  if (!privateKey || !walletAddress) {
    console.error('\n❌ 错误: 缺少私钥或钱包地址配置')
    process.exit(1)
  }

  try {
    // 初始化客户端
    console.log('\n🔧 初始化 Hyperliquid 客户端...')
    const transport = new HttpTransport({
      isTestnet: true,
      fetchOptions: {
        keepalive: false,
      },
    })

    const exchange = new ExchangeClient({
      wallet: privateKey,
      transport,
    })

    const info = new InfoClient({
      transport,
    })

    // 初始化服务
    const utils = new HyperliquidUtils(info)
    const marketDataService = new MarketDataService(info)
    const orderExecutionService = new OrderExecutionService(exchange, info)

    console.log('✅ 客户端初始化成功\n')

    // 1. 查询账户余额
    console.log('💰 查询账户状态...')
    const clearinghouse = await info.clearinghouseState({ user: walletAddress })
    const withdrawable = clearinghouse.withdrawable
    console.log(`   可用余额: ${parseFloat(withdrawable).toFixed(2)} USDC`)

    if (parseFloat(withdrawable) < 1) {
      console.error('\n❌ 余额不足，请先充值测试网 USDC')
      console.log('   测试网充值地址: https://testnet.hyperliquid.xyz/faucet')
      process.exit(1)
    }

    // 2. 选择交易对和查询价格
    const symbol = 'BTC'
    console.log(`\n📊 查询 ${symbol} 市场数据...`)
    const assetInfo = await utils.getAssetInfo(symbol)
    const currentPrice = await marketDataService.getCurrentPrice(symbol)

    console.log(`   交易对: ${assetInfo.name}`)
    console.log(`   当前价格: $${currentPrice.toFixed(2)}`)
    console.log(`   精度: ${assetInfo.szDecimals} 位小数`)
    console.log(`   最大杠杆: ${assetInfo.maxLeverage}x`)

    // 3. 计算订单参数
    const orderAmount = 11.0 // 2 USDC（测试用，确保满足最小订单量）
    const quantity = orderAmount / currentPrice
    const formattedQty = await utils.formatQuantity(symbol, quantity)

    console.log(`\n📝 订单参数:`)
    console.log(`   订单金额: ${orderAmount} USDC`)
    console.log(`   计算数量: ${quantity}`)
    console.log(`   格式化数量: ${formattedQty}`)

    // 检查最小订单量
    if (formattedQty === 0) {
      console.error('\n❌ 错误: 订单数量太小（格式化后为 0）')
      console.log(`   提示: 增加订单金额或选择价格更低的资产`)
      console.log(`   最小数量: ${Math.pow(10, -assetInfo.szDecimals)}`)
      console.log(`   建议金额: ${(Math.pow(10, -assetInfo.szDecimals) * currentPrice * 2).toFixed(2)} USDC`)
      process.exit(1)
    }

    // 4. 询问用户确认
    console.log('\n⚠️  即将下单:')
    console.log(`   交易对: ${symbol}`)
    console.log(`   方向: 市价买入`)
    console.log(`   数量: ${formattedQty}`)
    console.log(`   预计成本: ~${orderAmount} USDC`)

    // 等待 3 秒让用户可以看到信息
    console.log('\n倒计时 3 秒后下单...')
    for (let i = 3; i > 0; i--) {
      console.log(`   ${i}...`)
      await new Promise(resolve => setTimeout(resolve, 1000))
    }

    // 5. 下单（使用宽松限价单模拟市价单）
    console.log('\n🚀 开始下单...\n')
    console.log('   提示: 使用限价单（当前价 +2%）模拟市价买入')
    console.log('-'.repeat(80))

    const slippagePrice = currentPrice * 1.02 // 买入时使用高于市价 2% 的价格
    const result = await orderExecutionService.placeOrder({
      symbol,
      side: 'buy',
      quantity: formattedQty,
      price: slippagePrice,
      orderType: 'limit',
    })

    console.log('-'.repeat(80))
    console.log('\n📈 订单结果:')
    console.log(`   订单 ID: ${result.orderId || '无'}`)
    console.log(`   状态: ${result.status}`)
    console.log(`   成交数量: ${result.filledQuantity || '待确认'}`)

    if (result.status === 'error') {
      console.error(`   ❌ 错误: ${result.error}`)
    } else if (result.status === 'filled') {
      console.log('   ✅ 订单已成交！')

      // 等待 2 秒后查询仓位
      console.log('\n⏳ 等待 2 秒后查询仓位...')
      await new Promise(resolve => setTimeout(resolve, 2000))

      const position = await orderExecutionService.getPosition(symbol, walletAddress)
      if (position) {
        console.log('\n📊 持仓信息:')
        console.log(`   持仓数量: ${position.size}`)
        console.log(`   入场价格: $${position.entryPrice.toFixed(2)}`)
        console.log(`   未实现盈亏: ${position.unrealizedPnl.toFixed(4)} USDC`)
      }
    } else if (result.status === 'resting') {
      console.log('   ⏳ 订单已挂单')
    }

    console.log('\n✅ 测试完成！')
  } catch (error) {
    console.error('\n❌ 测试失败:')
    console.error(error)
    process.exit(1)
  }
}

// 运行测试
main().catch(console.error)
