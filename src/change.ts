// Alterar um campo num ficheiro JSON com o diff mais pequeno possível: o resto do ficheiro
// (ordem das chaves, indentação, espaços) fica exatamente como estava.
// Sem dependências de Node.

export class ChangeError extends Error {}

/** "hero.titulo.pt", "itens[0].nome" ou "itens.0.nome" → ["hero","titulo","pt"] / ["itens","0","nome"]. */
export function parsePath(path: string): string[] {
  if (!path) return [];
  return path.replace(/\[(\d+)\]/g, ".$1").split(".").filter((k) => k !== "");
}

/** Lê um valor por caminho. */
export function getPath(data: any, path: string | string[]): unknown {
  let cur = data;
  for (const k of Array.isArray(path) ? path : parsePath(path)) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[k];
  }
  return cur;
}

/** Devolve uma cópia com o valor no caminho alterado (cria objetos intermédios se faltarem). */
export function setPath<T>(data: T, path: string | string[], value: unknown): T {
  const keys = Array.isArray(path) ? path : parsePath(path);
  if (!keys.length) return value as T;
  const [k, ...rest] = keys;
  const base: any = data == null ? (/^\d+$/.test(k) ? [] : {}) : Array.isArray(data) ? [...data] : { ...(data as any) };
  base[k] = setPath(base[k], rest, value);
  return base;
}

interface Span { start: number; end: number }

/** Scanner JSON mínimo que devolve a posição (no texto) do valor no caminho pedido. */
function locate(text: string, target: string[]): Span | null {
  let i = 0;
  let found: Span | null = null;

  const ws = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const str = () => {
    const s = i;
    i++; // "
    while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
    i++;
    return JSON.parse(text.slice(s, i)) as string;
  };
  const same = (path: string[]) => path.length === target.length && path.every((p, n) => p === target[n]);

  const value = (path: string[]): void => {
    ws();
    const start = i;
    const c = text[i];
    if (c === "{") {
      i++; ws();
      if (text[i] === "}") { i++; }
      else for (;;) {
        ws();
        const key = str();
        ws(); i++; // :
        const child = [...path, key];
        value(child);
        ws();
        if (text[i] === ",") { i++; continue; }
        i++; // }
        break;
      }
    } else if (c === "[") {
      i++; ws();
      let n = 0;
      if (text[i] === "]") { i++; }
      else for (;;) {
        value([...path, String(n++)]);
        ws();
        if (text[i] === ",") { i++; continue; }
        i++; // ]
        break;
      }
    } else if (c === '"') {
      str();
    } else {
      while (i < text.length && !/[\s,\]}]/.test(text[i])) i++;
    }
    if (same(path)) found = { start, end: i };
  };

  value([]);
  return found;
}

/** Indentação usada no ficheiro (2 espaços por omissão). */
function detectIndent(text: string): string {
  const m = text.match(/\n([ \t]+)["\]{}\[]/);
  return m ? m[1] : "  ";
}

/** Espaços no início da linha onde está a posição `pos`. */
function lineIndent(text: string, pos: number): string {
  const ls = text.lastIndexOf("\n", pos - 1) + 1;
  return text.slice(ls).match(/^[ \t]*/)![0];
}

/** O valor original estava escrito numa só linha? (ex.: `"titulo": { "pt": "…", "en": "…" }`) */
function isInline(text: string, span: Span): boolean {
  return !text.slice(span.start, span.end).includes("\n");
}

function render(value: unknown, indentUnit: string, baseIndent: string, inline: boolean): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (inline) {
    // Mantém o estilo compacto do ficheiro: { "pt": "…", "en": "…" }
    const json = JSON.stringify(value);
    const isEmpty = Array.isArray(value) ? value.length === 0 : Object.keys(value as object).length === 0;
    if (isEmpty) return json;
    return Array.isArray(value)
      ? `[${(value as unknown[]).map((v) => render(v, indentUnit, baseIndent, true)).join(", ")}]`
      : `{ ${Object.entries(value as object).map(([k, v]) => `${JSON.stringify(k)}: ${render(v, indentUnit, baseIndent, true)}`).join(", ")} }`;
  }
  return JSON.stringify(value, null, indentUnit).replace(/\n/g, `\n${baseIndent}`);
}

/**
 * Altera o campo `caminhoCampo` no texto JSON `conteudo` e devolve o novo texto.
 * Só o valor alterado muda; o resto do ficheiro fica byte a byte igual.
 * Se o campo ainda não existir, o ficheiro é reescrito com a indentação detetada (fallback).
 */
export function applyChange(conteudo: string, caminhoCampo: string, novoValor: unknown): string {
  let original: unknown;
  try {
    original = JSON.parse(conteudo);
  } catch (e: any) {
    throw new ChangeError(`O ficheiro não é JSON válido: ${e.message}`);
  }
  const path = parsePath(caminhoCampo);
  if (!path.length) throw new ChangeError("Caminho do campo vazio");
  const expected = setPath(original, path, novoValor);
  const unit = detectIndent(conteudo);

  const span = locate(conteudo, path);
  let out: string;
  if (span) {
    const inline = isInline(conteudo, span);
    out = conteudo.slice(0, span.start) + render(novoValor, unit, lineIndent(conteudo, span.start), inline) + conteudo.slice(span.end);
  } else {
    const trailing = conteudo.endsWith("\n") ? "\n" : "";
    out = JSON.stringify(expected, null, unit) + trailing;
  }

  // Garantia: o resultado é exatamente o objeto esperado.
  if (JSON.stringify(JSON.parse(out)) !== JSON.stringify(expected)) {
    throw new ChangeError(`Falha interna ao alterar ${caminhoCampo}`);
  }
  return out;
}
