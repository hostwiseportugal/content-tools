import { describe, expect, it } from "vitest";
import { z } from "zod";
import { buildContext, buildJsonSchema, factAliases, fill, findUsages, type ContentToolsConfig, type Entry } from "../src/index.js";

// Caso do casa-noronha-lima: os campos de `hotel` são usados na raiz ({{capacity.eventsMax}}).
const config: ContentToolsConfig = {
  i18n: { locales: ["pt", "en"] },
  media: { input: "public/images", output: "/images" },
  collections: [
    { name: "hotel", label: "Hotel", kind: "singleton", path: "content/site/hotel.json", schema: z.any(), placeholderRoot: true },
    { name: "paginas", label: "Páginas", kind: "folder", path: "content/pages", schema: z.any() },
  ],
};
const entries: Entry[] = [
  { collection: "hotel", file: "content/site/hotel.json", data: { capacity: { eventsMax: 60, rooms: 10 }, contacts: { phoneDisplay: "308 804 682" } } },
  {
    collection: "paginas",
    file: "content/pages/events.json",
    data: {
      hero: { titulo: { pt: "Até {{capacity.eventsMax}} convidados", en: "Up to {{capacity.eventsMax}} guests" } },
      faq: [{ resposta: { pt: "Ligue {{contacts.phoneDisplay}}", en: "Call {{contacts.phoneDisplay}}" } }],
      quartos: { pt: "{{hotel.capacity.rooms}} quartos", en: "{{hotel.capacity.rooms}} rooms" },
    },
  },
];

describe("placeholderRoot", () => {
  it("põe os campos na raiz do contexto, sem perder o nome da coleção", () => {
    const ctx = buildContext(config, entries);
    expect(fill("{{capacity.eventsMax}} / {{hotel.capacity.eventsMax}}", ctx, "pt")).toBe("60 / 60");
  });

  it("factAliases liga os dois caminhos", () => {
    expect(factAliases(config, "hotel.capacity.eventsMax")).toEqual(["hotel.capacity.eventsMax", "capacity.eventsMax"]);
    expect(factAliases(config, "paginas.x")).toEqual(["paginas.x"]);
  });

  it("findUsages encontra as frases com o placeholder na raiz, em PT e EN, com o novo valor", () => {
    const u = findUsages(config, entries, "hotel.capacity.eventsMax", { novoValor: 70 });
    expect(u.map((x) => [x.lang, x.antes, x.depois])).toEqual([
      ["pt", "Até 60 convidados", "Até 70 convidados"],
      ["en", "Up to 60 guests", "Up to 70 guests"],
    ]);
  });

  it("findUsages encontra também o caminho completo e outros campos do hotel", () => {
    expect(findUsages(config, entries, "hotel.capacity.rooms", { novoValor: 11 }).map((x) => x.depois)).toEqual(["11 quartos", "11 rooms"]);
    expect(findUsages(config, entries, "hotel.contacts.phoneDisplay").length).toBe(2);
  });

  it("vai para o content.schema.json", () => {
    const js = buildJsonSchema(config);
    expect(js.collections.hotel.placeholderRoot).toBe(true);
    expect(js.collections.paginas.placeholderRoot).toBeUndefined();
  });
});
