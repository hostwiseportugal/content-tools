import type { ContentToolsConfig } from "./config.js";
export interface Entry {
    collection: string;
    file: string;
    data: any;
    body?: string;
}
/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export declare function buildContext(config: ContentToolsConfig, entries: Entry[]): Record<string, any>;
/**
 * Caminhos equivalentes de um facto, por causa de `placeholderRoot`:
 * "hotel.capacity.eventsMax" ⇄ "capacity.eventsMax".
 */
export declare function factAliases(config: ContentToolsConfig, fact: string): string[];
