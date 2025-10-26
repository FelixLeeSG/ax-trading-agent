import { Mastra } from "@mastra/core";
import { chatAgent } from "./agents";

export class MastraService {
  private static instance: Mastra;

  static _initialize() {
    MastraService.instance = new Mastra({
      agents: { chatAgent },
    });
  }

  static _getInstance(): Mastra {
    return MastraService.instance;
  }
}

export const mastra = MastraService._getInstance();
