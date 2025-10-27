'use client'

import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import rehypeRaw from 'rehype-raw'

interface MarkdownContentProps {
  content: string
  className?: string
}

/**
 * 富文本消息渲染组件
 * 支持 Markdown、代码高亮、表格、任务列表等
 */
export const MarkdownContent: React.FC<MarkdownContentProps> = ({ content, className = '' }) => {
  return (
    <div className={`markdown-content ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight, rehypeRaw]}
        components={{
          // 自定义代码块渲染
          code(props) {
            const { node, className, children, ...rest } = props
            const match = /language-(\w+)/.exec(className || '')
            const inline = !match
            return !inline ? (
              <div className="group relative my-2 first:mt-0 last:mb-0">
                <div className="absolute top-2 right-2 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(String(children).replace(/\n$/, ''))
                    }}
                    className="rounded bg-gray-700 px-2 py-1 text-xs text-white transition-colors hover:bg-gray-600"
                  >
                    复制
                  </button>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-gray-700 bg-gray-900 p-3">
                  <code className={className} {...rest}>
                    {children}
                  </code>
                </pre>
                {match && <div className="mt-1 text-xs text-gray-400">{match[1]}</div>}
              </div>
            ) : (
              <code
                className="rounded bg-gray-800 px-1.5 py-0.5 font-mono text-sm text-pink-400"
                {...rest}
              >
                {children}
              </code>
            )
          },
          // 自定义链接渲染
          a(props) {
            const { node, children, href, ...rest } = props
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 underline decoration-blue-400/50 transition-colors hover:text-blue-300 hover:decoration-blue-300"
                {...rest}
              >
                {children}
              </a>
            )
          },
          // 自定义标题渲染
          h1(props) {
            const { node, children, ...rest } = props
            return (
              <h1 className="mt-3 mb-2 border-b border-gray-700 pb-1.5 text-2xl font-bold first:mt-0" {...rest}>
                {children}
              </h1>
            )
          },
          h2(props) {
            const { node, children, ...rest } = props
            return (
              <h2 className="mt-3 mb-2 border-b border-gray-800 pb-1.5 text-xl font-bold first:mt-0" {...rest}>
                {children}
              </h2>
            )
          },
          h3(props) {
            const { node, children, ...rest } = props
            return (
              <h3 className="mt-2 mb-1.5 text-lg font-bold first:mt-0" {...rest}>
                {children}
              </h3>
            )
          },
          h4(props) {
            const { node, children, ...rest } = props
            return (
              <h4 className="mt-2 mb-1.5 text-base font-semibold first:mt-0" {...rest}>
                {children}
              </h4>
            )
          },
          // 自定义列表渲染
          ul(props) {
            const { node, children, ...rest } = props
            return (
              <ul className="my-1.5 ml-4 list-inside list-disc space-y-0.5 first:mt-0 last:mb-0" {...rest}>
                {children}
              </ul>
            )
          },
          ol(props) {
            const { node, children, ...rest } = props
            return (
              <ol className="my-1.5 ml-4 list-inside list-decimal space-y-0.5 first:mt-0 last:mb-0" {...rest}>
                {children}
              </ol>
            )
          },
          li(props) {
            const { node, children, ...rest } = props
            return (
              <li className="leading-relaxed" {...rest}>
                {children}
              </li>
            )
          },
          // 自定义引用块渲染
          blockquote(props) {
            const { node, children, ...rest } = props
            return (
              <blockquote
                className="my-2 border-l-4 border-blue-500 bg-blue-500/10 py-1.5 pl-3 italic first:mt-0 last:mb-0"
                {...rest}
              >
                {children}
              </blockquote>
            )
          },
          // 自定义表格渲染
          table(props) {
            const { node, children, ...rest } = props
            return (
              <div className="my-2 overflow-x-auto first:mt-0 last:mb-0">
                <table
                  className="min-w-full divide-y divide-gray-700 rounded-lg border border-gray-700"
                  {...rest}
                >
                  {children}
                </table>
              </div>
            )
          },
          thead(props) {
            const { node, children, ...rest } = props
            return (
              <thead className="bg-gray-800" {...rest}>
                {children}
              </thead>
            )
          },
          tbody(props) {
            const { node, children, ...rest } = props
            return (
              <tbody className="divide-y divide-gray-700 bg-gray-900/50" {...rest}>
                {children}
              </tbody>
            )
          },
          tr(props) {
            const { node, children, ...rest } = props
            return (
              <tr className="transition-colors hover:bg-gray-800/50" {...rest}>
                {children}
              </tr>
            )
          },
          th(props) {
            const { node, children, ...rest } = props
            return (
              <th
                className="px-3 py-2 text-left text-xs font-semibold tracking-wider uppercase"
                {...rest}
              >
                {children}
              </th>
            )
          },
          td(props) {
            const { node, children, ...rest } = props
            return (
              <td className="px-3 py-2 text-sm" {...rest}>
                {children}
              </td>
            )
          },
          // 自定义段落渲染
          p(props) {
            const { node, children, ...rest } = props
            return (
              <p className="my-1 leading-relaxed first:mt-0 last:mb-0" {...rest}>
                {children}
              </p>
            )
          },
          // 自定义分隔线渲染
          hr(props) {
            const { node, ...rest } = props
            return <hr className="my-3 border-gray-700" {...rest} />
          },
          // 自定义图片渲染
          img(props) {
            const { node, alt, src, ...rest } = props
            return (
              <img
                alt={alt}
                src={src}
                className="my-2 h-auto max-w-full rounded-lg border border-gray-700 first:mt-0 last:mb-0"
                {...rest}
              />
            )
          },
          // 自定义任务列表渲染
          input(props) {
            const { node, type, checked, ...rest } = props
            if (type === 'checkbox') {
              return (
                <input
                  type="checkbox"
                  checked={checked}
                  disabled
                  className="mr-2 accent-blue-500"
                  {...rest}
                />
              )
            }
            return <input type={type} {...rest} />
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
