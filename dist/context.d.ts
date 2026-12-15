import type { ContentToolsConfig } from "./config.js";
export interface Entry {
    collection: string;
    file: string;
    data: any;
    body?: string;
}
/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export declare function buildContext(config: ContentToolsConfig, entries: Entry[]): Record<string, any>;
