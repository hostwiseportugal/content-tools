export declare const PLACEHOLDER_RE: RegExp;
export type Formatter = (value: unknown, lang: string) => string;
export declare const formatters: Record<string, Formatter>;
export declare class PlaceholderError extends Error {
}
/** Devolve o valor de um caminho ("precos.servicoCompleto.comissao") no contexto, já na língua pedida. */
export declare function lookup(ctx: Record<string, any>, path: string, lang: string): unknown;
/**
 * Substitui os placeholders. Um placeholder desconhecido lança erro (o build tem de falhar,
 * nunca publicar "{{…}}" no site).
 */
export declare function fill(text: string, ctx: Record<string, any>, lang: string, extraFormatters?: Record<string, Formatter>): string;
/** Lista os placeholders de um texto. */
export declare function placeholders(text: string): {
    path: string;
    format?: string;
}[];
