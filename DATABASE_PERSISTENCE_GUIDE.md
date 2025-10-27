# 数据库持久化指南

本指南说明如何在 Railway 部署中正确配置数据库持久化。

## 当前数据库架构

项目使用 **libSQL (Turso)** 数据库，支持两种模式：

### 本地文件模式

```typescript
TURSO_CONNECTION_URL=file:local.db
```

### 云数据库模式

```typescript
TURSO_CONNECTION_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your-auth-token
```

---

## 🚀 方案 1: Railway Volume + 本地 SQLite（推荐用于开发/小规模）

**优点**:

- ✅ 简单配置
- ✅ 无额外成本
- ✅ 数据完全在你控制下
- ✅ 低延迟

**缺点**:

- ⚠️ 单实例（不支持多个副本）
- ⚠️ 需要手动备份
- ⚠️ 扩展性有限

### 配置步骤

#### 1. 在 Railway 创建 Volume

在 Railway 项目中：

1. 进入服务设置
2. 点击 **Volumes** 标签
3. 点击 **New Volume**
4. 设置挂载路径: `/data`
5. 设置大小: 1GB（可根据需要调整）

#### 2. 设置环境变量

在 Railway Variables 中添加：

```bash
TURSO_CONNECTION_URL=file:/data/production.db
NODE_ENV=production
```

**重要**: 路径必须指向 Volume 挂载点 `/data`，而不是默认的项目根目录。

#### 3. 数据库初始化

应用首次启动时会自动创建数据库和表结构（已在代码中配置）：

```typescript
// src/server/db/index.ts
export async function initializeDatabase() {
  // 自动创建 tables: strategies, orders, trading_logs
  // 自动创建索引
}
```

#### 4. 验证持久化

部署后，验证数据是否持久化：

```bash
# 1. 连接到 Railway Shell
railway shell

# 2. 检查数据库文件
ls -lh /data/
# 应该看到: production.db, production.db-shm, production.db-wal

# 3. 检查表结构
sqlite3 /data/production.db ".tables"
```

#### 5. 备份策略

**自动备份脚本** (推荐定期运行):

```bash
#!/bin/bash
# backup-db.sh

BACKUP_DIR="/data/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# 备份数据库
cp /data/production.db $BACKUP_DIR/production_$TIMESTAMP.db

# 保留最近 7 天的备份
find $BACKUP_DIR -name "production_*.db" -mtime +7 -delete

echo "✅ Backup completed: production_$TIMESTAMP.db"
```

通过 Railway CLI 手动备份：

```bash
# 连接到服务
railway shell

# 复制数据库文件
cat /data/production.db > ~/backup.db
```

---

## ☁️ 方案 2: Turso 云数据库（推荐用于生产环境）

**优点**:

- ✅ 自动备份
- ✅ 全球边缘复制
- ✅ 支持多实例
- ✅ 高可用性
- ✅ 内置监控

**缺点**:

- 💰 需要 Turso 账号（有免费层）
- 🌐 网络延迟（通常很小）

### 配置步骤

#### 1. 创建 Turso 数据库

```bash
# 安装 Turso CLI
brew install tursodatabase/tap/turso  # macOS
# 或
curl -sSfL https://get.tur.so/install.sh | bash

# 登录
turso auth login

# 创建数据库
turso db create ax-trading-prod

# 获取数据库 URL
turso db show ax-trading-prod --url
# 输出: libsql://ax-trading-prod-xxx.turso.io

# 创建 Auth Token
turso db tokens create ax-trading-prod
# 输出: eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...
```

#### 2. 在 Railway 设置环境变量

```bash
# Turso 云数据库配置
TURSO_CONNECTION_URL=libsql://ax-trading-prod-xxx.turso.io
TURSO_AUTH_TOKEN=eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9...
NODE_ENV=production
```

**注意**: 使用云数据库时，**不需要**配置 Railway Volume。

#### 3. 数据库初始化

代码会自动检测云数据库并初始化：

```typescript
// src/server/db/index.ts
const url = process.env.TURSO_CONNECTION_URL || 'file:local.db'
const authToken = process.env.TURSO_AUTH_TOKEN

export const db = createClient({
  url,
  ...(authToken && { authToken }), // 云模式时包含 token
})
```

#### 4. 管理云数据库

```bash
# 查看数据库信息
turso db show ax-trading-prod

# 查看使用情况
turso db inspect ax-trading-prod

# 查询数据库
turso db shell ax-trading-prod

# 列出所有表
turso db shell ax-trading-prod "SELECT name FROM sqlite_master WHERE type='table';"

# 备份数据库（自动）
turso db backup ax-trading-prod

# 查看备份列表
turso db backups list ax-trading-prod
```

#### 5. Turso 免费层限额

- **数据库**: 3 个
- **存储**: 9GB 总计
- **行数**: 无限制
- **查询**: 500M/月
- **备份**: 自动每日备份

对于小型项目，免费层完全够用！

---

## 🔄 方案 3: 混合模式（开发 + 生产）

为不同环境使用不同方案：

### 本地开发

```bash
# .env.local
TURSO_CONNECTION_URL=file:local.db
```

### Railway 测试环境

```bash
# Railway Variables (Staging)
TURSO_CONNECTION_URL=file:/data/staging.db
```

### Railway 生产环境

```bash
# Railway Variables (Production)
TURSO_CONNECTION_URL=libsql://ax-trading-prod-xxx.turso.io
TURSO_AUTH_TOKEN=your-token-here
```

---

## 📊 数据库表结构

当前数据库包含以下表：

### 交易相关表

1. **strategies** - 交易策略
   - 主键: id
   - 字段: strategy_code, symbol, status, amount_usdt, leverage, etc.
   - 索引: status, symbol, created_at

2. **orders** - 订单记录
   - 主键: id
   - 外键: strategy_id
   - 字段: order_type, side, price, quantity, status, etc.

3. **trading_logs** - 交易日志
   - 主键: id
   - 外键: strategy_id
   - 字段: event_type, message, metadata, created_at

### Mastra 相关表

4. **threads** - Agent 会话线程
5. **messages** - Agent 消息历史
6. **memory** - Agent 记忆存储

---

## 🛠️ 迁移数据

### 从本地迁移到 Turso 云

```bash
# 1. 导出本地数据
sqlite3 local.db .dump > backup.sql

# 2. 导入到 Turso
turso db shell ax-trading-prod < backup.sql

# 3. 验证
turso db shell ax-trading-prod "SELECT COUNT(*) FROM strategies;"
```

### 从 Railway Volume 迁移到 Turso 云

```bash
# 1. 从 Railway 下载数据库
railway shell
cat /data/production.db > ~/production.db

# 2. 在本地导出
sqlite3 ~/production.db .dump > backup.sql

# 3. 导入到 Turso
turso db shell ax-trading-prod < backup.sql
```

---

## 🔒 安全最佳实践

### 1. 保护数据库凭据

- ✅ 使用 Railway 环境变量（自动加密）
- ✅ 不要将 token 提交到 Git
- ✅ 使用不同的 token 用于开发/生产
- ✅ 定期轮换 auth token

### 2. 访问控制

```bash
# 创建只读 token（用于分析）
turso db tokens create ax-trading-prod --readonly

# 创建有过期时间的 token
turso db tokens create ax-trading-prod --expiration 7d
```

### 3. 备份策略

- Railway Volume: 手动备份到外部存储
- Turso 云: 自动每日备份（保留 30 天）

---

## 📈 监控和维护

### Railway Volume 监控

```bash
# 检查磁盘使用
railway shell
df -h /data

# 检查数据库大小
du -sh /data/production.db

# 检查 WAL 文件大小
du -sh /data/*.wal
```

### Turso 云监控

```bash
# 查看使用情况
turso db inspect ax-trading-prod

# 查看查询统计
turso org billing
```

### 数据库健康检查

```bash
# 完整性检查
sqlite3 /data/production.db "PRAGMA integrity_check;"

# 优化数据库
sqlite3 /data/production.db "VACUUM;"

# 查看统计信息
sqlite3 /data/production.db "PRAGMA table_info(strategies);"
```

---

## 🚨 故障排除

### 问题 1: 数据库文件不存在

**症状**: `Error: unable to open database file`

**解决**:

```bash
# 检查 Volume 是否挂载
railway shell
ls -la /data

# 检查环境变量
echo $TURSO_CONNECTION_URL

# 确保路径正确
# 正确: file:/data/production.db
# 错误: file:production.db
```

### 问题 2: 权限错误

**症状**: `Error: attempt to write a readonly database`

**解决**:

```bash
# 检查文件权限
ls -la /data/production.db

# 修复权限
chmod 644 /data/production.db
```

### 问题 3: 数据库被锁定

**症状**: `database is locked`

**解决**:

```bash
# 检查 WAL 模式
sqlite3 /data/production.db "PRAGMA journal_mode;"

# 设置为 WAL 模式
sqlite3 /data/production.db "PRAGMA journal_mode=WAL;"
```

### 问题 4: Turso 连接失败

**症状**: `Failed to connect to Turso`

**解决**:

```bash
# 验证 URL 格式
# 正确: libsql://xxx.turso.io
# 错误: https://xxx.turso.io

# 验证 token 有效性
turso db tokens validate <token>

# 测试连接
turso db shell ax-trading-prod "SELECT 1;"
```

---

## 📝 推荐配置

### 开发环境（本地）

```bash
TURSO_CONNECTION_URL=file:local.db
```

### 测试环境（Railway）

```bash
TURSO_CONNECTION_URL=file:/data/staging.db
# + Railway Volume (1GB)
```

### 生产环境（Railway）- 小规模

```bash
TURSO_CONNECTION_URL=file:/data/production.db
# + Railway Volume (5GB)
# + 定期备份脚本
```

### 生产环境（Railway）- 中大规模

```bash
TURSO_CONNECTION_URL=libsql://ax-trading-prod-xxx.turso.io
TURSO_AUTH_TOKEN=your-token-here
# + Turso 云数据库
# + 自动备份
# + 全球边缘复制
```

---

## 相关文档

- [Turso 官方文档](https://docs.turso.tech)
- [libSQL 文档](https://github.com/tursodatabase/libsql)
- [Railway Volume 文档](https://docs.railway.app/reference/volumes)
- [SQLite WAL 模式](https://www.sqlite.org/wal.html)
