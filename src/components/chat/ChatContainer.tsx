'use client'

import { useEffect, useRef } from 'react'
import {
  MainContainer,
  ChatContainer as CSChatContainer,
  MessageList,
  Message,
  MessageInput,
  TypingIndicator,
  Avatar,
} from '@chatscope/chat-ui-kit-react'
import '@chatscope/chat-ui-kit-styles/dist/default/styles.min.css'
import { ChatMessage, ChatTheme, themes } from './types'
import { ToolCallCard } from './ToolCallCard'

interface ChatContainerProps {
  messages: ChatMessage[]
  onSendMessage: (message: string) => void
  isLoading?: boolean
  disabled?: boolean
  placeholder?: string
  theme?: keyof typeof themes
  showTypingIndicator?: boolean
  emptyStateContent?: React.ReactNode
}

export function ChatContainer({
  messages,
  onSendMessage,
  isLoading = false,
  disabled = false,
  placeholder = '输入消息...',
  theme = 'blue',
  showTypingIndicator = false,
  emptyStateContent,
}: ChatContainerProps) {
  const messageListRef = useRef<HTMLDivElement>(null)
  const currentTheme = themes[theme]

  useEffect(() => {
    // 自动滚动到底部
    if (messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight
    }
  }, [messages])

  const handleSend = (textContent: string) => {
    if (textContent.trim() && !disabled) {
      onSendMessage(textContent)
    }
  }

  const getAvatarName = (role: string) => {
    switch (role) {
      case 'user':
        return '👤'
      case 'assistant':
        return '🤖'
      case 'system':
        return '⚙️'
      default:
        return '💬'
    }
  }

  const getMessageDirection = (role: string) => {
    return role === 'user' ? 'outgoing' : 'incoming'
  }

  return (
    <div style={{ position: 'relative', height: '100vh' }}>
      <MainContainer>
        <CSChatContainer>
          <MessageList
            style={{
              backgroundColor: currentTheme.backgroundColor,
            }}
            typingIndicator={
              showTypingIndicator ? <TypingIndicator content="AI正在思考..." /> : undefined
            }
          >
            {messages.length === 0 && emptyStateContent ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  height: '100%',
                  padding: '2rem',
                }}
              >
                {emptyStateContent}
              </div>
            ) : (
              messages.map(msg => (
                <Message
                  key={msg.id}
                  model={{
                    message: msg.content,
                    sentTime: msg.timestamp.toISOString(),
                    sender: msg.role,
                    direction: getMessageDirection(msg.role),
                    position: 'single',
                  }}
                  style={{
                    marginBottom: '1rem',
                  }}
                >
                  <Avatar
                    name={getAvatarName(msg.role)}
                    style={{
                      fontSize: '1.5rem',
                      background: 'transparent',
                    }}
                  >
                    {getAvatarName(msg.role)}
                  </Avatar>
                  <Message.CustomContent>
                    <div
                      style={{
                        backgroundColor:
                          msg.role === 'user'
                            ? currentTheme.userMessageBg
                            : msg.role === 'system'
                              ? '#FEF3C7'
                              : currentTheme.assistantMessageBg,
                        color: msg.role === 'user' ? '#FFFFFF' : '#1F2937',
                        padding: '0.75rem 1rem',
                        borderRadius: '0.75rem',
                        maxWidth: '80%',
                        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
                        border:
                          msg.role !== 'user' ? `1px solid ${currentTheme.borderColor}` : 'none',
                      }}
                    >
                      {/* 消息内容 */}
                      <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                        {msg.content}
                        {msg.isStreaming && (
                          <span
                            style={{
                              display: 'inline-block',
                              width: '8px',
                              height: '16px',
                              marginLeft: '4px',
                              backgroundColor: currentTheme.primaryColor,
                              animation: 'pulse 1.5s cubic-bezier(0.4, 0, 0.6, 1) infinite',
                            }}
                          />
                        )}
                      </div>

                      {/* 时间戳 */}
                      <div
                        style={{
                          marginTop: '0.5rem',
                          fontSize: '0.75rem',
                          opacity: 0.7,
                        }}
                      >
                        {msg.timestamp.toLocaleTimeString()}
                      </div>

                      {/* 工具调用 */}
                      {msg.toolCalls && msg.toolCalls.length > 0 && (
                        <div
                          style={{
                            marginTop: '0.75rem',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                          }}
                        >
                          {msg.toolCalls.map(toolCall => (
                            <ToolCallCard key={toolCall.id} toolCall={toolCall} />
                          ))}
                        </div>
                      )}

                      {/* 元数据 */}
                      {msg.metadata && Object.keys(msg.metadata).length > 0 && (
                        <details style={{ marginTop: '0.5rem' }}>
                          <summary
                            style={{
                              cursor: 'pointer',
                              fontSize: '0.75rem',
                              opacity: 0.6,
                            }}
                          >
                            查看元数据
                          </summary>
                          <pre
                            style={{
                              marginTop: '0.5rem',
                              padding: '0.5rem',
                              backgroundColor: '#F3F4F6',
                              borderRadius: '0.375rem',
                              fontSize: '0.75rem',
                              overflow: 'auto',
                            }}
                          >
                            {JSON.stringify(msg.metadata, null, 2)}
                          </pre>
                        </details>
                      )}
                    </div>
                  </Message.CustomContent>
                </Message>
              ))
            )}
          </MessageList>
          <MessageInput
            placeholder={placeholder}
            onSend={handleSend}
            disabled={disabled || isLoading}
            attachButton={false}
            sendButton={true}
            style={{
              borderTop: `1px solid ${currentTheme.borderColor}`,
            }}
          />
        </CSChatContainer>
      </MainContainer>

      <style jsx global>{`
        @keyframes pulse {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }
      `}</style>
    </div>
  )
}
