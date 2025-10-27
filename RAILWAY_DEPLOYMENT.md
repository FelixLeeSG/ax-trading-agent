# Railway 部署指南

本指南将帮助你将 AX Trading Agent 部署到 Railway。

## 前置条件

- GitHub 账号
- Railway 账号（访问 [railway.app](https://railway.app) 注册）
- 项目代码已推送到 GitHub

## 部署步骤

### 1. 创建 Railway 项目

1. 登录 [Railway](https://railway.app)
2. 点击 **New Project**
3. 选择 **Deploy from GitHub repo**
4. 选择你的 `ax-trading-agent` 仓库
5. Railway 会自动检测到这是一个 Next.js 项目并开始构建

### 2. 配置 Volume（SQLite 持久化存储）

Railway 会在服务重启时清除文件系统，因此需要使用 Volume 来持久化 SQLite 数据库。

1. 在项目页面，点击你的服务
2. 进入 **Variables** 标签
3. 添加以下变量：
   ```
   RAILWAY_VOLUME_MOUNT_PATH=/data
   ```
4. 进入 **Volumes** 标签
5. 点击 **New Volume**
6. 设置挂载路径为 `/data`
7. 点击 **Create**

### 3. 配置环境变量

在 **Variables** 标签中添加以下环境变量：

#### 必需的环境变量

```bash
# OpenRouter API
OPENROUTER_API_KEY=sk-or-v1-your-api-key-here
OPENROUTER_MODEL=openrouter/google/gemini-2.5-flash-lite

# Hyperliquid 配置
HYPERLIQUID_PRIVATE_KEY=your-private-key-here
HYPERLIQUID_WALLET_ADDRESS=your-wallet-address-here
HYPERLIQUID_TESTNET=false

# 数据库配置（使用 Volume 路径）
TURSO_CONNECTION_URL=file:/data/production.db

# Node 环境
NODE_ENV=production
```

#### 可选的环境变量

```bash
# Langfuse（可选）
LANGFUSE_SECRET_KEY=sk-lf-...
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_HOST=https://cloud.langfuse.com

# Mastra Cloud（可选）
MASTRA_CLOUD_ACCESS_TOKEN=your-cloud-access-token-here

# CoinGecko（可选）
COINGECKO_API_KEY=

# 市场信号配置（可选）
SIGNAL_SCAN_CRON=* * * * *
SIGNAL_MONITORED_SYMBOLS=bitcoin,ethereum,solana
SIGNAL_PUSH_ENABLED=true
SIGNAL_MIN_STRENGTH=high
SIGNAL_MIN_SCORE=60
SIGNAL_PUSH_COOLDOWN=60
SIGNAL_SUMMARY_ENABLED=true
SIGNAL_SUMMARY_INTERVAL=120
```

### 4. 触发部署

保存环境变量后：
1. Railway 会自动重新部署
2. 或者你可以在 **Deployments** 标签中手动触发部署

### 5. 获取访问 URL

部署成功后：
1. 进入 **Settings** 标签
2. 找到 **Domains** 部分
3. 点击 **Generate Domain** 生成一个公网访问地址
4. 格式为：`https://your-project-name.up.railway.app`

## 自动部署（CI/CD）

Railway 已经自动配置了 GitHub 集成：

- 每次 push 到 `main` 分支，Railway 会自动构建和部署
- 可以在 Railway 项目的 **Settings > Deploy Triggers** 中配置部署触发规则
- 可以设置只在特定分支、PR 或标签推送时触发部署

### 配置部署触发器

1. 进入项目的 **Settings** 标签
2. 找到 **Service Settings** 部分
3. 配置 **Root Directory**（默认 `/`）
4. 配置 **Watch Paths**（可选，限制只监听特定文件变化）
5. 配置 **PR Deploy**（可选，为每个 PR 创建预览环境）

## 数据库管理

### 连接到生产数据库

由于数据库存储在 Volume 中，你可以通过以下方式访问：

1. 使用 Railway CLI：
   ```bash
   # 安装 Railway CLI
   npm i -g @railway/cli

   # 登录
   railway login

   # 连接到项目
   railway link

   # 进入 shell
   railway shell

   # 访问数据库
   cd /data
   ls -la
   ```

2. 或者在 Railway Web Console 中：
   - 进入服务详情
   - 点击 **Shell** 标签
   - 执行命令查看数据库

### 备份数据库

建议定期备份生产数据库：

```bash
# 通过 Railway CLI
railway shell
cd /data
# 将 production.db 复制出来
```

## 监控和日志

### 查看日志

1. 进入项目页面
2. 点击服务
3. 查看 **Deployments** 标签中的实时日志
4. 或使用 Railway CLI：
   ```bash
   railway logs
   ```

### 配置健康检查

已在 `railway.toml` 中配置：
```toml
[deploy]
healthcheckPath = "/"
healthcheckTimeout = 100
```

Railway 会定期检查应用健康状态，如果失败会自动重启。

## 常见问题

### 1. 数据库文件不存在

确保 `TURSO_CONNECTION_URL` 设置为 `file:/data/production.db` 并且已配置 Volume。

### 2. 构建失败

检查：
- `nixpacks.toml` 配置是否正确
- Node 版本是否兼容（使用 Node 20）
- pnpm lockfile 是否存在

### 3. 应用启动失败

检查：
- 所有必需的环境变量是否已设置
- 端口配置（Railway 会自动设置 `PORT` 环境变量）
- 在日志中查看错误信息

### 4. Volume 数据丢失

Volume 数据是持久化的，但注意：
- 删除 Volume 会永久删除数据
- 如果服务删除但 Volume 未删除，数据仍然保留
- 建议定期备份重要数据

## 成本估算

Railway 定价：
- **免费计划**：$5 免费额度/月
- **Developer 计划**：$5/月 起步
- **Team 计划**：$20/月 起步

估算成本（小型项目）：
- 基础服务：~$5-10/月
- Volume 存储（1GB）：~$0.25/月
- 总计：~$5-10/月（在免费额度内）

## 下一步

1. 设置自定义域名（在 Settings > Domains）
2. 配置 PR 预览环境
3. 设置监控告警
4. 配置备份策略

## 相关链接

- [Railway 文档](https://docs.railway.app)
- [Railway CLI](https://docs.railway.app/develop/cli)
- [Nixpacks 文档](https://nixpacks.com)
- [Next.js 部署文档](https://nextjs.org/docs/deployment)
