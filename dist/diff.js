import { humanize, objectShape, typeName, unwrap } from "./meta.js";
const LANG_LABEL = { pt: "PT", en: "EN" };
/** Schema do filho `key` (objeto ou array), já sem Optional/Default/etc. */
function childSchema(schema, key) {
    if (!schema)
        return undefined;
    const { schema: s } = unwrap(schema);
    const t = typeName(s);
    if (t === "ZodObject")
        return objectShape(s)[key];
    if (t === "ZodArray")
        return s._def.type;
    if (t === "ZodRecord")
        return s._def.valueType;
    return undefined;
}
function labelFor(schema, key, path, opts, parentLocalized) {
    if (parentLocalized && LANG_LABEL[key])
        return "";
    if (/^\d+$/.test(key))
        return `#${Number(key) + 1}`;
    const over = opts.fields?.[path.filter((p) => !/^\d+$/.test(p)).join(".")]?.label;
    if (over)
        return over;
    const meta = schema ? unwrap(schema).meta : {};
    return meta.label ?? humanize(key);
}
const fmt = (v) => {
    if (v === undefined)
        return "—";
    if (typeof v === "string")
        return `"${v.length > 160 ? `${v.slice(0, 157)}…` : v}"`;
    if (typeof v === "object" && v !== null) {
        const s = JSON.stringify(v);
        return s.length > 160 ? `${s.slice(0, 157)}…` : s;
    }
    return String(v);
};
/**
 * Compara dois valores de uma entrada (ex.: o JSON antes e depois da proposta) e descreve as
 * diferenças campo a campo, com os labels PT do schema.
 */
export function diffLegivel(antes, depois, schema, opts = {}) {
    const locales = opts.locales ?? ["pt", "en"];
    const alteracoes = [];
    const walk = (a, b, s, path, labels, localized) => {
        if (JSON.stringify(a) === JSON.stringify(b))
            return;
        const isObj = (v) => v !== null && typeof v === "object";
        if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
            const meta = s ? unwrap(s).meta : {};
            const isLoc = meta.kind === "localized" || (!Array.isArray(a) && Object.keys({ ...a, ...b }).every((k) => locales.includes(k)));
            const keys = Array.isArray(a) ? [...Array(Math.max(a.length, b.length)).keys()].map(String) : [...new Set([...Object.keys(a), ...Object.keys(b)])];
            for (const k of keys) {
                const cs = childSchema(s, k);
                const l = labelFor(cs, k, [...path, k], opts, isLoc);
                walk(a[k], b[k], cs, [...path, k], l ? [...labels, l] : labels, isLoc);
            }
            return;
        }
        const key = path[path.length - 1];
        const lang = localized && locales.includes(key) ? key : undefined;
        if (opts.lang && lang && lang !== opts.lang)
            return;
        const tipo = a === undefined ? "adicionado" : b === undefined ? "removido" : "alterado";
        const label = labels.join(" › ") + (lang ? ` (${LANG_LABEL[lang] ?? lang})` : "");
        alteracoes.push({ caminho: path.join("."), label: label || "(raiz)", tipo, antes: a, depois: b });
    };
    walk(antes, depois, schema, [], [], false);
    const texto = alteracoes
        .map((x) => x.tipo === "alterado"
        ? `• ${x.label}: ${fmt(x.antes)} → ${fmt(x.depois)}`
        : x.tipo === "adicionado"
            ? `• ${x.label}: adicionado ${fmt(x.depois)}`
            : `• ${x.label}: removido (era ${fmt(x.antes)})`)
        .join("\n");
    return { alteracoes, texto: texto || "Sem alterações." };
}
