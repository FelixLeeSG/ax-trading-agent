#!/usr/bin/env tsx
import { Wallet } from "ethers";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

console.log("🔐 生成新的 Hyperliquid 钱包...\n");

// 生成钱包
const wallet = Wallet.createRandom();

console.log("✅ 钱包生成成功！");
console.log("   地址:", wallet.address);
console.log("   私钥:", wallet.privateKey);
console.log("");

// 读取 .env 文件
const envPath = join(process.cwd(), ".env");
let envContent = readFileSync(envPath, "utf-8");

// 替换或添加配置
envContent = envContent.replace(
  /HYPERLIQUID_PRIVATE_KEY=.*/,
  `HYPERLIQUID_PRIVATE_KEY=${wallet.privateKey}`
);
envContent = envContent.replace(
  /HYPERLIQUID_WALLET_ADDRESS=.*/,
  `HYPERLIQUID_WALLET_ADDRESS=${wallet.address}`
);

// 写回文件
writeFileSync(envPath, envContent, "utf-8");

console.log("✅ 已更新 .env 文件");
console.log("");
console.log("⚠️  重要提醒：");
console.log("   - 这是新生成的钱包，里面没有资金");
console.log("   - 当前配置为测试网模式 (HYPERLIQUID_TESTNET=true)");
console.log("   - 请妥善保管私钥，不要分享给任何人");
console.log("   - 建议备份助记词:", wallet.mnemonic?.phrase);
console.log("");
