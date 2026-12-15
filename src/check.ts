// Valida o conteúdo de um site: schemas, imagens, placeholders e ficheiros gerados em dia.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { z, type ZodErrorMap, type ZodTypeAny } from "zod";
import { DEFAULT_OUTPUT, type CollectionDef, type ContentToolsConfig } from "./config.js";
import { formatters, lookup, placeholders } from "./fill.js";
import { renderJsonSchema, renderPagesYml } from "./generate.js";
import { objectShape, typeName, unwrap } from "./meta.js";

export interface CheckIssue {
  file: string;
  path: string;
  message: string;
}

export interface Entry {
  collection: string;
  file: string;
  data: any;
  body?: string;
}

/** Mensagens do Zod em PT-PT. */
export const errorMapPt: ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case "invalid_type":
      if (issue.received === "undefined") return { message: "Campo obrigatório em falta" };
      if (issue.expected === "integer") return { message: "Tem de ser um número inteiro" };
      return { message: `Tipo errado: esperado ${issue.expected}, recebido ${issue.received}` };
    case "too_small":
      if (issue.type === "string") return { message: issue.minimum === 1 ? "Não pode ficar vazio" : `Mínimo ${issue.minimum} caracteres` };
      if (issue.type === "array") return { message: `Mínimo ${issue.minimum} elementos` };
      return { message: `Valor mínimo: ${issue.minimum}` };
    case "too_big":
      if (issue.type === "string") return { message: `Máximo ${issue.maximum} caracteres` };
      if (issue.type === "array") return { message: `Máximo ${issue.maximum} elementos` };
      return { message: `Valor máximo: ${issue.maximum}` };
    case "invalid_string":
      if (issue.validation === "email") return { message: "Email inválido" };
      if (issue.validation === "url") return { message: "URL inválido" };
      return { message: issue.message ?? "Formato inválido" };
    case "invalid_enum_value":
      return { message: `Valor não permitido "${issue.received}". Opções: ${issue.options.join(", ")}` };
    case "invalid_literal":
      return { message: `Tem de ser "${String(issue.expected)}"` };
    case "unrecognized_keys":
      return { message: `Campos desconhecidos: ${issue.keys.join(", ")}` };
    default:
      return { message: ctx.defaultError };
  }
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function readJson(root: string, file: string, issues: CheckIssue[]): any {
  try {
    return JSON.parse(readFileSync(join(root, file), "utf8"));
  } catch (e: any) {
    issues.push({ file, path: "", message: `JSON inválido: ${e.message}` });
    return undefined;
  }
}

function listDir(root: string, dir: string, ext: string, issues: CheckIssue[]): string[] {
  const abs = join(root, dir);
  if (!existsSync(abs) || !statSync(abs).isDirectory()) {
    issues.push({ file: dir, path: "", message: "Pasta da coleção não existe" });
    return [];
  }
  return readdirSync(abs)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => join(dir, f));
}

/** Lê todas as entradas de uma coleção (sem validar). */
export function loadCollection(root: string, col: CollectionDef, issues: CheckIssue[] = []): Entry[] {
  switch (col.kind) {
    case "singleton":
    case "list": {
      if (!existsSync(join(root, col.path))) {
        issues.push({ file: col.path, path: "", message: "Ficheiro da coleção não existe" });
        return [];
      }
      const data = readJson(root, col.path, issues);
      return data === undefined ? [] : [{ collection: col.name, file: col.path, data }];
    }
    case "folder":
      return listDir(root, col.path, ".json", issues).flatMap((file) => {
        const data = readJson(root, file, issues);
        return data === undefined ? [] : [{ collection: col.name, file, data }];
      });
    case "markdown":
      return listDir(root, col.path, ".md", issues).flatMap((file) => {
        const raw = readFileSync(join(root, file), "utf8");
        const m = raw.match(FRONTMATTER_RE);
        if (!m) {
          issues.push({ file, path: "", message: "Falta o cabeçalho (frontmatter) entre ---" });
          return [];
        }
        try {
          return [{ collection: col.name, file, data: parseYaml(m[1]) ?? {}, body: m[2] }];
        } catch (e: any) {
          issues.push({ file, path: "", message: `Frontmatter YAML inválido: ${e.message}` });
          return [];
        }
      });
  }
}

function schemaFor(col: CollectionDef): ZodTypeAny {
  return col.kind === "list" ? z.array(col.schema) : col.schema;
}

/** Percorre valor + schema e devolve os caminhos das imagens. */
function collectImages(schema: ZodTypeAny, value: any, path: string[], out: { path: string; value: string }[]) {
  if (value === undefined || value === null) return;
  const { schema: s, meta } = unwrap(schema);
  if (meta.kind === "image") {
    if (typeof value === "string") out.push({ path: path.join("."), value });
    return;
  }
  const t = typeName(s);
  if (t === "ZodObject" && typeof value === "object") {
    for (const [k, v] of Object.entries(objectShape(s))) collectImages(v, value[k], [...path, k], out);
  } else if (t === "ZodArray" && Array.isArray(value)) {
    value.forEach((v, i) => collectImages((s as any)._def.type, v, [...path, String(i)], out));
  }
}

function imageExists(root: string, config: ContentToolsConfig, value: string): boolean {
  let p = value;
  if (config.media.output !== config.media.input && p.startsWith(config.media.output)) {
    p = config.media.input + p.slice(config.media.output.length);
  }
  if (p.startsWith("/")) return existsSync(join(root, config.publicDir ?? "public", p));
  return existsSync(join(root, p));
}

/** Todas as strings de um valor, com o caminho. */
function walkStrings(value: any, path: string[], out: { path: string; text: string }[]) {
  if (typeof value === "string") out.push({ path: path.join("."), text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, [...path, String(i)], out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walkStrings(v, [...path, k], out);
}

/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export function buildContext(config: ContentToolsConfig, entries: Entry[]): Record<string, any> {
  const ctx: Record<string, any> = {};
  for (const col of config.collections) {
    if (col.kind === "singleton" || col.placeholders) {
      const e = entries.find((x) => x.collection === col.name);
      if (e) ctx[col.name] = e.data;
    }
  }
  return config.derived ? { ...ctx, ...config.derived(ctx) } : ctx;
}

export interface CheckOptions {
  /** Verificar se .pages.yml e content.schema.json estão em dia (por omissão: sim). */
  generated?: boolean;
  extraFormats?: string[];
}

export function check(root: string, config: ContentToolsConfig, opts: CheckOptions = {}): CheckIssue[] {
  const issues: CheckIssue[] = [];
  const entries: Entry[] = [];

  for (const col of config.collections) {
    const loaded = loadCollection(root, col, issues);
    const schema = schemaFor(col);
    for (const e of loaded) {
      const r = schema.safeParse(e.data, { errorMap: errorMapPt });
      if (!r.success) {
        for (const iss of r.error.issues) issues.push({ file: e.file, path: iss.path.join("."), message: iss.message });
      }
      if (col.kind === "markdown" && !e.body?.trim()) issues.push({ file: e.file, path: "body", message: "O texto está vazio" });
      const imgs: { path: string; value: string }[] = [];
      collectImages(schema, e.data, [], imgs);
      for (const img of imgs) {
        if (!imageExists(root, config, img.value)) issues.push({ file: e.file, path: img.path, message: `Imagem não encontrada: ${img.value}` });
      }
      entries.push(e);
    }
  }

  // Placeholders
  const ctx = buildContext(config, entries);
  const fmtNames = new Set([...Object.keys(formatters), ...(opts.extraFormats ?? [])]);
  const locales = config.i18n?.locales ?? ["pt"];
  for (const e of entries) {
    const strings: { path: string; text: string }[] = [];
    walkStrings(e.data, [], strings);
    if (e.body) strings.push({ path: "body", text: e.body });
    for (const s of strings) {
      const lastKey = s.path.split(".").pop();
      const lang = lastKey && locales.includes(lastKey) ? lastKey : locales[0];
      for (const ph of placeholders(s.text)) {
        const v = lookup(ctx, ph.path, lang);
        if (v === undefined || v === null || typeof v === "object") {
          issues.push({ file: e.file, path: s.path, message: `Placeholder desconhecido: {{${ph.path}}}` });
        } else if (ph.format && !fmtNames.has(ph.format)) {
          issues.push({ file: e.file, path: s.path, message: `Formato desconhecido "${ph.format}" em {{${ph.path}|${ph.format}}}` });
        }
      }
    }
  }

  // Ficheiros gerados
  if (opts.generated !== false) {
    const out = { ...DEFAULT_OUTPUT, ...config.output };
    const expected: [string, () => string][] = [
      [out.pagesYml, () => renderPagesYml(config)],
      [out.jsonSchema, () => renderJsonSchema(config)],
    ];
    for (const [file, render] of expected) {
      const abs = join(root, file);
      const current = existsSync(abs) ? readFileSync(abs, "utf8") : undefined;
      if (current !== render()) {
        issues.push({ file, path: "", message: "Ficheiro gerado desatualizado. Corra: npx content-tools generate" });
      }
    }
  }

  return issues;
}

export function formatIssues(issues: CheckIssue[]): string {
  return issues.map((i) => `✗ ${i.file}${i.path ? ` → ${i.path}` : ""}: ${i.message}`).join("\n");
}

