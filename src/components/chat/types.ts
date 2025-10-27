export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
  isStreaming?: boolean
  toolCalls?: ToolCall[]
  metadata?: Record<string, unknown>
}

export interface ToolCall {
  id: string
  toolId: string
  input: Record<string, unknown>
  output?: Record<string, unknown>
  error?: string
  duration?: number
  timestamp: Date
}

export interface ChatTheme {
  name: string
  primaryColor: string
  backgroundColor: string
  userMessageBg: string
  assistantMessageBg: string
  borderColor: string
  headerBg: string
}

export const themes: Record<string, ChatTheme> = {
  blue: {
    name: '蓝色',
    primaryColor: '#3B82F6',
    backgroundColor: '#F9FAFB',
    userMessageBg: '#3B82F6',
    assistantMessageBg: '#FFFFFF',
    borderColor: '#E5E7EB',
    headerBg: '#FFFFFF',
  },
  orange: {
    name: '橙色',
    primaryColor: '#F97316',
    backgroundColor: '#FFF7ED',
    userMessageBg: '#F97316',
    assistantMessageBg: '#FFFFFF',
    borderColor: '#FDBA74',
    headerBg: '#FFFFFF',
  },
  slate: {
    name: '深灰',
    primaryColor: '#0F172A',
    backgroundColor: '#F8FAFC',
    userMessageBg: '#3B82F6',
    assistantMessageBg: '#FFFFFF',
    borderColor: '#E2E8F0',
    headerBg: '#FFFFFF',
  },
}
