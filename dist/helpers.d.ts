import { z, type ZodTypeAny } from "zod";
export { z };
/** Texto em PT e EN, ambos obrigatórios. Passe outro schema para limitar o tamanho, ex.: localized(z.string().max(60)). */
export declare function localized<T extends ZodTypeAny = z.ZodString>(inner?: T): z.ZodObject<{
    pt: T;
    en: T;
}, "strip", z.ZodTypeAny, z.objectUtil.addQuestionMarks<z.baseObjectOutputType<{
    pt: T;
    en: T;
}>, any> extends infer T_1 ? { [k in keyof T_1]: T_1[k]; } : never, z.baseObjectInputType<{
    pt: T;
    en: T;
}> extends infer T_2 ? { [k_1 in keyof T_2]: T_2[k_1]; } : never>;
/** Texto longo (aparece como caixa de texto no CMS). */
export declare function longText(inner?: z.ZodString): z.ZodString;
/** Percentagem entre 0 e 100. */
export declare const pct: () => z.ZodNumber;
/**
 * Caminho de imagem. Por omissão aceita caminhos do repo (src/assets/...) ou públicos (/images/...).
 * A existência do ficheiro é verificada pelo `content-tools check`.
 */
export declare function imagem(prefix?: string): z.ZodString;
/** URL https, caminho interno (/...) ou âncora (#...). */
export declare function url(): z.ZodEffects<z.ZodString, string, string>;
/** Botão: etiqueta PT/EN + destino. */
export declare function cta(maxLabel?: number): z.ZodObject<{
    label: z.ZodObject<{
        pt: z.ZodString;
        en: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        pt: string;
        en: string;
    }, {
        pt: string;
        en: string;
    }>;
    url: z.ZodEffects<z.ZodString, string, string>;
}, "strip", z.ZodTypeAny, {
    url: string;
    label: {
        pt: string;
        en: string;
    };
}, {
    url: string;
    label: {
        pt: string;
        en: string;
    };
}>;
/** Dá um label (PT) e descrição a um campo, usados no .pages.yml. */
export declare function campo<T extends ZodTypeAny>(schema: T, label: string, opts?: {
    description?: string;
    readonly?: boolean;
    hidden?: boolean;
}): T;
