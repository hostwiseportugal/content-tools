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
  // Primeiro os campos na raiz (placeholderRoot); os nomes das coleções têm precedência.
  for (const col of config.collections) {
    if (col.kind === "singleton" && col.placeholderRoot) {
      const e = entries.find((x) => x.collection === col.name);
      if (e && e.data && typeof e.data === "object") Object.assign(ctx, e.data);
    }
  }
  for (const col of config.collections) {
    if (col.kind === "singleton" || col.placeholders) {
      const e = entries.find((x) => x.collection === col.name);
      if (e) ctx[col.name] = e.data;
    }
  }
  return config.derived ? { ...ctx, ...config.derived(ctx) } : ctx;
}


/**
 * Caminhos equivalentes de um facto, por causa de `placeholderRoot`:
 * "hotel.capacity.eventsMax" ⇄ "capacity.eventsMax".
 */
export function factAliases(config: ContentToolsConfig, fact: string): string[] {
  const out = [fact];
  for (const col of config.collections) {
    if (col.kind !== "singleton" || !col.placeholderRoot) continue;
    if (fact.startsWith(`${col.name}.`)) out.push(fact.slice(col.name.length + 1));
    else if (!config.collections.some((c) => fact === c.name || fact.startsWith(`${c.name}.`))) out.push(`${col.name}.${fact}`);
  }
  return [...new Set(out)];
}
