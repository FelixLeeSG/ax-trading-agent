'use client'

import { ReactNode, useRef, useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { Send, Loader2 } from 'lucide-react'
import { MarkdownContent } from './MarkdownContent'

interface ChatContainerProps {
  children: ReactNode
  className?: string
}

export function ChatContainer({ children, className }: ChatContainerProps) {
  return (
    <div className={cn('flex h-screen flex-col bg-white dark:bg-gray-950', className)}>
      {children}
    </div>
  )
}

interface ChatHeaderProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  statusBar?: ReactNode
}

export function ChatHeader({ title, subtitle, actions, statusBar }: ChatHeaderProps) {
  return (
    <header className="sticky top-0 z-10 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
      <div className="mx-auto max-w-4xl px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">{title}</h1>
            {subtitle && (
              <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex gap-2">{actions}</div>}
        </div>
        {statusBar && <div className="mt-3">{statusBar}</div>}
      </div>
    </header>
  )
}

interface MessageContainerProps {
  children: ReactNode
  emptyState?: ReactNode
  isEmpty?: boolean
  messageCount?: number
  onLoadMore?: () => void | Promise<void>
  isLoadingMore?: boolean
  hasMore?: boolean
}

export function MessageContainer({
  children,
  emptyState,
  isEmpty,
  messageCount = 0,
  onLoadMore,
  isLoadingMore = false,
  hasMore = false,
}: MessageContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [isAtBottom, setIsAtBottom] = useState(true)
  const [newMessageCount, setNewMessageCount] = useState(0)
  const prevMessageCount = useRef(messageCount)
  const isUserScrolling = useRef(false)
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const prevScrollHeight = useRef(0)
  const isLoadingRef = useRef(false)

  // 检查是否在底部
  const checkIfAtBottom = useCallback(() => {
    if (!containerRef.current) return true

    const { scrollTop, scrollHeight, clientHeight } = containerRef.current
    const threshold = 50 // 距离底部50px内算作在底部
    return scrollHeight - scrollTop - clientHeight < threshold
  }, [])

  // 滚动到底部（无动画，更流畅）
  const scrollToBottom = useCallback((smooth = false) => {
    if (!containerRef.current) return

    containerRef.current.scrollTo({
      top: containerRef.current.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    })
    setNewMessageCount(0)
  }, [])

  // 监听滚动事件 - 包含下拉加载逻辑
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleScroll = () => {
      // 用户主动滚动时标记
      isUserScrolling.current = true

      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current)
      }

      scrollTimeoutRef.current = setTimeout(() => {
        isUserScrolling.current = false
      }, 150)

      const atBottom = checkIfAtBottom()
      setIsAtBottom(atBottom)
      if (atBottom) {
        setNewMessageCount(0)
      }

      // 下拉加载逻辑：当滚动到顶部附近时触发加载
      const { scrollTop } = container
      const threshold = 200 // 距离顶部200px内触发加载

      if (
        scrollTop < threshold &&
        hasMore &&
        !isLoadingMore &&
        !isLoadingRef.current &&
        onLoadMore
      ) {
        isLoadingRef.current = true
        prevScrollHeight.current = container.scrollHeight

        // 触发加载更多
        Promise.resolve(onLoadMore()).finally(() => {
          isLoadingRef.current = false
        })
      }
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      container.removeEventListener('scroll', handleScroll)
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current)
      }
    }
  }, [checkIfAtBottom, hasMore, isLoadingMore, onLoadMore])

  // 初始加载时滚动到底部
  useEffect(() => {
    if (!isEmpty && messageCount > 0) {
      // 使用 requestAnimationFrame 确保 DOM 已渲染
      requestAnimationFrame(() => {
        scrollToBottom(false)
      })
    }
  }, [isEmpty]) // 只在初始加载时执行

  // 监听消息数量变化
  useEffect(() => {
    if (messageCount > prevMessageCount.current) {
      const newCount = messageCount - prevMessageCount.current

      if (isAtBottom && !isUserScrolling.current) {
        // 如果在底部且不是用户在滚动，自动滚动到底部
        requestAnimationFrame(() => {
          scrollToBottom(false)
        })
      } else if (!isAtBottom) {
        // 如果不在底部，增加新消息计数
        setNewMessageCount(prev => prev + newCount)
      }
    }
    prevMessageCount.current = messageCount
  }, [messageCount, isAtBottom, scrollToBottom])

  // 加载更多后保持滚动位置
  useEffect(() => {
    const container = containerRef.current
    if (!container || !prevScrollHeight.current || isLoadingMore) return

    // 计算新增内容的高度
    const newScrollHeight = container.scrollHeight
    const heightDiff = newScrollHeight - prevScrollHeight.current

    if (heightDiff > 0) {
      // 调整滚动位置，保持用户视图不变
      container.scrollTop = container.scrollTop + heightDiff
      prevScrollHeight.current = 0 // 重置
    }
  }, [messageCount, isLoadingMore])

  // 监听内容高度变化（用于流式消息更新）
  useEffect(() => {
    const content = contentRef.current
    if (!content) return

    const resizeObserver = new ResizeObserver(() => {
      // 只有在底部且不是用户在滚动时才自动滚动
      if (isAtBottom && !isUserScrolling.current) {
        scrollToBottom(false)
      }
    })

    resizeObserver.observe(content)
    return () => resizeObserver.disconnect()
  }, [isAtBottom, scrollToBottom])

  return (
    <div ref={containerRef} className="relative flex-1 overflow-y-auto">
      {isEmpty && emptyState ? (
        <div className="flex h-full items-center justify-center px-4">{emptyState}</div>
      ) : (
        <div ref={contentRef} className="mx-auto max-w-4xl space-y-6 px-6 py-6">
          {/* 加载指示器 */}
          {isLoadingMore && hasMore && (
            <div className="flex justify-center py-4">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                <span>加载历史消息...</span>
              </div>
            </div>
          )}

          {children}
        </div>
      )}

      {/* 新消息提示气泡 */}
      {newMessageCount > 0 && (
        <button
          onClick={() => scrollToBottom(true)}
          className="fixed bottom-24 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-gray-900 px-4 py-2 text-sm font-medium text-white shadow-lg transition-all hover:bg-gray-800 hover:shadow-xl dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-200"
        >
          <span>{newMessageCount} 条新消息</span>
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 14l-7 7m0 0l-7-7m7 7V3"
            />
          </svg>
        </button>
      )}
    </div>
  )
}

interface MessageBubbleProps {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  isStreaming?: boolean
  children?: ReactNode
}

export function MessageBubble({
  role,
  content,
  timestamp,
  isStreaming,
  children,
}: MessageBubbleProps) {
  // 🔥 修复：根据消息内容开头判断是否为系统消息
  const isSystemMessage = content.startsWith('【自动市场更新】') || content.startsWith('🚨 自动交易信号')
  const isUser = role === 'user' && !isSystemMessage
  const isSystem = role === 'system' || isSystemMessage

  // Ensure timestamp is a Date object
  const date = timestamp instanceof Date ? timestamp : new Date(timestamp)

  if (isUser) {
    // 用户消息：右对齐，带气泡
    return (
      <div className="group relative flex justify-end">
        <div className="flex max-w-[80%] flex-col items-end gap-1">
          {/* 时间戳 */}
          <div className="flex items-center gap-2 px-1">
            <span className="text-xs text-gray-400 dark:text-gray-500">
              {date.toLocaleTimeString()}
            </span>
            <span className="text-xs font-medium text-gray-600 dark:text-gray-400">You</span>
          </div>

          {/* 消息气泡 */}
          <div className="rounded-2xl bg-gray-900 px-3.5 py-2.5 text-[13px] text-white shadow-sm dark:bg-gray-100 dark:text-gray-900">
            <MarkdownContent content={content} className="text-white dark:text-gray-900" />
          </div>
        </div>
      </div>
    )
  }

  if (isSystem) {
    // 系统消息：居中，带边框
    return (
      <div className="group relative flex justify-center">
        <div className="flex max-w-[80%] flex-col items-center gap-1">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
            <MarkdownContent content={content} className="text-amber-900 dark:text-amber-100" />
          </div>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {date.toLocaleTimeString()}
          </span>
        </div>
      </div>
    )
  }

  // Assistant消息：左对齐，无气泡背景
  return (
    <div className="group relative">
      <div className="flex flex-col gap-1">
        {/* 时间戳 */}
        <div className="flex items-center gap-2 px-1">
          <span className="text-xs font-medium text-gray-900 dark:text-gray-100">Assistant</span>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            {date.toLocaleTimeString()}
          </span>
        </div>

        {/* 消息内容 - 无气泡背景 */}
        <div className="text-[13px] text-gray-900 dark:text-gray-100">
          <div className="leading-relaxed">
            <MarkdownContent content={content} className="text-gray-900 dark:text-gray-100" />
            {isStreaming && (
              <span className="ml-1 inline-block h-4 w-0.5 animate-pulse bg-gray-900 dark:bg-gray-100" />
            )}
          </div>

          {/* Additional Content */}
          {children && <div className="mt-3">{children}</div>}
        </div>
      </div>
    </div>
  )
}

interface ChatInputProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  placeholder?: string
  disabled?: boolean
  isLoading?: boolean
  hint?: string
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  placeholder = '发送消息...',
  disabled = false,
  isLoading = false,
  hint,
}: ChatInputProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className="border-t border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-950">
      <div className="mx-auto max-w-4xl px-6 py-4">
        <div className="flex items-stretch gap-2">
          <textarea
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled || isLoading}
            rows={1}
            className={cn(
              'flex-1 resize-none rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm',
              'placeholder:text-gray-400',
              'focus:border-gray-400 focus:ring-1 focus:ring-gray-400 focus:outline-none',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'transition-colors',
              'dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500',
              'dark:focus:border-gray-600 dark:focus:ring-gray-600'
            )}
            style={{ minHeight: '48px', maxHeight: '200px' }}
          />
          <button
            onClick={onSubmit}
            disabled={!value.trim() || disabled || isLoading}
            className={cn(
              'flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg',
              'bg-gray-900 text-white',
              'hover:bg-gray-800',
              'disabled:cursor-not-allowed disabled:opacity-50',
              'transition-colors',
              'dark:bg-gray-100 dark:text-gray-900 dark:hover:bg-gray-200'
            )}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </button>
        </div>
        {hint && <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">{hint}</p>}
      </div>
    </div>
  )
}

interface StatusBadgeProps {
  label: string
  value: string | number
  variant?: 'default' | 'success' | 'warning'
  isAnimated?: boolean
}

export function StatusBadge({
  label,
  value,
  variant = 'default',
  isAnimated = false,
}: StatusBadgeProps) {
  const variants = {
    default: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    success: 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300',
    warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  }

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium',
        variants[variant]
      )}
    >
      {variant === 'success' && isAnimated && (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75 dark:bg-green-500"></span>
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500 dark:bg-green-400"></span>
        </span>
      )}
      <span className="text-gray-600 dark:text-gray-400">{label}:</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}

interface EmptyStateProps {
  icon?: ReactNode
  title: string
  description: string
}

export function EmptyState({ icon, title, description }: EmptyStateProps) {
  return (
    <div className="text-center">
      {icon && <div className="mb-4">{icon}</div>}
      <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{title}</h2>
      <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{description}</p>
    </div>
  )
}
