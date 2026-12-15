// Placeholders {{colecao.campo}} ou {{colecao.campo|formato}} dentro de textos.
// Sem dependências de Node: pode ser usado no runtime dos sites (Astro, Next).
export const PLACEHOLDER_RE = /\{\{\s*([a-zA-Z0-9_.]+)\s*(?:\|\s*([a-zA-Z0-9_]+)\s*)?\}\}/g;
const LOCALES = { pt: "pt-PT", en: "en-GB" };
const locale = (lang) => LOCALES[lang] ?? lang;
const num = (v, lang) => (typeof v === "number" ? v.toLocaleString(locale(lang)) : String(v));
export const formatters = {
    /** 19 → "19%" */
    pct: (v, lang) => `${num(v, lang)}%`,
    /** 650 → "650+" */
    plus: (v, lang) => `${num(v, lang)}+`,
    /** 1200 → "1 200" (pt) / "1,200" (en) */
    num: (v, lang) => num(v, lang),
    /** 1200 → "1200 €" (pt) / "€1,200" (en) */
    eur: (v, lang) => (lang === "pt" ? `${num(v, lang)} €` : `€${num(v, lang)}`),
    /** 4.3 → "4,3" (pt) / "4.3" (en) */
    dec: (v, lang) => (typeof v === "number" ? v.toLocaleString(locale(lang), { maximumFractionDigits: 2 }) : String(v)),
};
export class PlaceholderError extends Error {
}
function isLocalized(v) {
    return !!v && typeof v === "object" && !Array.isArray(v) && "pt" in v && "en" in v;
}
/** Devolve o valor de um caminho ("precos.servicoCompleto.comissao") no contexto, já na língua pedida. */
export function lookup(ctx, path, lang) {
    let cur = ctx;
    for (const key of path.split(".")) {
        if (cur == null || typeof cur !== "object" || !(key in cur))
            return undefined;
        cur = cur[key];
    }
    if (isLocalized(cur))
        return cur[lang];
    return cur;
}
/**
 * Substitui os placeholders. Um placeholder desconhecido lança erro (o build tem de falhar,
 * nunca publicar "{{…}}" no site).
 */
export function fill(text, ctx, lang, extraFormatters = {}) {
    const fmts = { ...formatters, ...extraFormatters };
    return text.replace(PLACEHOLDER_RE, (_m, path, fmt) => {
        const v = lookup(ctx, path, lang);
        if (v === undefined || v === null || (typeof v === "object")) {
            throw new PlaceholderError(`Placeholder desconhecido ou sem valor simples: {{${path}}}`);
        }
        if (fmt) {
            const f = fmts[fmt];
            if (!f)
                throw new PlaceholderError(`Formato desconhecido "${fmt}" em {{${path}|${fmt}}}`);
            return f(v, lang);
        }
        return typeof v === "number" ? num(v, lang) : String(v);
    });
}
/** Lista os placeholders de um texto. */
export function placeholders(text) {
    return [...text.matchAll(PLACEHOLDER_RE)].map((m) => ({ path: m[1], format: m[2] }));
}
