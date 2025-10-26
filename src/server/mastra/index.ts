import { Mastra } from "@mastra/core";

export class MastraService {
  private static instance: Mastra | null = null;

  static getInstance(): Mastra {
    if (!MastraService.instance) {
      MastraService.instance = new Mastra({});
    }
    return MastraService.instance;
  }

  static reset(): void {
    MastraService.instance = null;
  }
}

export const mastra = MastraService.getInstance();
