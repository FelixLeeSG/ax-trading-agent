'use client'

import { ReactNode } from 'react'

interface ModernChatContainerProps {
  children: ReactNode
  className?: string
}

export function ModernChatContainer({ children, className = '' }: ModernChatContainerProps) {
  return (
    <div className={`flex h-screen flex-col bg-gradient-to-br from-gray-50 via-white to-gray-50 ${className}`}>
      {children}
    </div>
  )
}

interface ChatHeaderProps {
  title: string
  subtitle?: string
  icon?: string
  actions?: ReactNode
  statusBar?: ReactNode
}

export function ChatHeader({ title, subtitle, icon, actions, statusBar }: ChatHeaderProps) {
  return (
    <header className="sticky top-0 z-10 backdrop-blur-xl bg-white/80 border-b border-gray-200/50 shadow-sm">
      <div className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {icon && <span className="text-3xl">{icon}</span>}
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">
                {title}
              </h1>
              {subtitle && <p className="text-sm text-gray-500 mt-0.5">{subtitle}</p>}
            </div>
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
}

export function MessageContainer({ children, emptyState, isEmpty }: MessageContainerProps) {
  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
      <div className="max-w-4xl mx-auto">
        {isEmpty && emptyState ? (
          <div className="flex h-full items-center justify-center min-h-[400px]">
            {emptyState}
          </div>
        ) : (
          <div className="space-y-6">{children}</div>
        )}
      </div>
    </div>
  )
}

interface MessageBubbleProps {
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  isStreaming?: boolean
  children?: ReactNode
  avatar?: string
}

export function MessageBubble({
  role,
  content,
  timestamp,
  isStreaming,
  children,
  avatar,
}: MessageBubbleProps) {
  const isUser = role === 'user'
  const isSystem = role === 'system'

  const defaultAvatar = isUser ? '👤' : isSystem ? '⚙️' : '🤖'
  const displayAvatar = avatar || defaultAvatar

  return (
    <div className={`flex gap-4 group ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div
        className={`flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-xl shadow-md ${
          isUser
            ? 'bg-gradient-to-br from-blue-500 to-blue-600'
            : isSystem
              ? 'bg-gradient-to-br from-amber-500 to-amber-600'
              : 'bg-gradient-to-br from-purple-500 to-indigo-600'
        }`}
      >
        {displayAvatar}
      </div>

      {/* Message Content */}
      <div className={`flex-1 min-w-0 ${isUser ? 'items-end' : 'items-start'} flex flex-col`}>
        {/* Sender Name & Time */}
        <div className={`flex items-center gap-2 mb-1 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
          <span className="text-xs font-semibold text-gray-700">
            {isUser ? 'You' : isSystem ? 'System' : 'AI Assistant'}
          </span>
          <span className="text-xs text-gray-400">{timestamp.toLocaleTimeString()}</span>
        </div>

        {/* Message Bubble */}
        <div
          className={`rounded-2xl px-4 py-3 max-w-[85%] shadow-sm ${
            isUser
              ? 'bg-gradient-to-br from-blue-500 to-blue-600 text-white rounded-tr-sm'
              : isSystem
                ? 'bg-gradient-to-br from-amber-50 to-amber-100 text-amber-900 border border-amber-200 rounded-tl-sm'
                : 'bg-white text-gray-800 border border-gray-200 rounded-tl-sm'
          }`}
        >
          <p className="whitespace-pre-wrap text-sm leading-relaxed">
            {content}
            {isStreaming && (
              <span className="ml-1 inline-block w-2 h-4 bg-current animate-pulse rounded-sm" />
            )}
          </p>

          {/* Additional Content (like tool calls, metadata) */}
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
  placeholder = '输入消息...',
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
    <div className="sticky bottom-0 bg-gradient-to-t from-white via-white to-transparent pt-4 pb-6 px-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex gap-3 items-end bg-white rounded-2xl shadow-lg border border-gray-200 p-2">
          <textarea
            value={value}
            onChange={e => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={disabled || isLoading}
            rows={1}
            className="flex-1 resize-none px-4 py-3 bg-transparent focus:outline-none text-gray-800 placeholder-gray-400 max-h-32"
            style={{ minHeight: '44px' }}
          />
          <button
            onClick={onSubmit}
            disabled={!value.trim() || disabled || isLoading}
            className="flex-shrink-0 w-10 h-10 rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 text-white flex items-center justify-center shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"
                />
              </svg>
            )}
          </button>
        </div>
        {hint && <p className="mt-2 text-xs text-gray-400 text-center">{hint}</p>}
      </div>
    </div>
  )
}

interface StatusBadgeProps {
  label: string
  value: string | number
  icon?: string
  variant?: 'default' | 'success' | 'warning' | 'info'
  isAnimated?: boolean
}

export function StatusBadge({
  label,
  value,
  icon,
  variant = 'default',
  isAnimated = false,
}: StatusBadgeProps) {
  const variants = {
    default: 'bg-gray-100 text-gray-700',
    success: 'bg-green-100 text-green-700',
    warning: 'bg-amber-100 text-amber-700',
    info: 'bg-blue-100 text-blue-700',
  }

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${variants[variant]}`}
    >
      {icon && <span className={isAnimated ? 'animate-pulse' : ''}>{icon}</span>}
      <span className="text-gray-600">{label}:</span>
      <span className="font-semibold">{value}</span>
    </div>
  )
}
