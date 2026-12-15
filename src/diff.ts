// Diff legível em PT, com os labels do schema, para mostrar ao CEO antes de publicar.
// Sem dependências de Node.
import type { ZodTypeAny } from "zod";
import type { FieldOverride } from "./config.js";
import { humanize, objectShape, typeName, unwrap } from "./meta.js";

export type TipoAlteracao = "alterado" | "adicionado" | "removido";

export interface Alteracao {
  /** Caminho técnico, ex.: "hero.titulo.pt". */
  caminho: string;
  /** Caminho legível, ex.: "Hero › Título principal (EN)". */
  label: string;
  tipo: TipoAlteracao;
  antes?: unknown;
  depois?: unknown;
}

export interface DiffOptions {
  /** Só mostrar alterações nesta língua ("pt" ou "en"). Por omissão: todas. */
  lang?: string;
  /** Labels por caminho (o mesmo `fields` da coleção). */
  fields?: Record<string, FieldOverride>;
  /** Línguas reconhecidas nos objetos {pt,en}. */
  locales?: string[];
}

export interface DiffLegivel {
  alteracoes: Alteracao[];
  /** Texto pronto a mostrar, uma linha por alteração. */
  texto: string;
}

const LANG_LABEL: Record<string, string> = { pt: "PT", en: "EN" };

/** Schema do filho `key` (objeto ou array), já sem Optional/Default/etc. */
function childSchema(schema: ZodTypeAny | undefined, key: string): ZodTypeAny | undefined {
  if (!schema) return undefined;
  const { schema: s } = unwrap(schema);
  const t = typeName(s);
  if (t === "ZodObject") return objectShape(s)[key];
  if (t === "ZodArray") return (s as any)._def.type;
  if (t === "ZodRecord") return (s as any)._def.valueType;
  return undefined;
}

function labelFor(schema: ZodTypeAny | undefined, key: string, path: string[], opts: DiffOptions, parentLocalized: boolean): string {
  if (parentLocalized && LANG_LABEL[key]) return "";
  if (/^\d+$/.test(key)) return `#${Number(key) + 1}`;
  const over = opts.fields?.[path.filter((p) => !/^\d+$/.test(p)).join(".")]?.label;
  if (over) return over;
  const meta = schema ? unwrap(schema).meta : {};
  return meta.label ?? humanize(key);
}

const fmt = (v: unknown): string => {
  if (v === undefined) return "—";
  if (typeof v === "string") return `"${v.length > 160 ? `${v.slice(0, 157)}…` : v}"`;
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
export function diffLegivel(antes: unknown, depois: unknown, schema?: ZodTypeAny, opts: DiffOptions = {}): DiffLegivel {
  const locales = opts.locales ?? ["pt", "en"];
  const alteracoes: Alteracao[] = [];

  const walk = (a: any, b: any, s: ZodTypeAny | undefined, path: string[], labels: string[], localized: boolean) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    const isObj = (v: any) => v !== null && typeof v === "object";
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
    if (opts.lang && lang && lang !== opts.lang) return;
    const tipo: TipoAlteracao = a === undefined ? "adicionado" : b === undefined ? "removido" : "alterado";
    const label = labels.join(" › ") + (lang ? ` (${LANG_LABEL[lang] ?? lang})` : "");
    alteracoes.push({ caminho: path.join("."), label: label || "(raiz)", tipo, antes: a, depois: b });
  };

  walk(antes, depois, schema, [], [], false);

  const texto = alteracoes
    .map((x) =>
      x.tipo === "alterado"
        ? `• ${x.label}: ${fmt(x.antes)} → ${fmt(x.depois)}`
        : x.tipo === "adicionado"
          ? `• ${x.label}: adicionado ${fmt(x.depois)}`
          : `• ${x.label}: removido (era ${fmt(x.antes)})`,
    )
    .join("\n");
  return { alteracoes, texto: texto || "Sem alterações." };
}
