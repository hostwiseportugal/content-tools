// Onde é que um facto (ex.: precos.servicoCompleto.comissao) aparece no site, e como cada frase
// fica com um novo valor. Usado pelo MCP para avisos de impacto antes de propor uma alteração.
// Sem dependências de Node: recebe as entradas já lidas (ver loadCollection/loadEntries).
import type { ContentToolsConfig } from "./config.js";
import { buildContext, factAliases, type Entry } from "./context.js";
import { fill, placeholders, type Formatter } from "./fill.js";
import { parsePath, setPath } from "./change.js";

export interface Usage {
  /** Ficheiro de conteúdo (relativo à raiz do site). */
  file: string;
  /** Caminho do campo dentro do ficheiro, ex.: "hero.titulo.pt" ou "body". */
  path: string;
  /** Língua em que a frase é mostrada. */
  lang: string;
  /** Placeholder encontrado, ex.: "precos.servicoCompleto.comissao|pct". */
  placeholder: string;
  /** Texto com placeholders, tal como está no ficheiro. */
  texto: string;
  /** Frase renderizada com o valor atual. */
  antes: string;
  /** Frase renderizada com o novo valor (igual a `antes` se não foi dado novo valor). */
  depois: string;
}

export interface FindUsagesOptions {
  /** Novo valor do facto, para calcular `depois`. */
  novoValor?: unknown;
  extraFormatters?: Record<string, Formatter>;
}

function walkStrings(value: any, path: string[], out: { path: string; text: string }[]) {
  if (typeof value === "string") out.push({ path: path.join("."), text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, [...path, String(i)], out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walkStrings(v, [...path, k], out);
}

function langOf(path: string, file: string, locales: string[]): string {
  const last = path.split(".").pop();
  if (last && locales.includes(last)) return last;
  const m = file.match(/\.([a-z]{2})\.(md|json)$/);
  if (m && locales.includes(m[1])) return m[1];
  return locales[0];
}

function safeFill(text: string, ctx: Record<string, any>, lang: string, fmts?: Record<string, Formatter>): string {
  try {
    return fill(text, ctx, lang, fmts);
  } catch {
    return text;
  }
}

/** Contexto dos placeholders sem os valores derivados (é sobre este que se aplica o novo valor). */
function baseContext(config: ContentToolsConfig, entries: Entry[]) {
  return buildContext({ ...config, derived: undefined }, entries);
}

const derive = (config: ContentToolsConfig, ctx: Record<string, any>) => (config.derived ? { ...ctx, ...config.derived(ctx) } : ctx);

/**
 * Devolve todas as frases que usam o facto `caminhoFacto`, diretamente ({{caminho}} ou um sub-campo)
 * ou indiretamente, através de um valor derivado (ex.: anoFundacao → anosExperiencia).
 */
export function findUsages(
  config: ContentToolsConfig,
  entries: Entry[],
  caminhoFacto: string,
  opts: FindUsagesOptions = {},
): Usage[] {
  const locales = config.i18n?.locales ?? ["pt"];
  const fact = parsePath(caminhoFacto).join(".");
  // Com placeholderRoot, o mesmo facto aparece como {{hotel.capacity.x}} ou {{capacity.x}}.
  const aliases = factAliases(config, fact);
  const base = baseContext(config, entries);
  const ctxAntes = derive(config, base);
  const hasNew = "novoValor" in opts;
  const ctxDepois = hasNew ? derive(config, aliases.reduce((c, a) => setPath(c, a, opts.novoValor), base)) : ctxAntes;

  const out: Usage[] = [];
  for (const e of entries) {
    const strings: { path: string; text: string }[] = [];
    walkStrings(e.data, [], strings);
    if (e.body) strings.push({ path: "body", text: e.body });
    for (const s of strings) {
      const lang = langOf(s.path, e.file, locales);
      for (const ph of placeholders(s.text)) {
        const direct = aliases.some((f) => ph.path === f || ph.path.startsWith(`${f}.`) || f.startsWith(`${ph.path}.`));
        const token = `{{${ph.path}${ph.format ? `|${ph.format}` : ""}}}`;
        const before = safeFill(token, ctxAntes, lang, opts.extraFormatters);
        const after = safeFill(token, ctxDepois, lang, opts.extraFormatters);
        if (!direct && before === after) continue;
        out.push({
          file: e.file,
          path: s.path,
          lang,
          placeholder: token.slice(2, -2),
          texto: s.text,
          antes: safeFill(s.text, ctxAntes, lang, opts.extraFormatters),
          depois: safeFill(s.text, ctxDepois, lang, opts.extraFormatters),
        });
      }
    }
  }
  // Uma frase com o mesmo placeholder duas vezes aparece uma só vez.
  const seen = new Set<string>();
  return out.filter((u) => {
    const k = `${u.file}#${u.path}#${u.placeholder}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
