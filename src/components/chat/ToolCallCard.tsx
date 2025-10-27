'use client'

import { useState } from 'react'
import { ToolCall } from './types'
import { cn } from '@/lib/utils'

interface ToolCallCardProps {
  toolCall: ToolCall
}

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const hasError = !!toolCall.error
  const hasOutput = !!toolCall.output

  return (
    <div
      className={cn(
        'rounded-lg border p-2.5',
        hasError
          ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950'
          : hasOutput
            ? 'border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950'
            : 'border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-gray-900'
      )}
    >
      <div
        className="flex cursor-pointer items-center justify-between"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center gap-2">
          <span className="text-base">{hasError ? '⚠️' : '🔧'}</span>
          <span
            className={cn(
              'text-[13px] font-semibold',
              hasError ? 'text-red-800 dark:text-red-200' : 'text-gray-700 dark:text-gray-300'
            )}
          >
            {toolCall.toolId}
          </span>
          {hasError && (
            <span className="text-xs text-red-600 dark:text-red-400">(执行失败)</span>
          )}
          {!hasError && hasOutput && (
            <span className="text-xs text-green-600 dark:text-green-400">(已完成)</span>
          )}
          {toolCall.duration && (
            <span className="text-xs text-gray-500 dark:text-gray-400">
              ({toolCall.duration}ms)
            </span>
          )}
        </div>
        <svg
          className={cn(
            'h-5 w-5 text-gray-400 transition-transform dark:text-gray-500',
            isExpanded && 'rotate-180'
          )}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>

      {isExpanded && (
        <div className="mt-2.5 flex flex-col gap-2">
          {/* Input */}
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-600 dark:text-gray-400">
              📥 输入参数:
            </div>
            <pre className="max-h-60 overflow-auto rounded-md bg-white p-2 text-xs text-gray-700 dark:bg-gray-950 dark:text-gray-300">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>

          {/* Output */}
          {toolCall.output && (
            <div>
              <div className="mb-1 text-xs font-semibold text-green-600 dark:text-green-400">
                ✅ 输出结果:
              </div>
              <pre className="max-h-60 overflow-auto rounded-md bg-white p-2 text-xs text-gray-700 dark:bg-gray-950 dark:text-gray-300">
                {JSON.stringify(toolCall.output, null, 2)}
              </pre>
            </div>
          )}

          {/* Error */}
          {toolCall.error && (
            <div>
              <div className="mb-1 text-xs font-semibold text-red-600 dark:text-red-400">
                ❌ 错误:
              </div>
              <pre className="max-h-60 overflow-auto rounded-md bg-red-50 p-2 text-xs text-red-800 dark:bg-red-950 dark:text-red-200">
                {toolCall.error}
              </pre>
            </div>
          )}

          {/* Timestamp */}
          <div className="pt-1 text-xs text-gray-400 dark:text-gray-500">
            执行时间: {new Date(toolCall.timestamp).toLocaleString()}
          </div>
        </div>
      )}
    </div>
  )
}
