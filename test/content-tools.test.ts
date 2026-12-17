import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  buildJsonSchema,
  buildPagesConfig,
  check,
  fill,
  generate,
  localized,
  PlaceholderError,
  renderPagesYml,
  z,
} from "../src/index.js";
import config from "./fixture/content-tools.config.js";

const FIXTURE = join(import.meta.dirname, "fixture");
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "content-tools-"));
  cpSync(FIXTURE, root, { recursive: true });
  generate(root, config);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const edit = (file: string, fn: (d: any) => void) => {
  const p = join(root, file);
  const d = JSON.parse(readFileSync(p, "utf8"));
  fn(d);
  writeFileSync(p, JSON.stringify(d, null, 2));
};

describe("generate", () => {
  it("mapeia as coleções para o Pages CMS", () => {
    const pages = buildPagesConfig(config);
    const byName = Object.fromEntries(pages.content.map((c: any) => [c.name, c]));
    expect(byName.precos).toMatchObject({ type: "file", path: "content/negocio/precos.json", format: "json" });
    expect(byName.testemunhos).toMatchObject({ type: "file", list: true });
    expect(byName.paginas).toMatchObject({ type: "collection", path: "content/paginas" });
    expect(byName.legal.format).toBe("yaml-frontmatter");
    expect(byName.legal.fields.at(-1)).toMatchObject({ name: "body", type: "rich-text" });

    const f = Object.fromEntries(byName.paginas.fields.map((x: any) => [x.name, x]));
    expect(f.titulo.type).toBe("object");
    expect(f.titulo.fields.map((x: any) => x.name)).toEqual(["pt", "en"]);
    expect(f.titulo.fields[0]).toMatchObject({ type: "string", options: { maxlength: 60 } });
    expect(f.texto.fields[0].type).toBe("text");
    expect(f.imagem).toMatchObject({ type: "image", options: { path: "src/assets/images/conteudo" } });
    expect(f.estilo).toMatchObject({ type: "select", options: { values: ["claro", "escuro"] } });
    expect(f.id).toMatchObject({ hidden: true, default: "pagina" });

    const precos = byName.precos.fields[0].fields;
    expect(precos[0].label).toBe("Comissão (%)");
    expect(precos[1].list).toBeTruthy();
    expect(byName.numeros.fields[0].label).toBe("Imóveis geridos");
  });

  it("markdown: o corpo pode ser um campo code com formato html", () => {
    const cfg = { ...config, collections: config.collections.map((c) =>
      c.kind === "markdown" ? { ...c, body: { type: "code" as const, format: "html", description: "HTML do texto legal" } } : c) };
    const legal = buildPagesConfig(cfg).content.find((c: any) => c.name === "legal");
    expect(legal.fields.at(-1)).toEqual({ name: "body", label: "Texto", type: "code", description: "HTML do texto legal", options: { format: "html" } });
  });

  it("um texto que aceita vazio (z.string() sem min) não fica obrigatório no Pages CMS", () => {
    const cfg = { ...config, collections: [{ name: "x", label: "X", kind: "singleton" as const, path: "x.json",
      schema: z.object({ sufixo: localized(z.string()), titulo: localized() }) }] };
    const f = Object.fromEntries(buildPagesConfig(cfg).content[0].fields.map((x: any) => [x.name, x]));
    expect(f.sufixo.fields[0].required).toBeUndefined();
    expect(f.titulo.fields[0].required).toBe(true);
  });

  it("escolhe um resumo legível para os itens das listas (não ids nem ícones)", () => {
    const cfg = {
      ...config,
      collections: [{
        name: "lista", label: "Lista", kind: "singleton" as const, path: "content/lista.json",
        schema: z.object({
          categorias: z.array(z.object({ id: z.string(), icone: z.string(), label: localized(), outro: z.string() })),
          stats: z.array(z.object({ prefixo: z.string(), valor: z.string() })),
        }),
      }],
    };
    const fields = buildPagesConfig(cfg).content[0].fields;
    expect(fields[0].list.collapsible.summary).toBe("{index}. {label.pt}");
    expect(fields[1].list.collapsible.summary).toBe("{index}. {valor}");
  });

  it("escreve YAML com cabeçalho e JSON Schema por coleção", () => {
    const yml = renderPagesYml(config);
    expect(yml.startsWith("# ====")).toBe(true);
    expect(yml).toContain("não editar");
    expect(parse(yml).content).toHaveLength(5);

    const js = buildJsonSchema(config);
    expect(Object.keys(js.collections)).toEqual(["precos", "numeros", "paginas", "testemunhos", "legal"]);
    expect(js.collections.testemunhos.schema.type).toBe("array");
    expect(js.collections.paginas.schema.required).toContain("titulo");
  });
});

describe("check", () => {
  it("aceita o fixture válido", () => {
    expect(check(root, config)).toEqual([]);
  });

  it("aponta ficheiro e campo de um valor inválido, em PT", () => {
    edit("content/negocio/precos.json", (d) => (d.servicoCompleto.comissao = 120));
    expect(check(root, config)).toContainEqual({
      file: "content/negocio/precos.json",
      path: "servicoCompleto.comissao",
      message: "Máximo 100 %",
    });
  });

  it("exige PT e EN", () => {
    edit("content/paginas/comissao.json", (d) => delete d.titulo.en);
    const issues = check(root, config);
    expect(issues).toContainEqual({ file: "content/paginas/comissao.json", path: "titulo.en", message: "Campo obrigatório em falta" });
  });

  it("corre os refine do schema", () => {
    edit("content/negocio/precos.json", (d) => (d.gestaoPrecos.comissao = 25));
    expect(check(root, config).map((i) => i.message)).toContain("Gestão de Preços tem de ser mais barata que Serviço Completo");
  });

  it("valida listas e enums", () => {
    edit("content/listas/testemunhos.json", (d) => (d[0].rating = 7));
    edit("content/paginas/comissao.json", (d) => (d.estilo = "neon"));
    const issues = check(root, config);
    expect(issues).toContainEqual({ file: "content/listas/testemunhos.json", path: "0.rating", message: "Valor máximo: 5" });
    expect(issues.find((i) => i.path === "estilo")?.message).toMatch(/^Valor não permitido "neon"/);
  });

  it("deteta imagens em falta", () => {
    edit("content/paginas/comissao.json", (d) => (d.imagem = "src/assets/images/conteudo/nao-existe.webp"));
    expect(check(root, config)).toContainEqual({
      file: "content/paginas/comissao.json",
      path: "imagem",
      message: "Imagem não encontrada: src/assets/images/conteudo/nao-existe.webp",
    });
  });

  it("deteta placeholders e formatos desconhecidos", () => {
    edit("content/paginas/comissao.json", (d) => {
      d.titulo.pt = "Só {{precos.naoExiste}}";
      d.texto.en = "{{numeros.imoveisGeridos|xpto}}";
    });
    const msgs = check(root, config).map((i) => `${i.path}: ${i.message}`);
    expect(msgs).toContain("titulo.pt: Placeholder desconhecido: {{precos.naoExiste}}");
    expect(msgs).toContain('texto.en: Formato desconhecido "xpto" em {{numeros.imoveisGeridos|xpto}}');
  });

  it("valida frontmatter e corpo do markdown", () => {
    writeFileSync(join(root, "content/legal/cookies.pt.md"), "---\ntitulo: Cookies\natualizado: ontem\n---\n\n");
    const msgs = check(root, config).filter((i) => i.file.endsWith("cookies.pt.md")).map((i) => `${i.path}: ${i.message}`);
    expect(msgs).toEqual(["atualizado: Data no formato AAAA-MM-DD", "body: O texto está vazio"]);
  });

  it("falha se os ficheiros gerados estiverem desatualizados", () => {
    writeFileSync(join(root, ".pages.yml"), "# editado à mão\n");
    expect(check(root, config)).toContainEqual({
      file: ".pages.yml",
      path: "",
      message: "Ficheiro gerado desatualizado. Corra: npx content-tools generate",
    });
  });
});

describe("fill", () => {
  const ctx = {
    precos: { servicoCompleto: { comissao: 19 } },
    numeros: { imoveisGeridos: 650, google: { rating: 4.3 }, renda: 1200 },
    marca: { slogan: { pt: "Olá", en: "Hello" } },
  };

  it("substitui e formata por língua", () => {
    expect(fill("Só {{precos.servicoCompleto.comissao|pct}}", ctx, "pt")).toBe("Só 19%");
    expect(fill("{{numeros.imoveisGeridos|plus}} imóveis", ctx, "pt")).toBe("650+ imóveis");
    expect(fill("{{numeros.google.rating|dec}}", ctx, "pt")).toBe("4,3");
    expect(fill("{{numeros.google.rating|dec}}", ctx, "en")).toBe("4.3");
    expect(fill("{{numeros.renda|eur}}", ctx, "en")).toBe("€1,200");
    expect(fill("{{ marca.slogan }}", ctx, "en")).toBe("Hello");
  });

  it("lança erro em placeholder desconhecido ou formato inválido", () => {
    expect(() => fill("{{precos.x}}", ctx, "pt")).toThrow(PlaceholderError);
    expect(() => fill("{{precos.servicoCompleto}}", ctx, "pt")).toThrow(PlaceholderError);
    expect(() => fill("{{numeros.renda|xpto}}", ctx, "pt")).toThrow(/Formato desconhecido/);
  });

  it("aceita formatos extra", () => {
    expect(fill("{{numeros.renda|k}}", ctx, "pt", { k: (v) => `${Number(v) / 1000}k` })).toBe("1.2k");
  });
});

describe("helpers", () => {
  it("localized exige as duas línguas não vazias", () => {
    const s = localized();
    expect(s.safeParse({ pt: "a", en: "b" }).success).toBe(true);
    expect(s.safeParse({ pt: "a", en: " " }).success).toBe(false);
    expect(z.object({ t: s }).safeParse({ t: { pt: "a" } }).success).toBe(false);
  });
});
