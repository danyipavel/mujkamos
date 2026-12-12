import { getLocales } from "expo-localization";
import type { Locale } from "@kamos/contracts";

const strings = {
  cs: { discover: "Objevovat", friends: "Kámoši", messages: "Zprávy", profile: "Profil", welcome: "Najdi si kámoše ve svém okolí.", empty: "Tady se brzy něco objeví." },
  sk: { discover: "Objavovať", friends: "Kamaráti", messages: "Správy", profile: "Profil", welcome: "Nájdi si kamaráta vo svojom okolí.", empty: "Čoskoro tu niečo bude." },
  en: { discover: "Discover", friends: "Friends", messages: "Messages", profile: "Profile", welcome: "Find friends near you.", empty: "Something will show up here soon." },
} satisfies Record<Locale, Record<string, string>>;

export type StringKey = keyof (typeof strings)["cs"];

function currentLocale(): Locale {
  const code = getLocales()[0]?.languageCode;
  return code === "sk" || code === "en" ? code : "cs";
}

/** Dočasné překlady; v kroku 2 je nahradí sdílený balíček @kamos/i18n (i18next). */
export function t(key: StringKey): string {
  return strings[currentLocale()][key];
}
