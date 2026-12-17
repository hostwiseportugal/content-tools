import { describe, expect, it } from "vitest";
import { applyListOp, inverseListOp, ChangeError } from "../src/index.js";

const file = `{
  "titulo": "FAQ",
  "itens": [
    { "id": "a", "pergunta": { "pt": "P1", "en": "Q1" } },
    { "id": "b", "pergunta": { "pt": "P2", "en": "Q2" } },
    { "id": "c", "pergunta": { "pt": "P3", "en": "Q3" } }
  ]
}
`;
const ids = (r: { depois: unknown[] }) => r.depois.map((x: any) => x.id);

describe("applyListOp", () => {
  it("editar só mexe no elemento (resto byte a byte igual)", () => {
    const r = applyListOp(file, "itens", { tipo: "editar", ref: { id: "b" }, valor: { id: "b", pergunta: { pt: "P2!", en: "Q2!" } } });
    expect(JSON.parse(r.conteudo).itens[1].pergunta.pt).toBe("P2!");
    expect(r.conteudo.split("\n").filter((l, i) => l !== file.split("\n")[i])).toHaveLength(1);
  });
  it("acrescentar no fim e numa posição", () => {
    expect(ids(applyListOp(file, "itens", { tipo: "acrescentar", valor: { id: "d", pergunta: { pt: "P4", en: "Q4" } } }))).toEqual(["a", "b", "c", "d"]);
    expect(ids(applyListOp(file, "itens", { tipo: "acrescentar", valor: { id: "d" }, posicao: 1 }))).toEqual(["d", "a", "b", "c"]);
  });
  it("recusa id duplicado e posição inválida", () => {
    expect(() => applyListOp(file, "itens", { tipo: "acrescentar", valor: { id: "a" } })).toThrow(ChangeError);
    expect(() => applyListOp(file, "itens", { tipo: "remover", ref: { posicao: 9 } })).toThrow(/não existe/);
    expect(() => applyListOp(file, "titulo", { tipo: "remover", ref: { posicao: 1 } })).toThrow(/não é uma lista/);
  });
  it("remover e mover por posição", () => {
    expect(ids(applyListOp(file, "itens", { tipo: "remover", ref: { posicao: 2 } }))).toEqual(["a", "c"]);
    expect(ids(applyListOp(file, "itens", { tipo: "mover", ref: { id: "c" }, para: 1 }))).toEqual(["c", "a", "b"]);
  });
  it("a operação inversa repõe o ficheiro", () => {
    const ops = [
      { tipo: "editar", ref: { id: "b" }, valor: { id: "b", x: 1 } },
      { tipo: "acrescentar", valor: { id: "z" }, posicao: 2 },
      { tipo: "remover", ref: { id: "a" } },
      { tipo: "mover", ref: { id: "a" }, para: 3 },
    ] as const;
    for (const op of ops) {
      const r = applyListOp(file, "itens", op as any);
      const back = applyListOp(r.conteudo, "itens", inverseListOp(op as any, r));
      expect(JSON.parse(back.conteudo)).toEqual(JSON.parse(file));
    }
  });
  it("listas aninhadas por caminho com índice", () => {
    const f = JSON.stringify({ planos: [{ itens: ["x", "y"] }] }, null, 2);
    const r = applyListOp(f, "planos.0.itens", { tipo: "acrescentar", valor: "z" });
    expect(JSON.parse(r.conteudo).planos[0].itens).toEqual(["x", "y", "z"]);
  });
});
