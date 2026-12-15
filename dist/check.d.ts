import { type ZodErrorMap } from "zod";
import { type CollectionDef, type ContentToolsConfig } from "./config.js";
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
export declare const errorMapPt: ZodErrorMap;
/** Lê todas as entradas de uma coleção (sem validar). */
export declare function loadCollection(root: string, col: CollectionDef, issues?: CheckIssue[]): Entry[];
/** Contexto dos placeholders: singletons (e coleções marcadas) + valores derivados. */
export declare function buildContext(config: ContentToolsConfig, entries: Entry[]): Record<string, any>;
export interface CheckOptions {
    /** Verificar se .pages.yml e content.schema.json estão em dia (por omissão: sim). */
    generated?: boolean;
    extraFormats?: string[];
}
export declare function check(root: string, config: ContentToolsConfig, opts?: CheckOptions): CheckIssue[];
export declare function formatIssues(issues: CheckIssue[]): string;
