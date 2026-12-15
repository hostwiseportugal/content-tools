import { dirname, resolve } from "node:path";
import { check, formatIssues } from "./check.js";
import { generate, loadConfig } from "./node.js";
const USAGE = `Uso: content-tools <generate|check> [--config content-tools.config.ts]

  generate   Escreve .pages.yml e content.schema.json a partir dos schemas.
  check      Valida o conteúdo, imagens, placeholders e se os ficheiros gerados estão em dia.`;
export async function main(argv) {
    const [cmd, ...rest] = argv;
    const i = rest.indexOf("--config");
    const configFile = resolve(i >= 0 ? rest[i + 1] : "content-tools.config.ts");
    if (cmd !== "generate" && cmd !== "check") {
        console.error(USAGE);
        return 2;
    }
    const config = await loadConfig(configFile);
    const root = dirname(configFile);
    if (cmd === "generate") {
        for (const f of generate(root, config))
            console.log(`✓ ${f}`);
        return 0;
    }
    const issues = check(root, config);
    if (issues.length) {
        console.error(formatIssues(issues));
        console.error(`\n${issues.length} problema(s) no conteúdo.`);
        return 1;
    }
    console.log("✓ Conteúdo válido.");
    return 0;
}
