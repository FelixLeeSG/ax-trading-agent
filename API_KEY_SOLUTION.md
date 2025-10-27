# 🔧 API Key 额度问题解决方案

## 📊 问题诊断

你遇到的问题是：**OpenRouter API key 额度已用尽**

错误信息：

```
Key limit exceeded (total limit). Manage it using https://openrouter.ai/settings/keys
```

这导致 AI 无法回答消息。

---

## ✅ 解决方案

### 方案 1：充值 OpenRouter API Key（推荐，最快）

1. 访问 [OpenRouter Settings](https://openrouter.ai/settings/keys)
2. 登录你的账户
3. 查看当前 API key 的额度使用情况
4. 点击 "Add Credits" 充值（最低 $5）
5. 无需修改代码，服务会自动恢复

**优点**：

- 无需更改代码
- 立即生效
- 支持多种模型

---

### 方案 2：使用免费的 Google Gemini（无需充值）

Google Gemini 提供免费 API，性能也很不错。

**步骤：**

1. 获取 Google AI Studio API Key：
   - 访问 [Google AI Studio](https://aistudio.google.com/app/apikey)
   - 登录 Google 账号
   - 点击 "Get API Key"
   - 复制 API key

2. 更新 `.env` 文件：

   ```bash
   # 注释掉 OpenRouter 配置
   # OPENROUTER_API_KEY=your-old-key
   # OPENROUTER_MODEL=google/gemini-2.5-flash-lite

   # 添加 Google AI 配置
   GOOGLE_AI_API_KEY=your-google-api-key
   GOOGLE_MODEL=gemini-2.5-flash-lite
   ```

3. 更新 `src/server/mastra/agents/trading.agent.ts`：

   ```typescript
   // 找到这一行（大约第 544 行）：
   model: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash-lite',

   // 改为：
   model: {
     provider: process.env.GOOGLE_AI_API_KEY ? 'google' : 'openrouter',
     name: process.env.GOOGLE_MODEL || process.env.OPENROUTER_MODEL || 'gemini-2.5-flash-lite',
   },
   ```

4. 重启开发服务器：
   ```bash
   pnpm dev
   ```

**优点**：

- 完全免费（有限额但足够开发使用）
- 性能优秀
- 低延迟

---

### 方案 3：使用 Anthropic Claude（高质量，有免费额度）

Anthropic 提供 $5 免费额度。

**步骤：**

1. 获取 Anthropic API Key：
   - 访问 [Anthropic Console](https://console.anthropic.com/)
   - 注册账号（新用户有 $5 免费额度）
   - 创建 API key

2. 安装 Anthropic SDK：

   ```bash
   pnpm add @anthropic-ai/sdk
   ```

3. 更新 `.env`：

   ```bash
   ANTHROPIC_API_KEY=your-anthropic-key
   ANTHROPIC_MODEL=claude-3-5-haiku-20241022
   ```

4. 更新 Agent 配置（较复杂，需要适配 Mastra）

**优点**：

- 高质量响应
- 有免费额度
- 适合生产环境

---

## 🚀 快速修复（推荐）

**最简单的方案是方案 1 或方案 2：**

### 如果你想立即恢复（5分钟内）

→ 选择**方案 1**，充值 OpenRouter（$5-$10）

### 如果你想免费使用

→ 选择**方案 2**，使用 Google Gemini

---

## 📝 验证修复

修复后，测试一下：

```bash
# 运行测试脚本
npx tsx scripts/test-persistent-agent.ts
```

或者直接访问：

```
http://localhost:3002/persistent-agent
```

发送消息"你好"，看看 AI 是否正常回复。

---

## 🔍 监控额度使用

为了避免再次遇到这个问题，建议：

1. **OpenRouter**: 访问 [Dashboard](https://openrouter.ai/settings/keys) 查看使用情况
2. **Google AI**: 访问 [Quotas](https://aistudio.google.com/app/prompts/new_chat) 查看配额
3. **设置预算提醒**: 大多数 AI 提供商都支持邮件提醒

---

## 🆘 需要帮助？

如果遇到问题，请查看：

- OpenRouter 文档: https://openrouter.ai/docs
- Google AI 文档: https://ai.google.dev/docs
- Mastra 文档: https://mastra.ai/docs

---

**当前状态**: ✅ 错误处理已改进，现在会正确显示 API 错误信息
