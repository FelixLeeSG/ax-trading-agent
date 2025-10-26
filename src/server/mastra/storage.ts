import { db } from '../db';
import { v4 as uuidv4 } from 'uuid';

/**
 * Mastra SQLite Storage Adapter
 * 为 Mastra 提供持久化存储支持，包括对话历史和执行日志
 */

export interface ConversationMessage {
  id: string;
  agentId: string;
  sessionId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

export interface ExecutionLog {
  id: string;
  agentId: string;
  sessionId: string;
  toolId?: string;
  executionStatus: 'pending' | 'success' | 'error';
  input?: Record<string, any>;
  output?: Record<string, any>;
  error?: string;
  duration: number; // milliseconds
  createdAt: Date;
}

export interface AgentSession {
  id: string;
  agentId: string;
  userId?: string;
  status: 'active' | 'closed';
  metadata?: Record<string, any>;
  createdAt: Date;
  closedAt?: Date;
}

/**
 * 初始化 Mastra 存储表
 */
export async function initializeMastraStorage() {
  try {
    // 创建对话消息表
    await db.execute(`
      CREATE TABLE IF NOT EXISTS mastra_conversations (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        metadata TEXT,
        created_at DATETIME NOT NULL,
        FOREIGN KEY (session_id) REFERENCES mastra_sessions(id)
      )
    `);

    // 创建执行日志表
    await db.execute(`
      CREATE TABLE IF NOT EXISTS mastra_executions (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        tool_id TEXT,
        execution_status TEXT NOT NULL CHECK (execution_status IN ('pending', 'success', 'error')),
        input TEXT,
        output TEXT,
        error TEXT,
        duration INTEGER NOT NULL,
        created_at DATETIME NOT NULL,
        FOREIGN KEY (session_id) REFERENCES mastra_sessions(id)
      )
    `);

    // 创建会话表
    await db.execute(`
      CREATE TABLE IF NOT EXISTS mastra_sessions (
        id TEXT PRIMARY KEY,
        agent_id TEXT NOT NULL,
        user_id TEXT,
        status TEXT NOT NULL CHECK (status IN ('active', 'closed')),
        metadata TEXT,
        created_at DATETIME NOT NULL,
        closed_at DATETIME
      )
    `);

    // 创建索引以提高查询性能
    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_conv_session ON mastra_conversations(session_id)
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_conv_agent ON mastra_conversations(agent_id)
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_conv_created ON mastra_conversations(created_at)
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_exec_session ON mastra_executions(session_id)
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_exec_agent ON mastra_executions(agent_id)
    `);

    await db.execute(`
      CREATE INDEX IF NOT EXISTS idx_mastra_session_agent ON mastra_sessions(agent_id)
    `);

    console.log('✅ Mastra storage tables initialized successfully');
  } catch (error) {
    console.error('❌ Failed to initialize Mastra storage:', error);
    throw error;
  }
}

/**
 * 存储对话消息
 */
export async function saveConversationMessage(
  message: Omit<ConversationMessage, 'id' | 'createdAt'>
) {
  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    await db.execute({
      sql: `
        INSERT INTO mastra_conversations
        (id, agent_id, session_id, role, content, metadata, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        message.agentId,
        message.sessionId,
        message.role,
        message.content,
        message.metadata ? JSON.stringify(message.metadata) : null,
        now,
      ],
    });

    return { id, ...message, createdAt: new Date(now) };
  } catch (error) {
    console.error('Failed to save conversation message:', error);
    throw error;
  }
}

/**
 * 获取会话的所有对话消息
 */
export async function getConversationHistory(sessionId: string) {
  try {
    const result = await db.execute({
      sql: `
        SELECT * FROM mastra_conversations
        WHERE session_id = ?
        ORDER BY created_at ASC
      `,
      args: [sessionId],
    });

    return result.rows.map(row => ({
      id: row.id,
      agentId: row.agent_id,
      sessionId: row.session_id,
      role: row.role,
      content: row.content,
      metadata: row.metadata ? JSON.parse(row.metadata as string) : undefined,
      createdAt: new Date(row.created_at as string),
    })) as ConversationMessage[];
  } catch (error) {
    console.error('Failed to get conversation history:', error);
    throw error;
  }
}

/**
 * 记录执行日志
 */
export async function logExecution(execution: Omit<ExecutionLog, 'id' | 'createdAt'>) {
  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    await db.execute({
      sql: `
        INSERT INTO mastra_executions
        (id, agent_id, session_id, tool_id, execution_status, input, output, error, duration, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        execution.agentId,
        execution.sessionId,
        execution.toolId || null,
        execution.executionStatus,
        execution.input ? JSON.stringify(execution.input) : null,
        execution.output ? JSON.stringify(execution.output) : null,
        execution.error || null,
        execution.duration,
        now,
      ],
    });

    return { id, ...execution, createdAt: new Date(now) };
  } catch (error) {
    console.error('Failed to log execution:', error);
    throw error;
  }
}

/**
 * 获取会话的执行日志
 */
export async function getExecutionLogs(sessionId: string) {
  try {
    const result = await db.execute({
      sql: `
        SELECT * FROM mastra_executions
        WHERE session_id = ?
        ORDER BY created_at DESC
      `,
      args: [sessionId],
    });

    return result.rows.map(row => ({
      id: row.id,
      agentId: row.agent_id,
      sessionId: row.session_id,
      toolId: row.tool_id,
      executionStatus: row.execution_status,
      input: row.input ? JSON.parse(row.input as string) : undefined,
      output: row.output ? JSON.parse(row.output as string) : undefined,
      error: row.error,
      duration: row.duration,
      createdAt: new Date(row.created_at as string),
    })) as ExecutionLog[];
  } catch (error) {
    console.error('Failed to get execution logs:', error);
    throw error;
  }
}

/**
 * 创建新的会话
 */
export async function createSession(
  agentId: string,
  userId?: string,
  metadata?: Record<string, any>
) {
  const id = uuidv4();
  const now = new Date().toISOString();

  try {
    await db.execute({
      sql: `
        INSERT INTO mastra_sessions
        (id, agent_id, user_id, status, metadata, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [
        id,
        agentId,
        userId || null,
        'active',
        metadata ? JSON.stringify(metadata) : null,
        now,
      ],
    });

    return { id, agentId, userId, status: 'active', metadata, createdAt: new Date(now) };
  } catch (error) {
    console.error('Failed to create session:', error);
    throw error;
  }
}

/**
 * 关闭会话
 */
export async function closeSession(sessionId: string) {
  const now = new Date().toISOString();

  try {
    await db.execute({
      sql: `
        UPDATE mastra_sessions
        SET status = ?, closed_at = ?
        WHERE id = ?
      `,
      args: ['closed', now, sessionId],
    });

    return { sessionId, status: 'closed', closedAt: new Date(now) };
  } catch (error) {
    console.error('Failed to close session:', error);
    throw error;
  }
}

/**
 * 获取会话信息
 */
export async function getSession(sessionId: string) {
  try {
    const result = await db.execute({
      sql: `SELECT * FROM mastra_sessions WHERE id = ?`,
      args: [sessionId],
    });

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0];
    return {
      id: row.id,
      agentId: row.agent_id,
      userId: row.user_id,
      status: row.status,
      metadata: row.metadata ? JSON.parse(row.metadata as string) : undefined,
      createdAt: new Date(row.created_at as string),
      closedAt: row.closed_at ? new Date(row.closed_at as string) : undefined,
    } as AgentSession;
  } catch (error) {
    console.error('Failed to get session:', error);
    throw error;
  }
}

/**
 * 获取代理的所有活跃会话
 */
export async function getAgentSessions(agentId: string, status: 'active' | 'closed' = 'active') {
  try {
    const result = await db.execute({
      sql: `
        SELECT * FROM mastra_sessions
        WHERE agent_id = ? AND status = ?
        ORDER BY created_at DESC
      `,
      args: [agentId, status],
    });

    return result.rows.map(row => ({
      id: row.id,
      agentId: row.agent_id,
      userId: row.user_id,
      status: row.status,
      metadata: row.metadata ? JSON.parse(row.metadata as string) : undefined,
      createdAt: new Date(row.created_at as string),
      closedAt: row.closed_at ? new Date(row.closed_at as string) : undefined,
    })) as AgentSession[];
  } catch (error) {
    console.error('Failed to get agent sessions:', error);
    throw error;
  }
}
