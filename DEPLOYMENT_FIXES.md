# 部署修复记录

本文档记录了为 Railway 部署准备过程中的所有修复。

## 修复的问题

### 1. pnpm workspace 配置问题

**问题**：`pnpm-workspace.yaml` 缺少 `packages` 字段，导致 pnpm 无法识别工作区配置。

**修复**：在 `pnpm-workspace.yaml` 中添加了 `packages: ["."]`

```yaml
packages:
  - '.'

onlyBuiltDependencies:
  - sharp
  - unrs-resolver
```

### 2. TypeScript 类型错误

#### 2.1 scripts 目录被包含在编译中

**问题**：`scripts/` 目录中的测试文件被 TypeScript 编译器包含，导致类型错误。即使在 `exclude` 中排除，`include` 的 `**/*.ts` 仍然会匹配它们。

**修复**：在 `tsconfig.json` 中更改 `include` 为只包含必要的目录

```json
{
  "include": [
    "next-env.d.ts",
    "src/**/*.ts",
    "src/**/*.tsx",
    ".next/types/**/*.ts",
    ".next/dev/types/**/*.ts",
    "*.ts",
    "*.tsx",
    "*.mts"
  ],
  "exclude": ["node_modules", "scripts"]
}
```

这样只会编译 `src/` 目录和根目录的配置文件，完全跳过 `scripts/` 目录。

#### 2.2 Mastra Tool 参数类型推断问题

**问题**：在 `src/server/mastra/tools/trading-parameters.tools.ts` 中，TypeScript 无法正确推断解构参数的类型。

**修复**：

- 第一个工具：明确解构参数并添加类型断言
- 第二个工具：重命名参数并添加类型断言

```typescript
// 修复前
execute: async ({ context, ...params }) => {
  const category = params.category // 类型错误
}

// 修复后
execute: async ({ context, ...inputParams }) => {
  const { category } = inputParams as { category?: string }
}
```

#### 2.3 Mastra Storage API 类型问题

**问题**：在 `src/server/mastra/utils/working-memory-init.ts` 中，MastraStorage 类型定义不完整，缺少某些方法。

**修复**：为 storage 调用添加类型断言 `(storage as any)`

```typescript
// 修复示例
await (storage as any).createThread({...})
await (storage as any).getThread(threadId)
await (storage as any).updateThread({...})
```

### 3. Next.js 16 Suspense 边界要求

**问题**：Next.js 16 要求所有使用 `useSearchParams()` 的组件必须被 Suspense 边界包裹。

**修复**：为以下 4 个页面添加了 Suspense 包装：

1. `/chat` - [src/app/chat/page.tsx](src/app/chat/page.tsx)
2. `/chat-stream` - [src/app/chat-stream/page.tsx](src/app/chat-stream/page.tsx)
3. `/trading-stream` - [src/app/trading-stream/page.tsx](src/app/trading-stream/page.tsx)
4. `/trading` - [src/app/trading/page.tsx](src/app/trading/page.tsx)

修复模式：

```typescript
// 将原组件重命名为 Content 组件
function PageContent() {
  const searchParams = useSearchParams()
  // ... 组件逻辑
}

// 导出包装后的组件
export default function Page() {
  return (
    <Suspense fallback={<div>加载中...</div>}>
      <PageContent />
    </Suspense>
  )
}
```

## 部署配置文件

创建的 Railway 部署配置文件：

1. **railway.toml** - Railway 部署配置
   - 定义构建和部署命令
   - 配置健康检查
   - 设置环境变量
   - 配置 Volume 挂载

2. **nixpacks.toml** - Nixpacks 构建配置
   - 指定 Node.js 20 和 pnpm
   - 定义构建阶段

3. **.railwayignore** - 部署时忽略的文件
   - 排除开发文件、测试文件、文档等
   - 减少部署包大小

4. **.env.production.example** - 生产环境变量模板
   - 包含所有必需的环境变量
   - 提供配置说明

5. **RAILWAY_DEPLOYMENT.md** - 详细部署指南
   - 分步部署说明
   - 环境变量配置
   - 常见问题解决

6. **DEPLOYMENT_CHECKLIST.md** - 部署检查清单
   - 确保不遗漏任何步骤

7. **GitHub Actions 工作流**
   - `.github/workflows/ci.yml` - CI 检查
   - `.github/workflows/railway-deploy.yml` - 部署通知

## 构建验证

所有修复完成后，构建成功通过：

```bash
pnpm build
# ✓ Compiled successfully
# ✓ Generating static pages (9/9)
# ✓ Finalizing page optimization
```

## 下一步

1. 将代码推送到 GitHub
2. 按照 [RAILWAY_DEPLOYMENT.md](RAILWAY_DEPLOYMENT.md) 进行部署
3. 使用 [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md) 验证部署

## 相关文件

- 配置文件: `railway.toml`, `nixpacks.toml`, `.railwayignore`
- 文档: `RAILWAY_DEPLOYMENT.md`, `DEPLOYMENT_CHECKLIST.md`
- 环境变量: `.env.production.example`
- CI/CD: `.github/workflows/ci.yml`, `.github/workflows/railway-deploy.yml`
