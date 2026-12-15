import { defineConfig, localized, longText, pct, imagem, cta, campo, z } from "../../src/index.js";

const precos = z.object({
  servicoCompleto: z.object({ comissao: campo(pct(), "Comissão (%)"), funcionalidades: z.array(localized()) }),
  gestaoPrecos: z.object({ comissao: pct() }),
}).refine((p) => p.gestaoPrecos.comissao < p.servicoCompleto.comissao, "Gestão de Preços tem de ser mais barata que Serviço Completo");

const numeros = z.object({
  imoveisGeridos: z.number().int().positive(),
  anoFundacao: z.number().int().min(2000),
  google: z.object({ rating: z.number().min(1).max(5), reviews: z.number().int() }),
});

const pagina = z.object({
  id: z.literal("pagina"),
  titulo: localized(z.string().trim().min(1).max(60)),
  texto: localized(longText()),
  imagem: imagem("src/assets/images/conteudo/"),
  estilo: z.enum(["claro", "escuro"]),
  cta: cta(),
});

const testemunho = z.object({
  nome: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comentario: localized(longText()),
});

const legal = z.object({ titulo: z.string().min(1), atualizado: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data no formato AAAA-MM-DD") });

export default defineConfig({
  i18n: { locales: ["pt", "en"] },
  media: { input: "src/assets/images/conteudo", output: "src/assets/images/conteudo" },
  collections: [
    { name: "precos", label: "Preços e comissões", kind: "singleton", path: "content/negocio/precos.json", schema: precos },
    { name: "numeros", label: "Números", kind: "singleton", path: "content/negocio/numeros.json", schema: numeros,
      fields: { imoveisGeridos: { label: "Imóveis geridos" } } },
    { name: "paginas", label: "Páginas", kind: "folder", path: "content/paginas", schema: pagina,
      fields: { id: { hidden: true } } },
    { name: "testemunhos", label: "Testemunhos", kind: "list", path: "content/listas/testemunhos.json", schema: testemunho },
    { name: "legal", label: "Textos legais", kind: "markdown", path: "content/legal", schema: legal },
  ],
  derived: (ctx) => ({ numeros: { ...ctx.numeros, anosExperiencia: 2026 - (ctx.numeros?.anoFundacao ?? 2026) } }),
});
