import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DEFAULT_OUTPUT } from "./config.js";
import { renderJsonSchema, renderPagesYml } from "./generate.js";
/** Carrega um content-tools.config.(ts|mjs|js). Ficheiros .ts são carregados com tsx. */
export async function loadConfig(file) {
    const abs = resolve(file);
    let mod;
    if (/\.[cm]?ts$/.test(abs)) {
        const { tsImport } = await import("tsx/esm/api");
        mod = await tsImport(pathToFileURL(abs).href, import.meta.url);
    }
    else {
        mod = await import(pathToFileURL(abs).href);
    }
    const config = mod.default?.default ?? mod.default ?? mod.config;
    if (!config?.collections)
        throw new Error(`${file} não exporta uma configuração (export default defineConfig({...}))`);
    return config;
}
/** Escreve .pages.yml e content.schema.json na raiz do site. Devolve os caminhos escritos. */
export function generate(root, config) {
    const out = { ...DEFAULT_OUTPUT, ...config.output };
    writeFileSync(join(root, out.pagesYml), renderPagesYml(config));
    writeFileSync(join(root, out.jsonSchema), renderJsonSchema(config));
    return [out.pagesYml, out.jsonSchema];
}
