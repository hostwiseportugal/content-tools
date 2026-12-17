import type { ZodTypeAny } from "zod";
export type CollectionKind = "singleton" | "folder" | "list" | "markdown";
export interface FieldOverride {
    label?: string;
    description?: string;
    readonly?: boolean;
    hidden?: boolean;
}
export interface CollectionDef {
    /** Identificador técnico (também é a raiz dos placeholders, ex.: {{precos.x}}). */
    name: string;
    /** Nome que aparece no CMS (PT). */
    label: string;
    kind: CollectionKind;
    /**
     * singleton/list: caminho do ficheiro JSON (relativo à raiz do site).
     * folder/markdown: pasta com um ficheiro por entrada.
     */
    path: string;
    /** singleton/folder: schema do ficheiro; list: schema de UM item; markdown: schema do frontmatter. */
    schema: ZodTypeAny;
    /** Labels/descrições por caminho com pontos, ex.: { "hero.titulo": { label: "Título" } }. */
    fields?: Record<string, FieldOverride>;
    description?: string;
    /** Pasta/collection de onde os placeholders podem ler. Por omissão: só singletons. */
    placeholders?: boolean;
    /** Assinala campos que existem no JSON mas não no schema (o Zod ignora-os por omissão). */
    strict?: boolean;
    /**
     * Só para `kind: "markdown"`: como o Pages CMS mostra o corpo do ficheiro.
     * Por omissão `rich-text` (Markdown). Use `{ type: "code", format: "html" }` quando o corpo é HTML
     * com estrutura que o editor visual não preserva (divs com classes, tabelas, `<p>` dentro de `li`).
     */
    body?: BodyDef;
    /**
     * Singleton cujos campos também ficam na raiz dos placeholders: com `hotel` assim marcado,
     * {{capacity.eventsMax}} é o mesmo que {{hotel.capacity.eventsMax}}. Declarativo (vai para o
     * content.schema.json), ao contrário de `derived`, para o MCP saber resolver estes placeholders.
     */
    placeholderRoot?: boolean;
}
export interface BodyDef {
    type: "rich-text" | "code";
    /** rich-text: "markdown" | "html"; code: linguagem de realce (ex.: "html", "markdown"). */
    format?: string;
    label?: string;
    description?: string;
}
export interface MediaDef {
    /** Pasta no repo onde o CMS guarda as imagens. */
    input: string;
    /** Prefixo gravado no conteúdo (normalmente igual ao input para src/assets, ou "/images" para public). */
    output: string;
}
export interface ContentToolsConfig {
    collections: CollectionDef[];
    media: MediaDef;
    i18n?: {
        locales: string[];
        default?: string;
    };
    /** Pasta "public" do site, usada para verificar imagens que começam por "/". */
    publicDir?: string;
    /** Valores calculados disponíveis nos placeholders, ex.: { numeros: { anosExperiencia: ... } }. */
    derived?: (ctx: Record<string, any>) => Record<string, any>;
    /** Ficheiros gerados (relativos à raiz do site). */
    output?: {
        jsonSchema?: string;
        pagesYml?: string;
    };
}
export declare function defineConfig(config: ContentToolsConfig): ContentToolsConfig;
export declare const DEFAULT_OUTPUT: {
    jsonSchema: string;
    pagesYml: string;
};
