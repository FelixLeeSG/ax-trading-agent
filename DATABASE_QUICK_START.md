# 数据库持久化快速开始

## 🎯 选择方案

### 方案对比

| 特性         | Railway Volume                  | Turso 云数据库           |
| ------------ | ------------------------------- | ------------------------ |
| **成本**     | 免费（Volume 存储 $0.25/GB/月） | 免费层（3个DB，9GB存储） |
| **配置难度** | ⭐ 简单                         | ⭐⭐ 中等                |
| **备份**     | ❌ 需手动                       | ✅ 自动每日              |
| **高可用**   | ❌ 单实例                       | ✅ 多区域复制            |
| **延迟**     | ✅ 极低                         | ✅ 低（边缘网络）        |
| **扩展性**   | ⚠️ 有限                         | ✅ 无限                  |
| **适用场景** | 开发/测试/小规模                | 生产/中大规模            |

---

## ⚡ 快速配置

### 选项 A: Railway Volume（5 分钟配置）

#### 1. 创建 Volume

在 Railway 项目中：

- Volumes → New Volume
- 挂载路径：`/data`
- 大小：1GB

#### 2. 设置环境变量

```bash
TURSO_CONNECTION_URL=file:/data/production.db
NODE_ENV=production
```

#### 3. 完成 ✅

部署后数据自动持久化到 `/data/production.db`

---

### 选项 B: Turso 云数据库（10 分钟配置）

#### 1. 安装 Turso CLI

```bash
# macOS
brew install tursodatabase/tap/turso

# Linux/WSL
curl -sSfL https://get.tur.so/install.sh | bash
```

#### 2. 创建数据库

```bash
# 登录
turso auth login

# 创建数据库
turso db create ax-trading-prod

# 获取连接 URL
turso db show ax-trading-prod --url
# 输出: libsql://ax-trading-prod-xxx.turso.io

# 创建认证 Token
turso db tokens create ax-trading-prod
# 输出: eyJhbGciOiJFZERTQSIs...
```

#### 3. 设置环境变量

在 Railway Variables 中添加：

```bash
TURSO_CONNECTION_URL=libsql://ax-trading-prod-xxx.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSIs...
NODE_ENV=production
```

#### 4. 完成 ✅

部署后自动连接云数据库，数据自动备份

---

## 🔧 常用命令

### Railway Volume 模式

```bash
# 连接到 Railway
railway login
railway link

# 查看数据库文件
railway shell
ls -lh /data/

# 备份数据库
railway shell "cat /data/production.db" > backup.db

# 查看数据库大小
railway shell "du -sh /data/production.db"
```

### Turso 云模式

```bash
# 查看数据库信息
turso db show ax-trading-prod

# 连接数据库 Shell
turso db shell ax-trading-prod

# 查询示例
turso db shell ax-trading-prod "
  SELECT COUNT(*) FROM strategies WHERE status='active';
"

# 查看备份
turso db backups list ax-trading-prod

# 创建手动备份
turso db backup ax-trading-prod

# 查看使用量
turso org billing
```

---

## 📦 数据库结构

### 表列表

1. **strategies** - 交易策略

   ```sql
   CREATE TABLE strategies (
     id TEXT PRIMARY KEY,
     symbol TEXT,
     status TEXT,  -- 'active', 'closed', 'archived'
     amount_usdt REAL,
     entry_price REAL,
     unrealized_pnl REAL,
     created_at DATETIME
   );
   ```

2. **orders** - 订单记录

   ```sql
   CREATE TABLE orders (
     id TEXT PRIMARY KEY,
     strategy_id TEXT,
     order_type TEXT,  -- 'market', 'limit'
     side TEXT,        -- 'long', 'short'
     price REAL,
     quantity REAL,
     status TEXT       -- 'pending', 'filled', 'cancelled'
   );
   ```

3. **trading_logs** - 交易日志
4. **threads** - Agent 会话
5. **messages** - Agent 消息历史

### 常用查询

```sql
-- 查看活跃策略
SELECT * FROM strategies WHERE status='active';

-- 查看今日交易
SELECT * FROM trading_logs
WHERE created_at >= date('now');

-- 计算总 PNL
SELECT SUM(realized_pnl) as total_pnl
FROM strategies;

-- 查看 Agent 消息数
SELECT COUNT(*) FROM messages;
```

---

## 🚨 故障排除

### 问题：数据库连接失败

#### Railway Volume 模式

```bash
# 1. 检查 Volume 是否挂载
railway shell
ls /data  # 应该存在

# 2. 检查环境变量
railway run env | grep TURSO
# 应该输出: TURSO_CONNECTION_URL=file:/data/production.db

# 3. 检查文件权限
railway shell
ls -la /data/production.db
```

#### Turso 云模式

```bash
# 1. 验证 URL 格式
echo $TURSO_CONNECTION_URL
# 正确: libsql://xxx.turso.io
# 错误: https://xxx.turso.io 或 file:xxx

# 2. 测试 Token
turso db tokens validate <your-token>

# 3. 测试连接
turso db shell ax-trading-prod "SELECT 1;"
```

### 问题：数据丢失

#### Railway Volume

- ✅ Volume 重启不会丢失
- ❌ 删除 Volume 会永久删除
- 💡 **解决**: 定期备份

#### Turso 云

- ✅ 自动每日备份（保留 30 天）
- ✅ 数据永久保存
- 💡 **恢复**: `turso db restore ax-trading-prod <backup-id>`

---

## 💡 最佳实践

### 开发环境

```bash
# .env.local
TURSO_CONNECTION_URL=file:local.db
```

- 使用本地 SQLite
- 快速迭代
- 不影响生产数据

### 测试环境（Railway）

```bash
# Railway Variables
TURSO_CONNECTION_URL=file:/data/staging.db
```

- 使用 Volume
- 独立测试数据
- 成本低

### 生产环境（Railway）

```bash
# Railway Variables - 推荐 Turso 云
TURSO_CONNECTION_URL=libsql://prod.turso.io
TURSO_AUTH_TOKEN=your-token
```

- 使用 Turso 云数据库
- 自动备份
- 高可用
- 全球低延迟

---

## 📊 监控

### Railway Volume 监控

```bash
# 磁盘使用
railway shell "df -h /data"

# 数据库大小
railway shell "du -h /data/*.db"

# WAL 文件大小
railway shell "du -h /data/*.wal"
```

### Turso 云监控

```bash
# 查看使用情况
turso db inspect ax-trading-prod

# 查看行数
turso db shell ax-trading-prod "
  SELECT
    'strategies' as table_name, COUNT(*) as rows FROM strategies
  UNION ALL
  SELECT 'orders', COUNT(*) FROM orders
  UNION ALL
  SELECT 'messages', COUNT(*) FROM messages;
"

# 查看数据库大小
turso db show ax-trading-prod
```

---

## 🔗 相关文档

- 📖 [完整持久化指南](./DATABASE_PERSISTENCE_GUIDE.md)
- 🚀 [Railway 部署指南](./RAILWAY_DEPLOYMENT.md)
- ✅ [部署检查清单](./DEPLOYMENT_CHECKLIST.md)
- 🔧 [部署修复记录](./DEPLOYMENT_FIXES.md)

---

## 需要帮助？

### Railway Volume 问题

1. 检查 Volume 是否创建并挂载
2. 验证路径：`file:/data/production.db`（注意开头是 `file:`）
3. 查看 [DATABASE_PERSISTENCE_GUIDE.md](./DATABASE_PERSISTENCE_GUIDE.md#故障排除)

### Turso 云数据库问题

1. 验证 URL 格式：`libsql://`（不是 `https://`）
2. 确认 Token 有效：`turso db tokens validate <token>`
3. 查看 [Turso 文档](https://docs.turso.tech)
