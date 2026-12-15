// Metadados que o gerador precisa e que o Zod não exprime (imagem, texto longo, {pt,en}).
// Usamos `_def.typeName` em vez de `instanceof` para funcionar mesmo que o site
// tenha outra cópia do zod instalada.
import type { ZodTypeAny } from "zod";

export type FieldKind = "localized" | "image" | "longText" | "url";

export interface FieldMeta {
  kind?: FieldKind;
  label?: string;
  description?: string;
  readonly?: boolean;
  hidden?: boolean;
}

// Guardado no próprio objeto do schema (Symbol.for), para funcionar mesmo com
// várias cópias deste pacote carregadas (ex.: CLI compilado + config em TS).
const META = Symbol.for("content-tools.meta");
const registry = {
  get: (s: any): FieldMeta | undefined => s?.[META],
  set: (s: any, m: FieldMeta) => Object.defineProperty(s, META, { value: m, enumerable: false, configurable: true }),
};

export function withMeta<T extends ZodTypeAny>(schema: T, meta: FieldMeta): T {
  registry.set(schema, { ...registry.get(schema), ...meta });
  return schema;
}

export function typeName(schema: ZodTypeAny): string {
  return (schema as any)?._def?.typeName ?? "unknown";
}

export interface Unwrapped {
  schema: ZodTypeAny;
  optional: boolean;
  meta: FieldMeta;
}

/** Tira Optional/Nullable/Default/Effects/Branded/Readonly, juntando os metadados encontrados pelo caminho. */
export function unwrap(schema: ZodTypeAny): Unwrapped {
  let s: any = schema;
  let optional = false;
  let meta: FieldMeta = {};
  for (;;) {
    const m = registry.get(s);
    if (m) meta = { ...m, ...meta };
    if (!meta.description && s?._def?.description) meta.description = s._def.description;
    const t = typeName(s);
    if (t === "ZodOptional" || t === "ZodNullable") { optional = true; s = s._def.innerType; continue; }
    if (t === "ZodDefault") { optional = true; s = s._def.innerType; continue; }
    if (t === "ZodEffects") { s = s._def.schema; continue; }
    if (t === "ZodBranded" || t === "ZodReadonly") { s = s._def.type ?? s._def.innerType; continue; }
    if (t === "ZodLazy") { s = s._def.getter(); continue; }
    break;
  }
  return { schema: s, optional, meta };
}

export function objectShape(schema: ZodTypeAny): Record<string, ZodTypeAny> {
  const def: any = (schema as any)._def;
  return typeof def.shape === "function" ? def.shape() : def.shape;
}

/** "anoFundacao" → "Ano fundacao" (fallback quando o campo não tem label). */
export function humanize(name: string): string {
  const s = name.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
