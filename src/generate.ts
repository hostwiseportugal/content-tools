// Gera content.schema.json (para o MCP) e .pages.yml (para o Pages CMS) a partir dos schemas Zod.
import { stringify } from "yaml";
import { zodToJsonSchema } from "zod-to-json-schema";
import { z, type ZodTypeAny } from "zod";
import type { CollectionDef, ContentToolsConfig } from "./config.js";
import { humanize, objectShape, typeName, unwrap, type FieldMeta } from "./meta.js";

const HEADER =
  "# =============================================================================\n" +
  "# GERADO por content-tools a partir dos schemas Zod — não editar à mão.\n" +
  "# Para mudar, altere os schemas/config e corra: npx content-tools generate\n" +
  "# =============================================================================\n";

/** Strings marcadas com longText() ou com limite acima de 120 caracteres aparecem como caixa de texto. */
const LONG_STRING = 120;

export class GenerateError extends Error {}


type PagesField = Record<string, any>;

interface Ctx {
  config: ContentToolsConfig;
  col: CollectionDef;
}

function override(ctx: Ctx, path: string[]): FieldMeta {
  return ctx.col.fields?.[path.join(".")] ?? {};
}

function stringChecks(s: ZodTypeAny) {
  const checks: any[] = (s as any)._def.checks ?? [];
  const max = checks.find((c) => c.kind === "max")?.value as number | undefined;
  const min = checks.find((c) => c.kind === "min")?.value as number | undefined;
  const regex = checks.find((c) => c.kind === "regex");
  const email = checks.some((c) => c.kind === "email");
  return { max, min, regex, email };
}

/** Campos preferidos para o resumo de cada item numa lista (o que aparece com a lista fechada). */
const SUMMARY_PREFERIDOS = ["titulo", "title", "nome", "name", "pergunta", "question", "label", "etiqueta", "texto", "text", "descricao", "description", "destaque", "valor", "value"];
/** Campos técnicos que não servem de resumo. */
const SUMMARY_EVITAR = /^(id|icone|icon|iconKey|prefixo|sufixo|cor|color|colorClass|slug|logo|imagem|image|src|url|href|link|chave|key)$/;

function summaryFieldFor(fields: PagesField[]): string | undefined {
  const isLocalized = (f: PagesField) =>
    f.type === "object" && Array.isArray(f.fields) && (f.fields as PagesField[]).some((x) => x.name === "pt");
  const candidatos = fields.filter(
    (f) => !(f as any).hidden && !(f as any).readonly && !SUMMARY_EVITAR.test(f.name) && (f.type === "string" || f.type === "text" || isLocalized(f)),
  );
  const ref = (f: PagesField) => (isLocalized(f) ? `${f.name}.pt` : f.name);
  for (const nome of SUMMARY_PREFERIDOS) {
    const f = candidatos.find((x) => x.name === nome);
    if (f) return ref(f);
  }
  if (candidatos[0]) return ref(candidatos[0]);
  // Sem candidato "bom": o primeiro campo de texto, como antes.
  const first = fields.find((f) => f.type === "string" || f.type === "object");
  return first?.type === "object" ? `${first.name}.pt` : first?.name;
}

function fieldFor(name: string, schema: ZodTypeAny, ctx: Ctx, path: string[]): PagesField {
  const { schema: s, optional, meta: zmeta } = unwrap(schema);
  const meta = { ...zmeta, ...override(ctx, path) };
  const base: PagesField = { name, label: meta.label ?? humanize(name) };
  if (meta.description && meta.description !== meta.label) base.description = meta.description;
  if (meta.readonly) base.readonly = true;
  if (meta.hidden) base.hidden = true;
  const req = optional ? {} : { required: true };
  const t = typeName(s);

  if (meta.kind === "localized" && t === "ZodObject") {
    const shape = objectShape(s);
    const locales = ctx.config.i18n?.locales ?? Object.keys(shape);
    return {
      ...base,
      type: "object",
      fields: locales.map((l) =>
        fieldFor(l, shape[l], ctx, [...path, l]),
      ).map((f) => ({ ...f, label: f.name === "pt" ? "Português" : f.name === "en" ? "English" : f.label })),
      ...req,
    };
  }
  if (meta.kind === "image") {
    return { ...base, type: "image", options: { path: ctx.config.media.input }, ...req };
  }
  switch (t) {
    case "ZodString": {
      const { max, min, regex, email } = stringChecks(s);
      const long = meta.kind === "longText" || (meta.kind !== "url" && max !== undefined && max > LONG_STRING);
      // No Pages CMS "required" quer dizer "não vazio". Um z.string() sem min(1) aceita "" (ex.: um sufixo
      // opcional), por isso só é obrigatório se o schema exigir conteúdo.
      const naoVazio = (min ?? 0) >= 1 || !!regex || !!email || meta.kind === "url";
      const f: PagesField = { ...base, type: long ? "text" : "string", ...(naoVazio ? req : {}) };
      const options: Record<string, number> = {};
      if (max !== undefined) options.maxlength = max;
      if (min !== undefined && min > 1) options.minlength = min;
      if (Object.keys(options).length) f.options = options;
      if (regex) f.pattern = { regex: regex.regex.source, message: regex.message ?? "Formato inválido" };
      else if (email) f.pattern = { regex: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message: "Email inválido" };
      return f;
    }
    case "ZodNumber": {
      const checks: any[] = (s as any)._def.checks ?? [];
      const options: Record<string, number> = {};
      const min = checks.find((c) => c.kind === "min");
      const max = checks.find((c) => c.kind === "max");
      if (min) options.min = min.value;
      if (max) options.max = max.value;
      if (checks.some((c) => c.kind === "int")) options.step = 1;
      return { ...base, type: "number", ...(Object.keys(options).length ? { options } : {}), ...req };
    }
    case "ZodBoolean":
      return { ...base, type: "boolean" };
    case "ZodEnum":
      return { ...base, type: "select", options: { values: (s as any)._def.values }, ...req };
    case "ZodNativeEnum":
      return { ...base, type: "select", options: { values: Object.values((s as any)._def.values) }, ...req };
    case "ZodLiteral":
      return { ...base, type: "string", hidden: true, default: (s as any)._def.value };
    case "ZodObject": {
      const shape = objectShape(s);
      return {
        ...base,
        type: "object",
        fields: Object.entries(shape).map(([k, v]) => fieldFor(k, v, ctx, [...path, k])),
        ...req,
      };
    }
    case "ZodArray": {
      const el = (s as any)._def.type as ZodTypeAny;
      const item = fieldFor(name, el, ctx, path);
      const list: Record<string, any> = {};
      const minLen = (s as any)._def.minLength?.value;
      const maxLen = (s as any)._def.maxLength?.value;
      const exact = (s as any)._def.exactLength?.value;
      if (exact !== undefined) { list.min = exact; list.max = exact; }
      if (minLen !== undefined) list.min = minLen;
      if (maxLen !== undefined) list.max = maxLen;
      if (item.type === "object") {
        const summaryField = summaryFieldFor(item.fields as PagesField[]);
        list.collapsible = { collapsed: true, ...(summaryField ? { summary: `{index}. {${summaryField}}` } : {}) };
      }
      const { required: _r, ...rest } = item;
      return { ...rest, ...base, list: Object.keys(list).length ? list : true };
    }
    case "ZodRecord":
      // O Pages CMS não tem campo "dicionário": edita-se como JSON.
      return { ...base, type: "code", options: { language: "json" }, ...req };
    default:
      throw new GenerateError(
        `Tipo Zod não suportado no .pages.yml: ${t} (coleção "${ctx.col.name}", campo "${path.join(".") || name}"). ` +
          `Divida o schema (ex.: um singleton por página em vez de discriminatedUnion).`,
      );
  }
}

function fieldsOf(col: CollectionDef, config: ContentToolsConfig): PagesField[] {
  const { schema } = unwrap(col.schema);
  if (typeName(schema) !== "ZodObject") {
    throw new GenerateError(`A coleção "${col.name}" tem de ter um schema z.object(...) na raiz.`);
  }
  const ctx = { config, col };
  return Object.entries(objectShape(schema)).map(([k, v]) => fieldFor(k, v, ctx, [k]));
}

function bodyField(body: CollectionDef["body"]): Record<string, any> {
  const field: Record<string, any> = { name: "body", label: body?.label ?? "Texto", type: body?.type ?? "rich-text" };
  if (body?.description) field.description = body.description;
  if (body?.format) field.options = { format: body.format };
  return field;
}

export function buildPagesConfig(config: ContentToolsConfig): Record<string, any> {
  const content = config.collections.map((col) => {
    const entry: Record<string, any> = { name: col.name, label: col.label };
    if (col.description) entry.description = col.description;
    const fields = fieldsOf(col, config);
    switch (col.kind) {
      case "singleton":
        return { ...entry, type: "file", path: col.path, format: "json", fields };
      case "list":
        return { ...entry, type: "file", path: col.path, format: "json", list: true, fields };
      case "folder":
        return { ...entry, type: "collection", path: col.path, format: "json", fields };
      case "markdown":
        return {
          ...entry,
          type: "collection",
          path: col.path,
          format: "yaml-frontmatter",
          fields: [...fields, bodyField(col.body)],
        };
    }
  });
  return {
    settings: { content: { merge: true } },
    media: [{ name: "images", label: "Imagens", input: config.media.input, output: config.media.output, categories: ["image"] }],
    content,
  };
}

export function renderPagesYml(config: ContentToolsConfig): string {
  return HEADER + stringify(buildPagesConfig(config), { lineWidth: 0 });
}

export function buildJsonSchema(config: ContentToolsConfig): Record<string, any> {
  const collections: Record<string, any> = {};
  for (const col of config.collections) {
    const schema = col.kind === "list" ? z.array(col.schema) : col.schema;
    const js = zodToJsonSchema(schema, { target: "jsonSchema7", $refStrategy: "none" }) as Record<string, any>;
    delete js.$schema;
    collections[col.name] = { label: col.label, kind: col.kind, path: col.path, ...(col.placeholderRoot ? { placeholderRoot: true } : {}), schema: js };
  }
  return {
    $comment: "GERADO por content-tools a partir dos schemas Zod — não editar à mão.",
    $schema: "http://json-schema.org/draft-07/schema#",
    media: config.media,
    locales: config.i18n?.locales ?? [],
    collections,
  };
}

export function renderJsonSchema(config: ContentToolsConfig): string {
  return JSON.stringify(buildJsonSchema(config), null, 2) + "\n";
}
