import type { ContentToolsConfig } from "./config.js";
export declare class GenerateError extends Error {
}
export declare function buildPagesConfig(config: ContentToolsConfig): Record<string, any>;
export declare function renderPagesYml(config: ContentToolsConfig): string;
export declare function buildJsonSchema(config: ContentToolsConfig): Record<string, any>;
export declare function renderJsonSchema(config: ContentToolsConfig): string;
