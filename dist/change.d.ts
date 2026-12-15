export declare class ChangeError extends Error {
}
/** "hero.titulo.pt", "itens[0].nome" ou "itens.0.nome" → ["hero","titulo","pt"] / ["itens","0","nome"]. */
export declare function parsePath(path: string): string[];
/** Lê um valor por caminho. */
export declare function getPath(data: any, path: string | string[]): unknown;
/** Devolve uma cópia com o valor no caminho alterado (cria objetos intermédios se faltarem). */
export declare function setPath<T>(data: T, path: string | string[], value: unknown): T;
/**
 * Altera o campo `caminhoCampo` no texto JSON `conteudo` e devolve o novo texto.
 * Só o valor alterado muda; o resto do ficheiro fica byte a byte igual.
 * Se o campo ainda não existir, o ficheiro é reescrito com a indentação detetada (fallback).
 */
export declare function applyChange(conteudo: string, caminhoCampo: string, novoValor: unknown): string;
