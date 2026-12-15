import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyChange,
  ChangeError,
  check,
  diffLegivel,
  findUsages,
  generate,
  getPath,
  loadEntries,
  parsePath,
  setPath,
} from "../src/index.js";
import config from "./fixture/content-tools.config.js";

const FIXTURE = join(import.meta.dirname, "fixture");
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "content-tools-v02-"));
  cpSync(FIXTURE, root, { recursive: true });
  generate(root, config);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const read = (f: string) => readFileSync(join(root, f), "utf8");
const edit = (file: string, fn: (d: any) => void) => {
  const d = JSON.parse(read(file));
  fn(d);
  writeFileSync(join(root, file), JSON.stringify(d, null, 2));
};
const pagina = () => config.collections.find((c) => c.name === "paginas")!;

describe("check v0.2", () => {
  it("rejeita caminhos de imagem que não estão em NFC", () => {
    const nfd = "src/assets/images/conteudo/hero.webp".replace("hero", "héro"); // "é" decomposto
    edit("content/paginas/comissao.json", (d) => (d.imagem = nfd));
    expect(check(root, config).find((i) => i.path === "imagem")?.message).toMatch(/não está em NFC/);
  });

  it("strict: assinala campos desconhecidos (também em objetos e listas aninhados)", () => {
    edit("content/paginas/comissao.json", (d) => {
      d.campoAntigo = "x";
      d.titulo.fr = "Bonjour";
      d.cta.extra = 1;
    });
    // Sem strict: ignorados, como antes.
    expect(check(root, config).filter((i) => i.message.startsWith("Campo desconhecido"))).toEqual([]);

    const strictConfig = { ...config, collections: config.collections.map((c) => (c.name === "paginas" ? { ...c, strict: true } : c)) };
    generate(root, strictConfig);
    const unknown = check(root, strictConfig).filter((i) => i.message.startsWith("Campo desconhecido")).map((i) => i.path);
    expect(unknown.sort()).toEqual(["campoAntigo", "cta.extra", "titulo.fr"]);
  });

  it("dá erro claro para ficheiros separados por língua", () => {
    writeFileSync(join(root, "content/paginas/home.pt.json"), "{}");
    expect(check(root, config)).toContainEqual(
      expect.objectContaining({ file: "content/paginas/home.pt.json", message: expect.stringMatching(/separado por língua/) }),
    );
    renameSync(join(root, "content/negocio/numeros.json"), join(root, "content/negocio/numeros.pt.json"));
    expect(check(root, config).find((i) => i.file === "content/negocio/numeros.json")?.message).toMatch(/separado por língua/);
  });
});

describe("applyChange", () => {
  const original = `{
  "id": "pagina",
  "titulo": { "pt": "Olá", "en": "Hello" },
  "lista": [
    { "nome": "A", "n": 1 },
    { "nome": "B", "n": 2 }
  ],
  "obj": {
    "x": 1,
    "y": "dois"
  },
  "texto": "com \\"aspas\\" e \\\\ barra"
}
`;

  it("altera só o valor pedido (diff mínimo, mesma ordem e formatação)", () => {
    const out = applyChange(original, "titulo.en", "Hi there");
    expect(out).toBe(original.replace('"en": "Hello"', '"en": "Hi there"'));
  });

  it("aceita caminhos com índices e números", () => {
    expect(applyChange(original, "lista[1].n", 20)).toBe(original.replace('"n": 2', '"n": 20'));
    expect(applyChange(original, "lista.0.nome", "Z")).toBe(original.replace('"nome": "A"', '"nome": "Z"'));
  });

  it("escapa strings e lida com strings que já tinham escapes", () => {
    const out = applyChange(original, "texto", 'novo "valor"');
    expect(JSON.parse(out).texto).toBe('novo "valor"');
    expect(out.split("\n").filter((l, i) => l !== original.split("\n")[i])).toHaveLength(1);
  });

  it("objetos: mantém o estilo inline ou multilinha do original", () => {
    const inline = applyChange(original, "titulo", { pt: "A", en: "B" });
    expect(inline).toContain('"titulo": { "pt": "A", "en": "B" },');
    const multi = applyChange(original, "obj", { x: 2, y: "três" });
    expect(multi).toContain('"obj": {\n    "x": 2,\n    "y": "três"\n  },');
  });

  it("campo novo: reescreve com a indentação detetada e mantém o JSON certo", () => {
    const out = applyChange(original, "obj.z", true);
    expect(JSON.parse(out).obj).toEqual({ x: 1, y: "dois", z: true });
    expect(out.endsWith("\n")).toBe(true);
  });

  it("erros claros", () => {
    expect(() => applyChange("{ nope", "a", 1)).toThrow(ChangeError);
    expect(() => applyChange(original, "", 1)).toThrow(/vazio/);
  });

  it("helpers de caminho", () => {
    expect(parsePath("a.b[2].c")).toEqual(["a", "b", "2", "c"]);
    expect(getPath({ a: [{ b: 1 }] }, "a[0].b")).toBe(1);
    const src = { a: { b: 1 } };
    const copy = setPath(src, "a.c", 2);
    expect(copy).toEqual({ a: { b: 1, c: 2 } });
    expect(src).toEqual({ a: { b: 1 } });
  });
});

describe("findUsages", () => {
  it("lista as frases que usam um facto, com antes e depois", () => {
    const entries = loadEntries(root, config);
    const u = findUsages(config, entries, "precos.servicoCompleto.comissao", { novoValor: 18 });
    expect(u.map((x) => `${x.file}#${x.path}`)).toEqual(["content/paginas/comissao.json#titulo.pt", "content/paginas/comissao.json#titulo.en"]);
    expect(u[0]).toMatchObject({ lang: "pt", antes: "Apenas 19% de comissão", depois: "Apenas 18% de comissão" });
    expect(u[1]).toMatchObject({ lang: "en", antes: "Only 19% commission", depois: "Only 18% commission" });
  });

  it("inclui usos indiretos através de valores derivados", () => {
    const entries = loadEntries(root, config);
    const u = findUsages(config, entries, "numeros.anoFundacao", { novoValor: 2015 });
    expect(u).toHaveLength(1);
    expect(u[0]).toMatchObject({ path: "texto.pt", placeholder: "numeros.anosExperiencia" });
    expect(u[0].antes).toContain("há 10 anos");
    expect(u[0].depois).toContain("há 11 anos");
  });

  it("um objeto pai apanha os sub-campos; sem novo valor, antes = depois", () => {
    const entries = loadEntries(root, config);
    const u = findUsages(config, entries, "numeros");
    expect(u.map((x) => `${x.path} ${x.placeholder}`).sort()).toEqual([
      "texto.en numeros.imoveisGeridos|plus",
      "texto.pt numeros.anosExperiencia",
      "texto.pt numeros.imoveisGeridos|plus",
    ]);
    expect(u.every((x) => x.antes === x.depois)).toBe(true);
  });

  it("devolve vazio para factos que ninguém usa", () => {
    expect(findUsages(config, loadEntries(root, config), "numeros.google.reviews", { novoValor: 800 })).toEqual([]);
  });
});

describe("diffLegivel", () => {
  const antes = JSON.parse(readFileSync(join(FIXTURE, "content/paginas/comissao.json"), "utf8"));

  it("usa os labels do schema, marca a língua e descreve o tipo de alteração", () => {
    const depois = structuredClone(antes);
    depois.titulo.en = "Just 19% commission";
    depois.estilo = "escuro";
    depois.cta.label.pt = "Pedir proposta";
    const d = diffLegivel(antes, depois, pagina().schema, { fields: pagina().fields });
    expect(d.alteracoes.map((a) => a.label)).toEqual(["Titulo (EN)", "Estilo", "Cta › Label (PT)"]);
    expect(d.texto).toContain('• Titulo (EN): "Only {{precos.servicoCompleto.comissao|pct}} commission" → "Just 19% commission"');
    expect(d.alteracoes.every((a) => a.tipo === "alterado")).toBe(true);
  });

  it("labels de campo() e de `fields` têm prioridade; listas numeradas a partir de 1", () => {
    const precosCol = config.collections.find((c) => c.name === "precos")!;
    const a = JSON.parse(readFileSync(join(FIXTURE, "content/negocio/precos.json"), "utf8"));
    const b = structuredClone(a);
    b.servicoCompleto.comissao = 18;
    b.servicoCompleto.funcionalidades.push({ pt: "Check-in", en: "Check-in" });
    const d = diffLegivel(a, b, precosCol.schema);
    expect(d.alteracoes[0]).toMatchObject({ label: "Servico Completo › Comissão (%)", antes: 19, depois: 18 });
    // Um item novo numa lista é uma só alteração, com o item inteiro.
    expect(d.alteracoes.slice(1)).toEqual([
      { caminho: "servicoCompleto.funcionalidades.1", label: "Servico Completo › Funcionalidades › #2", tipo: "adicionado", antes: undefined, depois: { pt: "Check-in", en: "Check-in" } },
    ]);
    expect(d.texto).toContain('• Servico Completo › Funcionalidades › #2: adicionado {"pt":"Check-in","en":"Check-in"}');
  });

  it("filtra por língua e diz quando não há alterações", () => {
    const depois = structuredClone(antes);
    depois.titulo.en = "x";
    expect(diffLegivel(antes, depois, pagina().schema, { lang: "pt" }).texto).toBe("Sem alterações.");
    expect(diffLegivel(antes, antes).texto).toBe("Sem alterações.");
  });
});
