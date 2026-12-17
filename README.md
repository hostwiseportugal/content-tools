# content-tools

Ferramentas comuns aos sites Host Wise. A partir dos **schemas Zod** de cada site:

- `content-tools generate` escreve:
  - `content.schema.json`: JSON Schema de cada coleção, usado pelo MCP;
  - `.pages.yml`: configuração do Pages CMS.

  Os dois ficheiros são **gerados** e não se editam à mão.
- `content-tools check` faz quatro verificações:
  - valida todo o conteúdo contra os schemas, com mensagens em PT-PT que indicam o ficheiro e o campo;
  - confirma que as imagens referidas existem e que o caminho está em NFC (acentos compostos);
  - confirma que os placeholders `{{colecao.campo}}` resolvem;
  - confirma que os ficheiros gerados estão em dia;
  - com `strict: true` numa coleção, assinala campos do JSON que o schema não conhece;
  - recusa ficheiros separados por língua (`*.pt.json` / `*.en.json`): PT e EN vivem no mesmo ficheiro (D15).

  Usa-se no `prebuild`: se falhar, o deploy na Vercel falha e a produção fica como estava.
- `fill(texto, ctx, lang)` substitui os placeholders em runtime.

Não depende de Astro nem de Next, por isso serve os dois.

## Instalação num site (D17, opção A)

O código-fonte vive em `mcp-all-sites/packages/content-tools`. Cada versão é publicada no repo público `hostwiseportugal/content-tools`, com `dist/` já compilado, pelo script `scripts/publish-content-tools.sh`. Os sites instalam uma tag:

```jsonc
// package.json do site
"devDependencies": {
  "content-tools": "github:hostwiseportugal/content-tools#v0.2.0"
},
"scripts": {
  "prebuild": "content-tools check"
}
```

Funciona com npm e no build da Vercel sem tokens, porque o repo é público. Para atualizar um site, muda a tag.

## Configuração (`content-tools.config.ts` na raiz do site)

```ts
import { defineConfig, localized, longText, pct, imagem, cta, campo, z } from "content-tools";

const precos = z.object({
  servicoCompleto: z.object({ comissao: campo(pct(), "Comissão (%)") }),
});

export default defineConfig({
  i18n: { locales: ["pt", "en"] },
  media: { input: "src/assets/images/conteudo", output: "src/assets/images/conteudo" },
  collections: [
    { name: "precos", label: "Preços e comissões", kind: "singleton", path: "src/content/negocio/precos.json", schema: precos },
    { name: "paginas", label: "Páginas", kind: "folder", path: "src/content/paginas", schema: pagina,
      fields: { "hero.titulo": { label: "Título principal" } } },
    { name: "testemunhos", label: "Testemunhos", kind: "list", path: "src/content/listas/testemunhos.json", schema: testemunho },
    { name: "legal", label: "Textos legais", kind: "markdown", path: "src/content/legal", schema: frontmatter },
  ],
  derived: (ctx) => ({ numeros: { ...ctx.numeros, anosExperiencia: new Date().getFullYear() - ctx.numeros.anoFundacao } }),
});
```

**Tipos de coleção (`kind`)**

| `kind` | O que é | Pages CMS |
|---|---|---|
| `singleton` | Um ficheiro JSON | `type: file` |
| `list` | Um ficheiro JSON com um array; o `schema` descreve **um** item | `type: file` + `list: true` |
| `folder` | Uma pasta com um JSON por entrada | `type: collection` |
| `markdown` | Uma pasta de `.md`; o `schema` descreve o frontmatter | `yaml-frontmatter` + campo `body` |

**Helpers**

| Helper | Para quê |
|---|---|
| `localized(inner?)` | `{ pt, en }`, ambos obrigatórios e não vazios |
| `longText()` | Mostrado como caixa de texto |
| `pct()` | Percentagem de 0 a 100 |
| `imagem(prefixo?)` | Caminho de imagem; a existência é verificada no `check` |
| `url()` | `https://`, `/caminho`, `#âncora`, `mailto:` ou `tel:` |
| `cta()` | Botão: etiqueta PT/EN + destino |
| `campo(schema, label, {description, readonly, hidden})` | Dá label e opções a um campo |

Os labels também se podem dar por caminho em `fields`, como no exemplo acima. Sem label, o nome técnico é "humanizado" (sem acentos), por isso convém dar labels PT a tudo o que o CEO vê.

**Corpo dos `markdown`:** por omissão é um campo `rich-text` (Markdown). Se o corpo for HTML com estrutura que o editor visual não preserva (divs com classes, tabelas, `<p>` em `li`), use `body: { type: "code", format: "html", description: "…" }`. Assim o Pages CMS mostra um editor de HTML e grava o texto tal e qual.

**Pages CMS:** o schema da raiz de cada coleção tem de ser `z.object`. Não são suportados `discriminatedUnion` nem `union`: use um singleton por página. `z.record` aparece como editor de JSON.

## Placeholders

O texto do conteúdo pode referir factos de negócio, que ficam assim num só sítio:

```
"Apenas {{precos.servicoCompleto.comissao|pct}} de comissão"   → "Apenas 19% de comissão"
"Gerimos {{numeros.imoveisGeridos|plus}} imóveis"             → "Gerimos 650+ imóveis"
```

- O contexto são os **singletons**, mais as coleções com `placeholders: true` e os valores de `derived`.
- Formatos: `pct`, `plus`, `num`, `eur`, `dec`. Há mais via `fill(..., extraFormatters)`.
- Um placeholder desconhecido **lança erro**: nunca se publica `{{…}}`.
- **`placeholderRoot: true`** (só em singletons) põe os campos dessa coleção também na raiz do contexto: com `hotel` marcado, `{{capacity.eventsMax}}` = `{{hotel.capacity.eventsMax}}`. Fica no `content.schema.json`, por isso o MCP resolve estes placeholders e lista o impacto (`findUsages`). Use isto em vez de espalhar a coleção em `derived`.

```ts
import { fill } from "content-tools/fill"; // sem dependências de Node; serve no runtime
fill(pagina.hero.titulo.pt, ctx, "pt");
```

## Para o MCP: alterar, medir impacto e mostrar diffs

```ts
import { applyChange, findUsages, diffLegivel, loadEntries } from "content-tools";

// 1. Alterar um campo com o diff mais pequeno possível (o resto do ficheiro fica igual, byte a byte).
const novo = applyChange(textoDoFicheiro, "servicoCompleto.comissao", 18);

// 2. Que frases do site mudam? (inclui usos indiretos por valores derivados)
const usos = findUsages(config, loadEntries(root, config), "precos.servicoCompleto.comissao", { novoValor: 18 });
// → [{ file, path: "titulo.pt", lang: "pt", antes: "Apenas 19% de comissão", depois: "Apenas 18% de comissão" }, …]

// 3. Diff legível em PT, com os labels do schema.
const { texto } = diffLegivel(antes, depois, colecao.schema, { fields: colecao.fields });
// • Serviço Completo › Comissão (%): 19 → 18
// • Título (EN): "Only 19% commission" → "Only 18% commission"
```

- `applyChange(conteudo, caminho, valor)`: caminhos `a.b.pt`, `lista[0].nome` ou `lista.0.nome`. Mantém o estilo inline (`{ "pt": …, "en": … }`) ou multilinha do valor original. Um campo novo obriga a reescrever o ficheiro com a indentação detetada. Valida sempre o resultado.
- `findUsages(config, entries, facto, { novoValor })`: um facto "pai" (ex.: `numeros`) apanha todos os sub-campos. `antes`/`depois` vêm já renderizados, na língua da frase.
- `diffLegivel(antes, depois, schema?, { lang, fields })`: `lang: "pt"` mostra só as alterações em PT. Um item novo numa lista aparece como uma só alteração.
- `applyListOp(conteudo, caminhoLista, op)` (v0.3): mexe num só elemento de uma lista (D36, L1). `op` é `{ tipo: "acrescentar", valor, posicao? }`, `{ tipo: "editar", ref, valor }`, `{ tipo: "remover", ref }` ou `{ tipo: "mover", ref, para }`. `ref` é `{ id }` (campo `id` do elemento) ou `{ posicao }`, a contar de 1. `editar` só reescreve o elemento. Devolve também a lista antes e depois e os índices afetados; `inverseListOp(op, resultado)` dá a operação que desfaz (undo).
- `getPath`, `setPath` e `parsePath` ajudam a ler e alterar valores por caminho sem mexer no original.

## Desenvolvimento

```sh
npm install
npm test          # vitest, com o site de teste em test/fixture
npm run build     # compila para dist/
```
