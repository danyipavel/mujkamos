import Link from "next/link";
import { notFound } from "next/navigation";
import { LOCALES, Locale } from "@kamos/contracts";
import { getDictionary } from "@/i18n/dictionaries";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const parsed = Locale.safeParse((await params).lang);
  if (!parsed.success) notFound();
  const t = getDictionary(parsed.data);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <nav aria-label="Jazyk" className="flex gap-3 text-sm">
        {LOCALES.map((l) => (
          <Link key={l} href={`/${l}`} aria-current={l === parsed.data ? "page" : undefined} className="underline-offset-4 hover:underline">
            {l.toUpperCase()}
          </Link>
        ))}
      </nav>
      <h1 className="text-5xl font-bold">{t.title}</h1>
      <p className="max-w-xl text-xl">{t.tagline}</p>
      <a href="#waitlist" className="rounded-full bg-emerald-700 px-6 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2">
        {t.cta}
      </a>
      <p className="text-sm">{t.adults} {t.soon}</p>
    </main>
  );
}
