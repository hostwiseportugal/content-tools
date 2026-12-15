import { type ContentToolsConfig } from "./config.js";
/** Carrega um content-tools.config.(ts|mjs|js). Ficheiros .ts são carregados com tsx. */
export declare function loadConfig(file: string): Promise<ContentToolsConfig>;
/** Escreve .pages.yml e content.schema.json na raiz do site. Devolve os caminhos escritos. */
export declare function generate(root: string, config: ContentToolsConfig): string[];
