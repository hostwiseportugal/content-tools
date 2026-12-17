// Operações sobre UM elemento de uma lista num ficheiro JSON (acrescentar, editar, remover, mover),
// sem reenviar a lista inteira (D36, L1). Reutiliza o applyChange para manter o diff pequeno.
// Sem dependências de Node.
import { applyChange, ChangeError, getPath, parsePath } from "./change.js";

/** Como identificar um elemento: pelo campo `id` (estável) ou pela posição (1 = primeiro). */
export type ListRef = { id: string } | { posicao: number };

export type ListOp =
  | { tipo: "acrescentar"; valor: unknown; /** 1 = no início; por omissão no fim. */ posicao?: number }
  | { tipo: "editar"; ref: ListRef; valor: unknown }
  | { tipo: "remover"; ref: ListRef }
  | { tipo: "mover"; ref: ListRef; /** Nova posição (1 = primeiro). */ para: number };

export interface ListOpResult {
  /** Novo texto do ficheiro. */
  conteudo: string;
  /** Lista antes e depois (para o diff e para o undo). */
  antes: unknown[];
  depois: unknown[];
  /** Índice (0-based) do elemento afetado, antes e depois da operação. */
  indiceAntes: number | null;
  indiceDepois: number | null;
  /** Elemento afetado, antes e depois (undefined se não existia / deixou de existir). */
  elementoAntes?: unknown;
  elementoDepois?: unknown;
}

/** Índice (0-based) do elemento referido, ou erro em PT se não existir. */
export function findListIndex(list: unknown[], ref: ListRef): number {
  if ("id" in ref) {
    const i = list.findIndex((el) => el !== null && typeof el === "object" && (el as Record<string, unknown>).id === ref.id);
    if (i === -1) throw new ChangeError(`Não existe nenhum elemento com o identificador "${ref.id}".`);
    return i;
  }
  const i = ref.posicao - 1;
  if (!Number.isInteger(ref.posicao) || i < 0 || i >= list.length) {
    throw new ChangeError(`A posição ${ref.posicao} não existe: a lista tem ${list.length} elemento(s).`);
  }
  return i;
}

/**
 * Aplica uma operação a um único elemento da lista em `caminhoLista` e devolve o novo texto.
 * `editar` só reescreve o elemento; as outras operações reescrevem a lista mantendo o estilo do ficheiro.
 */
export function applyListOp(conteudo: string, caminhoLista: string, op: ListOp): ListOpResult {
  let data: unknown;
  try {
    data = JSON.parse(conteudo);
  } catch (e: any) {
    throw new ChangeError(`O ficheiro não é JSON válido: ${e.message}`);
  }
  const path = parsePath(caminhoLista);
  const current = getPath(data, path);
  if (!Array.isArray(current)) throw new ChangeError(`O campo ${caminhoLista} não é uma lista.`);
  const antes = current as unknown[];

  switch (op.tipo) {
    case "editar": {
      const i = findListIndex(antes, op.ref);
      const out = applyChange(conteudo, [...path, String(i)].join("."), op.valor);
      const depois = antes.map((el, n) => (n === i ? op.valor : el));
      return { conteudo: out, antes, depois, indiceAntes: i, indiceDepois: i, elementoAntes: antes[i], elementoDepois: op.valor };
    }
    case "acrescentar": {
      const pos = op.posicao === undefined ? antes.length : op.posicao - 1;
      if (!Number.isInteger(pos) || pos < 0 || pos > antes.length) {
        throw new ChangeError(`A posição ${op.posicao} não existe: pode ir de 1 a ${antes.length + 1}.`);
      }
      const v = op.valor as Record<string, unknown> | null;
      if (v && typeof v === "object" && "id" in v && antes.some((el) => (el as Record<string, unknown> | null)?.id === v.id)) {
        throw new ChangeError(`Já existe um elemento com o identificador "${String(v.id)}".`);
      }
      const depois = [...antes.slice(0, pos), op.valor, ...antes.slice(pos)];
      return { conteudo: applyChange(conteudo, caminhoLista, depois), antes, depois, indiceAntes: null, indiceDepois: pos, elementoDepois: op.valor };
    }
    case "remover": {
      const i = findListIndex(antes, op.ref);
      const depois = antes.filter((_, n) => n !== i);
      return { conteudo: applyChange(conteudo, caminhoLista, depois), antes, depois, indiceAntes: i, indiceDepois: null, elementoAntes: antes[i] };
    }
    case "mover": {
      const i = findListIndex(antes, op.ref);
      const to = op.para - 1;
      if (!Number.isInteger(op.para) || to < 0 || to >= antes.length) {
        throw new ChangeError(`A posição ${op.para} não existe: a lista tem ${antes.length} elemento(s).`);
      }
      const rest = antes.filter((_, n) => n !== i);
      const depois = [...rest.slice(0, to), antes[i], ...rest.slice(to)];
      return { conteudo: applyChange(conteudo, caminhoLista, depois), antes, depois, indiceAntes: i, indiceDepois: to, elementoAntes: antes[i], elementoDepois: antes[i] };
    }
  }
}

/** Operação inversa (para o undo), a partir do resultado de applyListOp. */
export function inverseListOp(op: ListOp, r: Pick<ListOpResult, "indiceAntes" | "indiceDepois" | "elementoAntes">): ListOp {
  switch (op.tipo) {
    case "editar":
      return { tipo: "editar", ref: { posicao: r.indiceDepois! + 1 }, valor: r.elementoAntes };
    case "acrescentar":
      return { tipo: "remover", ref: { posicao: r.indiceDepois! + 1 } };
    case "remover":
      return { tipo: "acrescentar", valor: r.elementoAntes, posicao: r.indiceAntes! + 1 };
    case "mover":
      return { tipo: "mover", ref: { posicao: r.indiceDepois! + 1 }, para: r.indiceAntes! + 1 };
  }
}
