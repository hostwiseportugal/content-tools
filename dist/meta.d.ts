import type { ZodTypeAny } from "zod";
export type FieldKind = "localized" | "image" | "longText" | "url";
export interface FieldMeta {
    kind?: FieldKind;
    label?: string;
    description?: string;
    readonly?: boolean;
    hidden?: boolean;
}
export declare function withMeta<T extends ZodTypeAny>(schema: T, meta: FieldMeta): T;
export declare function typeName(schema: ZodTypeAny): string;
export interface Unwrapped {
    schema: ZodTypeAny;
    optional: boolean;
    meta: FieldMeta;
}
/** Tira Optional/Nullable/Default/Effects/Branded/Readonly, juntando os metadados encontrados pelo caminho. */
export declare function unwrap(schema: ZodTypeAny): Unwrapped;
export declare function objectShape(schema: ZodTypeAny): Record<string, ZodTypeAny>;
/** "anoFundacao" → "Ano fundacao" (fallback quando o campo não tem label). */
export declare function humanize(name: string): string;
