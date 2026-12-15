import { type ZodErrorMap } from "zod";
import { type CollectionDef, type ContentToolsConfig } from "./config.js";
import { buildContext, type Entry } from "./context.js";
export { buildContext, type Entry };
export interface CheckIssue {
    file: string;
    path: string;
    message: string;
}
/** Mensagens do Zod em PT-PT. */
export declare const errorMapPt: ZodErrorMap;
/** Lê todas as entradas de uma coleção (sem validar). */
export declare function loadCollection(root: string, col: CollectionDef, issues?: CheckIssue[]): Entry[];
/** Lê todas as entradas de todas as coleções (sem validar). */
export declare function loadEntries(root: string, config: ContentToolsConfig, issues?: CheckIssue[]): Entry[];
export interface CheckOptions {
    /** Verificar se .pages.yml e content.schema.json estão em dia (por omissão: sim). */
    generated?: boolean;
    extraFormats?: string[];
}
export declare function check(root: string, config: ContentToolsConfig, opts?: CheckOptions): CheckIssue[];
export declare function formatIssues(issues: CheckIssue[]): string;
