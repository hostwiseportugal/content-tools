/** Como identificar um elemento: pelo campo `id` (estável) ou pela posição (1 = primeiro). */
export type ListRef = {
    id: string;
} | {
    posicao: number;
};
export type ListOp = {
    tipo: "acrescentar";
    valor: unknown; /** 1 = no início; por omissão no fim. */
    posicao?: number;
} | {
    tipo: "editar";
    ref: ListRef;
    valor: unknown;
} | {
    tipo: "remover";
    ref: ListRef;
} | {
    tipo: "mover";
    ref: ListRef; /** Nova posição (1 = primeiro). */
    para: number;
};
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
export declare function findListIndex(list: unknown[], ref: ListRef): number;
/**
 * Aplica uma operação a um único elemento da lista em `caminhoLista` e devolve o novo texto.
 * `editar` só reescreve o elemento; as outras operações reescrevem a lista mantendo o estilo do ficheiro.
 */
export declare function applyListOp(conteudo: string, caminhoLista: string, op: ListOp): ListOpResult;
/** Operação inversa (para o undo), a partir do resultado de applyListOp. */
export declare function inverseListOp(op: ListOp, r: Pick<ListOpResult, "indiceAntes" | "indiceDepois" | "elementoAntes">): ListOp;
