import { buildContext, factAliases } from "./context.js";
import { fill, placeholders } from "./fill.js";
import { parsePath, setPath } from "./change.js";
function walkStrings(value, path, out) {
    if (typeof value === "string")
        out.push({ path: path.join("."), text: value });
    else if (Array.isArray(value))
        value.forEach((v, i) => walkStrings(v, [...path, String(i)], out));
    else if (value && typeof value === "object")
        for (const [k, v] of Object.entries(value))
            walkStrings(v, [...path, k], out);
}
function langOf(path, file, locales) {
    const last = path.split(".").pop();
    if (last && locales.includes(last))
        return last;
    const m = file.match(/\.([a-z]{2})\.(md|json)$/);
    if (m && locales.includes(m[1]))
        return m[1];
    return locales[0];
}
function safeFill(text, ctx, lang, fmts) {
    try {
        return fill(text, ctx, lang, fmts);
    }
    catch {
        return text;
    }
}
/** Contexto dos placeholders sem os valores derivados (é sobre este que se aplica o novo valor). */
function baseContext(config, entries) {
    return buildContext({ ...config, derived: undefined }, entries);
}
const derive = (config, ctx) => (config.derived ? { ...ctx, ...config.derived(ctx) } : ctx);
/**
 * Devolve todas as frases que usam o facto `caminhoFacto`, diretamente ({{caminho}} ou um sub-campo)
 * ou indiretamente, através de um valor derivado (ex.: anoFundacao → anosExperiencia).
 */
export function findUsages(config, entries, caminhoFacto, opts = {}) {
    const locales = config.i18n?.locales ?? ["pt"];
    const fact = parsePath(caminhoFacto).join(".");
    // Com placeholderRoot, o mesmo facto aparece como {{hotel.capacity.x}} ou {{capacity.x}}.
    const aliases = factAliases(config, fact);
    const base = baseContext(config, entries);
    const ctxAntes = derive(config, base);
    const hasNew = "novoValor" in opts;
    const ctxDepois = hasNew ? derive(config, aliases.reduce((c, a) => setPath(c, a, opts.novoValor), base)) : ctxAntes;
    const out = [];
    for (const e of entries) {
        const strings = [];
        walkStrings(e.data, [], strings);
        if (e.body)
            strings.push({ path: "body", text: e.body });
        for (const s of strings) {
            const lang = langOf(s.path, e.file, locales);
            for (const ph of placeholders(s.text)) {
                const direct = aliases.some((f) => ph.path === f || ph.path.startsWith(`${f}.`) || f.startsWith(`${ph.path}.`));
                const token = `{{${ph.path}${ph.format ? `|${ph.format}` : ""}}}`;
                const before = safeFill(token, ctxAntes, lang, opts.extraFormatters);
                const after = safeFill(token, ctxDepois, lang, opts.extraFormatters);
                if (!direct && before === after)
                    continue;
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
    const seen = new Set();
    return out.filter((u) => {
        const k = `${u.file}#${u.path}#${u.placeholder}`;
        if (seen.has(k))
            return false;
        seen.add(k);
        return true;
    });
}
