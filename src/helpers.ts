// Blocos partilhados pelos schemas dos sites.
import { z, type ZodTypeAny } from "zod";
import { withMeta } from "./meta.js";

export { z };

const texto = () => z.string().trim().min(1, "Não pode ficar vazio");

/** Texto em PT e EN, ambos obrigatórios. Passe outro schema para limitar o tamanho, ex.: localized(z.string().max(60)). */
export function localized<T extends ZodTypeAny = z.ZodString>(inner?: T) {
  const s = (inner ?? texto()) as T;
  return withMeta(z.object({ pt: s, en: s }), { kind: "localized" });
}

/** Texto longo (aparece como caixa de texto no CMS). */
export function longText(inner?: z.ZodString) {
  return withMeta(inner ?? texto(), { kind: "longText" });
}

/** Percentagem entre 0 e 100. */
export const pct = () => z.number().min(0, "Mínimo 0 %").max(100, "Máximo 100 %");

/**
 * Caminho de imagem. Por omissão aceita caminhos do repo (src/assets/...) ou públicos (/images/...).
 * A existência do ficheiro é verificada pelo `content-tools check`.
 */
export function imagem(prefix?: string) {
  const re = prefix
    ? new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.+\\.(webp|jpe?g|png|svg|avif)$`)
    : /^(\/|src\/).+\.(webp|jpe?g|png|svg|avif)$/;
  return withMeta(z.string().regex(re, "Caminho de imagem inválido (webp, jpg, png, svg ou avif)"), { kind: "image" });
}

/** URL https, caminho interno (/...) ou âncora (#...). */
export function url() {
  return withMeta(
    z.string().refine((u) => u.startsWith("#") || u.startsWith("/") || /^https:\/\//.test(u) || /^(mailto|tel):/.test(u), {
      message: "Use https://…, /caminho, #âncora, mailto: ou tel:",
    }),
    { kind: "url" },
  );
}

/** Botão: etiqueta PT/EN + destino. */
export function cta(maxLabel = 40) {
  return z.object({ label: localized(z.string().trim().min(1).max(maxLabel)), url: url() });
}

/** Dá um label (PT) e descrição a um campo, usados no .pages.yml. */
export function campo<T extends ZodTypeAny>(schema: T, label: string, opts: { description?: string; readonly?: boolean; hidden?: boolean } = {}): T {
  return withMeta(schema, { label, ...opts });
}
