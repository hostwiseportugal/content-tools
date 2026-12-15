// Contexto dos placeholders. Sem dependências de Node (usado também em usages.ts).
import type { ContentToolsConfig } from "./config.js";

export interface Entry {
  collection: string;
  file: string;
  data: any;
  body?: string;
}

/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export function buildContext(config: ContentToolsConfig, entries: Entry[]): Record<string, any> {
  const ctx: Record<string, any> = {};
  for (const col of config.collections) {
    if (col.kind === "singleton" || col.placeholders) {
      const e = entries.find((x) => x.collection === col.name);
      if (e) ctx[col.name] = e.data;
    }
  }
  return config.derived ? { ...ctx, ...config.derived(ctx) } : ctx;
}

