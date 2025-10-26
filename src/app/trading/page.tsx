"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { trpc } from "@/trpc/react";
import Link from "next/link";

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
}

export default function TradingPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [sessionId, setSessionId] = useState<string>("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 初始化 sessionId：从 URL 获取或自动生成
  useEffect(() => {
    const urlSessionId = searchParams.get("sessionId");
    let activeSessionId = urlSessionId || "";

    if (!activeSessionId) {
      // 生成新的 sessionId 并更新 URL
      activeSessionId = crypto.randomUUID();
      router.push(`/trading?sessionId=${activeSessionId}`);
    }

    setSessionId(activeSessionId);
  }, [searchParams, router]);

  const sendMessageMutation = trpc.tradingChat.sendMessage.useMutation({
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.message,
          timestamp: new Date(data.timestamp),
        },
      ]);
    },
    onError: (error) => {
      console.error("发送消息失败:", error);
      alert("发送消息失败，请重试");
    },
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!inputValue.trim()) return;

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: inputValue,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");

    sendMessageMutation.mutate({
      message: inputValue,
      sessionId,
    });
  };

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-orange-50 to-amber-50">
      {/* Header */}
      <header className="bg-white border-b border-orange-200 px-6 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-orange-800">交易助手 💰</h1>
            <p className="text-sm text-orange-600">
              通过自然语言与 AI Trading Agent 交互
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/trading-stream"
              className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 transition-colors text-sm font-medium"
            >
              ⚡ 流式版本
            </Link>
            <Link
              href="/chat"
              className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors text-sm font-medium"
            >
              💬 聊天助手
            </Link>
          </div>
        </div>
      </header>

      {/* Info Bar */}
      <div className="bg-orange-100 border-b border-orange-200 px-6 py-3">
        <p className="text-sm text-orange-700">
          💡 提示：你可以说诸如 "开一个 BTC 的 5 倍杠杆多头，金额 100 USDT" 或 "查看我的投资组合" 这样的命令
        </p>
        <p className="text-xs text-orange-600 mt-1">
          🔐 会话 ID: <code className="bg-white px-2 py-1 rounded">{sessionId}</code>
        </p>
      </div>

      {/* Messages Container */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="text-6xl mb-4">📊</div>
              <h2 className="text-xl font-semibold text-orange-700 mb-2">
                开始交易对话
              </h2>
              <p className="text-orange-600 max-w-md">
                向 AI 交易助手发送自然语言指令，它会帮你执行交易操作、查询账户信息等
              </p>
            </div>
          </div>
        ) : (
          messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[70%] rounded-lg px-4 py-3 ${
                  message.role === "user"
                    ? "bg-orange-500 text-white"
                    : "bg-white text-gray-800 border border-orange-200"
                }`}
              >
                <div className="flex items-start gap-2">
                  <div className="text-sm">
                    {message.role === "user" ? "👤" : "🤖"}
                  </div>
                  <div className="flex-1">
                    <p className="whitespace-pre-wrap wrap-break-word">
                      {message.content}
                    </p>
                    <p
                      className={`text-xs mt-1 ${
                        message.role === "user"
                          ? "text-orange-100"
                          : "text-gray-400"
                      }`}
                    >
                      {new Date(message.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))
        )}

        {sendMessageMutation.isPending && (
          <div className="flex justify-start">
            <div className="max-w-[70%] rounded-lg px-4 py-3 bg-white border border-orange-200">
              <div className="flex items-center gap-2">
                <div className="text-sm">🤖</div>
                <div className="flex gap-1">
                  <div className="w-2 h-2 bg-orange-400 rounded-full animate-bounce"></div>
                  <div
                    className="w-2 h-2 bg-orange-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0.1s" }}
                  ></div>
                  <div
                    className="w-2 h-2 bg-orange-400 rounded-full animate-bounce"
                    style={{ animationDelay: "0.2s" }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Form */}
      <div className="bg-white border-t border-orange-200 px-6 py-4 shadow-lg">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="输入交易命令或查询..."
            disabled={sendMessageMutation.isPending}
            className="flex-1 px-4 py-3 border border-orange-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent disabled:bg-gray-100 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || sendMessageMutation.isPending}
            className="px-6 py-3 bg-orange-500 text-white rounded-lg hover:bg-orange-600 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors font-medium"
          >
            {sendMessageMutation.isPending ? "处理中..." : "发送"}
          </button>
        </form>
      </div>
    </div>
  );
}
