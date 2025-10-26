import { createTRPCClient, httpBatchLink } from '@trpc/client';
import type { AppRouter } from '@/server/routers/_app';

/**
 * 获取 API 基础 URL
 */
function getBaseUrl() {
  if (typeof window !== 'undefined') {
    // 浏览器环境，使用相对路径
    return '';
  }
  // 服务器环境
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

/**
 * Vanilla tRPC 客户端（用于服务器端或非 React 环境）
 */
export const trpc = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: `${getBaseUrl()}/api/t`,
    }),
  ],
});
