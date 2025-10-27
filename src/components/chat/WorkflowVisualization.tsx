'use client'

import React from 'react'
import { CheckCircle2, XCircle, Clock, ChevronDown, ChevronRight } from 'lucide-react'

interface ToolCall {
  id: string
  toolId: string
  input: Record<string, unknown>
  output?: Record<string, unknown>
  error?: string
  duration?: number
  timestamp: Date
  metadata?: {
    summary?: string
    strategyId?: string
    symbol?: string
    amount?: number
    price?: number
    status?: string
    [key: string]: unknown
  }
}

interface WorkflowStep {
  id: string
  toolId: string
  status: 'success' | 'error' | 'running'
  duration?: number
  summary?: string
  input: Record<string, unknown>
  output?: Record<string, unknown>
  error?: string
  metadata?: ToolCall['metadata']
}

interface WorkflowVisualizationProps {
  toolCalls: ToolCall[]
  isStreaming?: boolean
}

export function WorkflowVisualization({ toolCalls, isStreaming }: WorkflowVisualizationProps) {
  const [expandedSteps, setExpandedSteps] = React.useState<Set<string>>(new Set())

  const toggleStep = (stepId: string) => {
    setExpandedSteps(prev => {
      const newSet = new Set(prev)
      if (newSet.has(stepId)) {
        newSet.delete(stepId)
      } else {
        newSet.add(stepId)
      }
      return newSet
    })
  }

  const steps: WorkflowStep[] = toolCalls.map(tc => ({
    id: tc.id,
    toolId: tc.toolId,
    status: tc.error ? 'error' : 'success',
    duration: tc.duration,
    summary: tc.metadata?.summary,
    input: tc.input,
    output: tc.output,
    error: tc.error,
    metadata: tc.metadata,
  }))

  if (steps.length === 0 && !isStreaming) {
    return null
  }

  return (
    <div className="my-4 rounded-lg border border-blue-200 bg-blue-50 p-4 dark:border-blue-800 dark:bg-blue-950">
      <div className="mb-3 flex items-center gap-2">
        <div className="rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white">
          工作流执行
        </div>
        <span className="text-sm text-gray-600 dark:text-gray-400">
          {steps.length} 个步骤 {isStreaming && '(执行中...)'}
        </span>
      </div>

      <div className="space-y-2">
        {steps.map((step, index) => {
          const isExpanded = expandedSteps.has(step.id)
          const isSuccess = step.status === 'success'
          const isError = step.status === 'error'

          return (
            <div
              key={step.id}
              className={`rounded-lg border p-3 transition-colors ${
                isError
                  ? 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950'
                  : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900'
              }`}
            >
              {/* 步骤头部 */}
              <div
                className="flex cursor-pointer items-start gap-2"
                onClick={() => toggleStep(step.id)}
              >
                {/* 步骤编号和状态图标 */}
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                    {index + 1}
                  </div>
                  {isSuccess && (
                    <CheckCircle2 className="h-5 w-5 flex-shrink-0 text-green-600 dark:text-green-400" />
                  )}
                  {isError && (
                    <XCircle className="h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400" />
                  )}
                </div>

                {/* 步骤信息 */}
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="font-medium text-gray-900 dark:text-gray-100">
                        {step.summary || step.toolId}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                        <span className="rounded bg-gray-100 px-2 py-0.5 font-mono dark:bg-gray-800">
                          {step.toolId}
                        </span>
                        {step.duration && (
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {step.duration}ms
                          </span>
                        )}
                        {step.metadata?.symbol && (
                          <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                            {step.metadata.symbol}
                          </span>
                        )}
                        {step.metadata?.amount && (
                          <span className="text-gray-700 dark:text-gray-300">
                            ${step.metadata.amount}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 展开/收起图标 */}
                    <div className="mt-1">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-gray-500" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-gray-500" />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 展开的详细信息 */}
              {isExpanded && (
                <div className="mt-3 space-y-2 border-t border-gray-200 pt-3 dark:border-gray-700">
                  {/* 输入 */}
                  {Object.keys(step.input).length > 0 && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
                        输入参数:
                      </div>
                      <pre className="overflow-auto rounded bg-gray-100 p-2 text-xs dark:bg-gray-800 dark:text-gray-300">
                        {JSON.stringify(step.input, null, 2)}
                      </pre>
                    </div>
                  )}

                  {/* 输出 */}
                  {step.output && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
                        输出结果:
                      </div>
                      <pre className="overflow-auto rounded bg-gray-100 p-2 text-xs dark:bg-gray-800 dark:text-gray-300">
                        {JSON.stringify(step.output, null, 2)}
                      </pre>
                    </div>
                  )}

                  {/* 错误信息 */}
                  {step.error && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-red-700 dark:text-red-400">
                        错误信息:
                      </div>
                      <div className="rounded bg-red-100 p-2 text-xs text-red-800 dark:bg-red-900 dark:text-red-200">
                        {step.error}
                      </div>
                    </div>
                  )}

                  {/* 元数据 */}
                  {step.metadata && Object.keys(step.metadata).length > 0 && (
                    <div>
                      <div className="mb-1 text-xs font-semibold text-gray-700 dark:text-gray-300">
                        元数据:
                      </div>
                      <pre className="overflow-auto rounded bg-gray-100 p-2 text-xs dark:bg-gray-800 dark:text-gray-300">
                        {JSON.stringify(step.metadata, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}

        {/* 执行中提示 */}
        {isStreaming && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-100 p-3 dark:border-blue-700 dark:bg-blue-900">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent dark:border-blue-400"></div>
            <span className="text-sm text-blue-700 dark:text-blue-300">
              Agent 正在执行更多操作...
            </span>
          </div>
        )}
      </div>

      {/* 执行摘要 */}
      {steps.length > 0 && !isStreaming && (
        <div className="mt-3 border-t border-blue-200 pt-3 text-xs text-gray-600 dark:border-blue-800 dark:text-gray-400">
          <div className="flex flex-wrap gap-3">
            <span>
              ✅ 成功: {steps.filter(s => s.status === 'success').length}
            </span>
            <span>
              ❌ 失败: {steps.filter(s => s.status === 'error').length}
            </span>
            <span>
              ⏱️ 总耗时:{' '}
              {steps.reduce((sum, s) => sum + (s.duration || 0), 0)}ms
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
