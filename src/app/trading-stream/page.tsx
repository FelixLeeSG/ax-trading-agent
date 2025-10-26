'use client';

import { useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { trpc } from '@/trpc/react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
  isStreaming?: boolean;
}

// 独立的订阅组件 - 每次新消息都会重新挂载
function StreamSubscriber({
  input,
  messageId,
  onChunk,
  onDone,
  onError,
}: {
  input: { message: string; sessionId: string };
  messageId: string;
  onChunk: (messageId: string, content: string) => void;
  onDone: (messageId: string) => void;
  onError: (messageId: string, error: unknown) => void;
}) {
  trpc.tradingChat.streamMessage.useSubscription(input, {
    onStarted: () => {
      console.log('🚀 Subscription started for message:', messageId);
    },
    onData: data => {
      console.log('📥 Received data:', data);

      if (data.type === 'chunk') {
        onChunk(messageId, data.content);
      } else if (data.type === 'done') {
        onDone(messageId);
      }
    },
    onError: error => {
      console.error('❌ Subscription error:', error);
      onError(messageId, error);
    },
  });

  return null;
}

export default function TradingStreamPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [sessionId, setSessionId] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeSubscription, setActiveSubscription] = useState<{
    input: { message: string; sessionId: string };
    messageId: string;
  } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 初始化 sessionId：从 URL 获取或自动生成
  useEffect(() => {
    const urlSessionId = searchParams.get('sessionId');
    let activeSessionId = urlSessionId || '';

    if (!activeSessionId) {
      // 生成新的 sessionId 并更新 URL
      activeSessionId = crypto.randomUUID();
      router.push(`/trading-stream?sessionId=${activeSessionId}`);
    }

    setSessionId(activeSessionId);
  }, [searchParams, router]);

  const handleChunk = (messageId: string, content: string) => {
    console.log('📝 Handling chunk for:', messageId, content);
    setMessages(prev =>
      prev.map(msg => (msg.id === messageId ? { ...msg, content: msg.content + content } : msg))
    );
  };

  const handleDone = (messageId: string) => {
    console.log('✅ Stream done for:', messageId);
    setMessages(prev =>
      prev.map(msg => (msg.id === messageId ? { ...msg, isStreaming: false } : msg))
    );
    setIsStreaming(false);
    setActiveSubscription(null);
  };

  const handleError = (messageId: string, error: unknown) => {
    console.error('❌ Error for:', messageId, error);
    setMessages(prev =>
      prev.map(msg =>
        msg.id === messageId
          ? {
              ...msg,
              content: '抱歉，发生了错误，请重试。',
              isStreaming: false,
            }
          : msg
      )
    );
    setIsStreaming(false);
    setActiveSubscription(null);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputValue.trim() || isStreaming) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: inputValue,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const currentInput = inputValue;
    setInputValue('');
    setIsStreaming(true);

    // 创建一个空的助手消息
    const assistantMessageId = crypto.randomUUID();

    const assistantMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      isStreaming: true,
    };

    setMessages(prev => [...prev, assistantMessage]);

    // 触发 tRPC subscription - 使用独立组件
    setActiveSubscription({
      input: {
        message: currentInput,
        sessionId,
      },
      messageId: assistantMessageId,
    });
  };

  return (
    <div className="flex h-screen flex-col bg-gradient-to-br from-orange-50 to-amber-50">
      {/* 独立的订阅组件，每次都会重新挂载 */}
      {activeSubscription && (
        <StreamSubscriber
          key={activeSubscription.messageId}
          input={activeSubscription.input}
          messageId={activeSubscription.messageId}
          onChunk={handleChunk}
          onDone={handleDone}
          onError={handleError}
        />
      )}

      {/* Header */}
      <header className="border-b border-orange-200 bg-white px-6 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-orange-800">流式交易助手 ⚡💰</h1>
            <p className="text-sm text-orange-600">
              实时流式响应 - 由 Mastra AI Trading Agent 驱动
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/trading"
              className="rounded-lg bg-gray-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-gray-600"
            >
              ← 普通版本
            </Link>
            <Link
              href="/chat-stream"
              className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-600"
            >
              💬 聊天助手
            </Link>
          </div>
        </div>
      </header>

      {/* Info Bar */}
      <div className="border-b border-orange-200 bg-orange-100 px-6 py-3">
        <p className="text-sm text-orange-700">
          💡 提示：此版本使用流式响应，你可以实时看到 AI 的思考过程
        </p>
        {sessionId && (
          <p className="mt-1 text-xs text-orange-600">
            会话 ID: <code className="rounded bg-white px-2 py-1">{sessionId}</code>
          </p>
        )}
      </div>

      {/* Messages Container */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <div className="text-center">
              <div className="mb-4 text-6xl">📊</div>
              <h2 className="mb-2 text-xl font-semibold text-orange-700">开始流式交易对话</h2>
              <p className="max-w-md text-orange-600">
                向 AI 交易助手发送指令，实时观看流式响应和交易执行过程
              </p>
            </div>
          </div>
        ) : (
          messages.map(message => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[70%] rounded-lg px-4 py-3 ${
                  message.role === 'user'
                    ? 'bg-orange-500 text-white'
                    : 'border border-orange-200 bg-white text-gray-800'
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="text-sm">{message.role === 'user' ? '👤' : '🤖'}</div>
                  <div className="flex-1">
                    <p className="wrap-break-word whitespace-pre-wrap">
                      {message.content}
                      {message.isStreaming && (
                        <span className="ml-1 inline-block h-4 w-2 animate-pulse bg-orange-400"></span>
                      )}
                    </p>
                    {!message.isStreaming && message.content && (
                      <p
                        className={`mt-1 text-xs ${
                          message.role === 'user' ? 'text-orange-100' : 'text-gray-400'
                        }`}
                      >
                        {new Date(message.timestamp).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <div className="border-t border-orange-200 bg-white px-6 py-4 shadow-lg">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={e => setInputValue(e.target.value)}
            placeholder="输入交易命令或查询..."
            disabled={isStreaming}
            className="flex-1 rounded-lg border border-orange-300 px-4 py-3 focus:border-transparent focus:ring-2 focus:ring-orange-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isStreaming}
            className="rounded-lg bg-orange-500 px-6 py-3 font-medium text-white transition-colors hover:bg-orange-600 disabled:cursor-not-allowed disabled:bg-gray-300"
          >
            {isStreaming ? '处理中...' : '发送'}
          </button>
        </form>
      </div>
    </div>
  );
}
