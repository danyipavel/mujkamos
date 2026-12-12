import type { Locale } from "@kamos/contracts";

const dictionaries = {
  cs: { title: "Kámoš", tagline: "Najdi si kámoše ve svém okolí. Podle zájmů, ne podle vzhledu.", cta: "Chci se přidat", adults: "Jen pro lidi od 18 let.", soon: "Brzy v Praze, Brně a Bratislavě." },
  sk: { title: "Kámoš", tagline: "Nájdi si kamaráta vo svojom okolí. Podľa záujmov, nie podľa vzhľadu.", cta: "Chcem sa pridať", adults: "Len pre ľudí od 18 rokov.", soon: "Čoskoro v Prahe, Brne a Bratislave." },
  en: { title: "Kámoš", tagline: "Find friends near you. Based on shared interests, not looks.", cta: "I want to join", adults: "Adults only (18+).", soon: "Coming soon to Prague, Brno and Bratislava." },
} satisfies Record<Locale, Record<string, string>>;

export type Dictionary = (typeof dictionaries)["cs"];

/** Dočasné překlady; později je nahradí sdílený balíček @kamos/i18n (i18next). */
export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
