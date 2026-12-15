/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export function buildContext(config, entries) {
    const ctx = {};
    for (const col of config.collections) {
        if (col.kind === "singleton" || col.placeholders) {
            const e = entries.find((x) => x.collection === col.name);
            if (e)
                ctx[col.name] = e.data;
        }
    }
    return config.derived ? { ...ctx, ...config.derived(ctx) } : ctx;
}
