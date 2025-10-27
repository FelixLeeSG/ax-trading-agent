# Railway 部署检查清单

使用此清单确保所有部署步骤都已完成。

## 部署前准备

- [ ] 代码已推送到 GitHub
- [ ] 所有测试通过（运行 `pnpm test:run`）
- [ ] 构建成功（运行 `pnpm build`）
- [ ] 环境变量已准备好（参考 `.env.production.example`）
- [ ] 已有 Railway 账号

## Railway 项目设置

- [ ] 在 Railway 创建新项目
- [ ] 连接到 GitHub 仓库
- [ ] 选择正确的分支（通常是 `main`）
- [ ] Railway 自动检测到 Next.js 项目

## Volume 配置（SQLite 持久化）

- [ ] 在 Railway 项目中添加 Volume
- [ ] 设置 Volume 挂载路径为 `/data`
- [ ] 确认 Volume 已创建并关联到服务

## 环境变量配置

### 必需变量

- [ ] `OPENROUTER_API_KEY` - OpenRouter API 密钥
- [ ] `OPENROUTER_MODEL` - 使用的 AI 模型
- [ ] `HYPERLIQUID_PRIVATE_KEY` - Hyperliquid 私钥
- [ ] `HYPERLIQUID_WALLET_ADDRESS` - 钱包地址
- [ ] `HYPERLIQUID_TESTNET` - 设置为 `false`（生产）
- [ ] `TURSO_CONNECTION_URL` - 设置为 `file:/data/production.db`
- [ ] `NODE_ENV` - 设置为 `production`

### 可选变量（根据需要）

- [ ] `LANGFUSE_SECRET_KEY` - Langfuse 追踪（如需）
- [ ] `LANGFUSE_PUBLIC_KEY` - Langfuse 追踪（如需）
- [ ] `LANGFUSE_HOST` - Langfuse 服务器地址
- [ ] `MASTRA_CLOUD_ACCESS_TOKEN` - Mastra Cloud（如需）
- [ ] `COINGECKO_API_KEY` - CoinGecko API（如需）
- [ ] 其他市场信号配置变量（见 `.env.production.example`）

## 部署配置

- [ ] 检查 `railway.toml` 配置
- [ ] 检查 `nixpacks.toml` 配置
- [ ] 确认构建命令正确
- [ ] 确认启动命令正确

## 域名和网络

- [ ] 在 Railway Settings > Domains 生成域名
- [ ] 测试生成的域名可访问
- [ ] （可选）配置自定义域名
- [ ] （可选）配置 HTTPS（Railway 自动提供）

## 部署验证

- [ ] 第一次部署成功
- [ ] 查看部署日志，无错误
- [ ] 访问应用 URL，页面正常加载
- [ ] 测试核心功能：
  - [ ] 持久化 Agent 页面可访问
  - [ ] 可以发送消息
  - [ ] AI 响应正常
  - [ ] 工具调用正常工作
  - [ ] 数据持久化（刷新页面后消息仍存在）

## 监控和维护

- [ ] 设置健康检查
- [ ] 定期查看日志
- [ ] 设置告警（可选）
- [ ] 制定数据备份计划
- [ ] 文档记录生产环境 URL

## GitHub Actions CI/CD

- [ ] GitHub Actions 工作流已配置
- [ ] CI 检查通过（lint、test、build）
- [ ] 自动部署工作流正常
- [ ] PR 预览环境配置（可选）

## 安全检查

- [ ] 所有敏感信息都在环境变量中
- [ ] 未在代码中硬编码密钥
- [ ] `.env` 文件已添加到 `.gitignore`
- [ ] API 密钥权限最小化
- [ ] 钱包地址安全（如果是主网）

## 成本优化

- [ ] 检查 Railway 使用量
- [ ] 确认在预算范围内
- [ ] （可选）设置使用量告警
- [ ] 定期检查账单

## 回滚计划

- [ ] 知道如何回滚到上一个部署
- [ ] 测试过回滚流程
- [ ] 有数据备份策略

## 文档

- [ ] 团队成员知道如何访问应用
- [ ] 记录了环境变量配置位置
- [ ] 记录了部署流程
- [ ] 更新了项目 README

---

## 部署后

部署成功后，记得：

1. 在团队中分享生产环境 URL
2. 更新项目文档中的链接
3. 设置监控和告警
4. 定期备份数据库
5. 定期检查应用健康状态

## 遇到问题？

查看：

- [RAILWAY_DEPLOYMENT.md](./RAILWAY_DEPLOYMENT.md) - 详细部署指南
- [Railway 文档](https://docs.railway.app)
- Railway 项目日志
- GitHub Actions 工作流日志
