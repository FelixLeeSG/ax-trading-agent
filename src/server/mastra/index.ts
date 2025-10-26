import { Mastra } from '@mastra/core';
import { LibSQLStore } from '@mastra/libsql';
import { chatAgent, tradingAgent } from './agents';

export class MastraService {
  private static instance: Mastra;

  private static _initialize() {
    // 使用与项目相同的 local.db，实现数据库统一管理
    const dbUrl = process.env.TURSO_CONNECTION_URL || 'file:local.db';
    const dbToken = process.env.TURSO_AUTH_TOKEN;

    const storage = new LibSQLStore({
      url: dbUrl,
      ...(dbToken && { authToken: dbToken }),
    });

    MastraService.instance = new Mastra({
      agents: { chatAgent, tradingAgent },
      storage, // 为所有 agents 配置存储
    });
  }

  static _getInstance(): Mastra {
    if (!MastraService.instance) {
      MastraService._initialize();
    }
    return MastraService.instance;
  }
}

export const mastra = MastraService._getInstance();
