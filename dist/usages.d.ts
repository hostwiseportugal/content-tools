import type { ContentToolsConfig } from "./config.js";
import { type Entry } from "./context.js";
import { type Formatter } from "./fill.js";
export interface Usage {
    /** Ficheiro de conteúdo (relativo à raiz do site). */
    file: string;
    /** Caminho do campo dentro do ficheiro, ex.: "hero.titulo.pt" ou "body". */
    path: string;
    /** Língua em que a frase é mostrada. */
    lang: string;
    /** Placeholder encontrado, ex.: "precos.servicoCompleto.comissao|pct". */
    placeholder: string;
    /** Texto com placeholders, tal como está no ficheiro. */
    texto: string;
    /** Frase renderizada com o valor atual. */
    antes: string;
    /** Frase renderizada com o novo valor (igual a `antes` se não foi dado novo valor). */
    depois: string;
}
export interface FindUsagesOptions {
    /** Novo valor do facto, para calcular `depois`. */
    novoValor?: unknown;
    extraFormatters?: Record<string, Formatter>;
}
/**
 * Devolve todas as frases que usam o facto `caminhoFacto`, diretamente ({{caminho}} ou um sub-campo)
 * ou indiretamente, através de um valor derivado (ex.: anoFundacao → anosExperiencia).
 */
export declare function findUsages(config: ContentToolsConfig, entries: Entry[], caminhoFacto: string, opts?: FindUsagesOptions): Usage[];
