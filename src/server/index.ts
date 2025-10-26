import { MastraService } from './mastra';
import { initializeDatabase } from './db';

export async function server() {
  // Initialize database
  try {
    await initializeDatabase();
  } catch (error) {
    console.error('Failed to initialize database:', error);
  }

  // Initialize Mastra
  MastraService._getInstance();
}
