'use client'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { httpBatchLink, httpSubscriptionLink, loggerLink, splitLink } from '@trpc/client'
import { createTRPCReact } from '@trpc/react-query'
import { useState } from 'react'
import type { AppRouter } from '@/server/routers/_app'

/**
 * 创建 tRPC React hooks
 */
export const trpc = createTRPCReact<AppRouter>()

/**
 * 获取 API 基础 URL
 */
function getBaseUrl() {
  if (typeof window !== 'undefined') {
    return ''
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`
  }
  return `http://localhost:${process.env.PORT ?? 3000}`
}

/**
 * tRPC Provider 组件
 * 包装你的应用以启用 tRPC hooks
 */
export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient())
  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        // 开发环境显示详细日志，生产环境只显示错误
        loggerLink({
          enabled: opts =>
            process.env.NODE_ENV === 'development' ||
            (opts.direction === 'down' && opts.result instanceof Error),
        }),
        // 根据操作类型分流：subscription 使用 HTTP subscription link，其他使用 batch link
        splitLink({
          condition: op => op.type === 'subscription',
          true: httpSubscriptionLink({
            url: `${getBaseUrl()}/api/t`,
            // 配置 EventSource 重连选项
            eventSourceOptions: () => ({
              // 失败后自动重连
              withCredentials: false,
            }),
          }),
          false: httpBatchLink({
            url: `${getBaseUrl()}/api/t`,
          }),
        }),
      ],
    })
  )

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  )
}
