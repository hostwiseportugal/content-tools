import type { ZodTypeAny } from "zod";
import type { FieldOverride } from "./config.js";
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
/**
 * Compara dois valores de uma entrada (ex.: o JSON antes e depois da proposta) e descreve as
 * diferenças campo a campo, com os labels PT do schema.
 */
export declare function diffLegivel(antes: unknown, depois: unknown, schema?: ZodTypeAny, opts?: DiffOptions): DiffLegivel;
