import Link from 'next/link'

export default function Home() {
  const pages = [
    {
      title: '持久化交易助手 🤖',
      description: '全局共享的 AI 交易助手，具有长期记忆和实时交易监控功能',
      href: '/persistent-agent',
      color: 'from-blue-500 to-purple-600',
      emoji: '🤖',
      features: ['全局共享', '长期记忆', '实时监控', '工具跟踪'],
    },
    {
      title: '交易对话 ⚡',
      description: '实时流式响应的交易对话界面',
      href: '/trading-stream',
      color: 'from-green-500 to-teal-600',
      emoji: '⚡',
      features: ['流式响应', '独立会话', '交易执行'],
    },
    {
      title: '交易管理 📊',
      description: '管理交易策略和仓位',
      href: '/trading',
      color: 'from-orange-500 to-red-600',
      emoji: '📊',
      features: ['策略管理', '仓位查询', '交易历史'],
    },
    {
      title: '聊天助手 💬',
      description: '通用 AI 聊天助手',
      href: '/chat-stream',
      color: 'from-pink-500 to-rose-600',
      emoji: '💬',
      features: ['实时对话', '流式输出', 'AI 问答'],
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center">
          <h1 className="text-5xl font-bold tracking-tight text-slate-900 sm:text-6xl">
            AX Trading Agent
          </h1>
          <p className="mt-4 text-xl text-slate-600">
            基于 AI 的智能交易系统 · 由 Mastra 和 Hyperliquid 驱动
          </p>
        </div>

        {/* Cards Grid */}
        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-2">
          {pages.map(page => (
            <Link key={page.href} href={page.href}>
              <div className="group relative overflow-hidden rounded-2xl bg-white p-8 shadow-lg transition-all hover:shadow-2xl hover:-translate-y-1">
                {/* Gradient Background */}
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${page.color} opacity-0 transition-opacity group-hover:opacity-10`}
                />

                {/* Content */}
                <div className="relative">
                  <div className="mb-4 text-5xl">{page.emoji}</div>
                  <h2 className="mb-2 text-2xl font-bold text-slate-900">{page.title}</h2>
                  <p className="mb-4 text-slate-600">{page.description}</p>

                  {/* Features */}
                  <div className="flex flex-wrap gap-2">
                    {page.features.map(feature => (
                      <span
                        key={feature}
                        className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                      >
                        {feature}
                      </span>
                    ))}
                  </div>

                  {/* Arrow */}
                  <div className="mt-4 flex items-center text-sm font-semibold text-slate-900">
                    访问页面
                    <svg
                      className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Features Section */}
        <div className="mt-20">
          <h2 className="text-center text-3xl font-bold text-slate-900">核心功能</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
                <span className="text-3xl">🧠</span>
              </div>
              <h3 className="mb-2 text-xl font-semibold text-slate-900">AI 驱动</h3>
              <p className="text-slate-600">
                基于先进的大语言模型，提供智能交易决策和分析
              </p>
            </div>

            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <span className="text-3xl">🔄</span>
              </div>
              <h3 className="mb-2 text-xl font-semibold text-slate-900">实时监控</h3>
              <p className="text-slate-600">
                自动监控交易状态，实时推送更新和分析建议
              </p>
            </div>

            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-purple-100">
                <span className="text-3xl">💾</span>
              </div>
              <h3 className="mb-2 text-xl font-semibold text-slate-900">长期记忆</h3>
              <p className="text-slate-600">
                持久化对话历史，提供连贯的交易体验
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-20 text-center text-sm text-slate-500">
          <p>Powered by Mastra AI · Hyperliquid · Next.js · tRPC</p>
        </div>
      </div>
    </div>
  )
}
