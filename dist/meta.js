// Guardado no próprio objeto do schema (Symbol.for), para funcionar mesmo com
// várias cópias deste pacote carregadas (ex.: CLI compilado + config em TS).
const META = Symbol.for("content-tools.meta");
const registry = {
    get: (s) => s?.[META],
    set: (s, m) => Object.defineProperty(s, META, { value: m, enumerable: false, configurable: true }),
};
export function withMeta(schema, meta) {
    registry.set(schema, { ...registry.get(schema), ...meta });
    return schema;
}
export function typeName(schema) {
    return schema?._def?.typeName ?? "unknown";
}
/** Tira Optional/Nullable/Default/Effects/Branded/Readonly, juntando os metadados encontrados pelo caminho. */
export function unwrap(schema) {
    let s = schema;
    let optional = false;
    let meta = {};
    for (;;) {
        const m = registry.get(s);
        if (m)
            meta = { ...m, ...meta };
        if (!meta.description && s?._def?.description)
            meta.description = s._def.description;
        const t = typeName(s);
        if (t === "ZodOptional" || t === "ZodNullable") {
            optional = true;
            s = s._def.innerType;
            continue;
        }
        if (t === "ZodDefault") {
            optional = true;
            s = s._def.innerType;
            continue;
        }
        if (t === "ZodEffects") {
            s = s._def.schema;
            continue;
        }
        if (t === "ZodBranded" || t === "ZodReadonly") {
            s = s._def.type ?? s._def.innerType;
            continue;
        }
        if (t === "ZodLazy") {
            s = s._def.getter();
            continue;
        }
        break;
    }
    return { schema: s, optional, meta };
}
export function objectShape(schema) {
    const def = schema._def;
    return typeof def.shape === "function" ? def.shape() : def.shape;
}
/** "anoFundacao" → "Ano fundacao" (fallback quando o campo não tem label). */
export function humanize(name) {
    const s = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
    return s.charAt(0).toUpperCase() + s.slice(1);
}
