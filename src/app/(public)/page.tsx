import Image from "next/image";
import Link from "next/link";
import { HiArrowRight, HiOutlineInformationCircle, HiOutlineMap, HiOutlineCalendarDays, HiOutlineUsers } from "react-icons/hi2";
import { PublicHeader } from "@/components/layout/public-header";
import { TripPreview } from "./trip-preview";

const features = [
  { title: "Jelöld be a helyeket", description: "Mentsd el a kinézett strandokat, éttermeket és látnivalókat a térképen.", icon: HiOutlineMap },
  { title: "Állítsd össze a napokat", description: "Rendezd a programokat napok szerint, hogy induláskor már tudd, mi után mi következik.", icon: HiOutlineCalendarDays },
  { title: "Hívd meg az útitársaidat", description: "Oszd meg az utat a többiekkel, hogy mindenki ugyanazt a tervet lássa.", icon: HiOutlineUsers },
];

function Start() {
  return <Link href="/regisztracio" className="inline-flex min-h-14 items-center justify-center gap-4 rounded-xl bg-action px-6 max-[360px]:gap-2 max-[360px]:px-3 max-[360px]:text-sm font-semibold text-white shadow-sm transition-colors hover:bg-action-hover">
    Megtervezem az első utam <HiArrowRight aria-hidden className="size-5" />
  </Link>;
}

export default function Home() {
  return (
    <div className="mx-auto max-w-[1512px] px-4 sm:px-7 lg:px-10">
      <PublicHeader className="py-4 sm:px-2 lg:py-5">
        <nav aria-label="Fiók" className="flex items-center gap-3 text-sm font-semibold sm:gap-6">
          <Link href="/belepes" className="px-2 py-3 hover:text-brand">Belépés</Link>
          <Link href="/regisztracio" className="rounded-xl bg-action px-4 py-3 text-white hover:bg-action-hover sm:px-5">Regisztráció</Link>
        </nav>
      </PublicHeader>
      <main>
        <section className="relative isolate grid items-center gap-10 overflow-hidden rounded-3xl px-3 py-12 sm:px-10 sm:py-16 lg:min-h-[min(70vh,680px)] lg:grid-cols-[minmax(0,1fr)_430px] lg:px-[5%] lg:py-20 xl:grid-cols-[minmax(0,1fr)_484px]">
          <Image src="/images/home-bali.webp" alt="" fill preload sizes="100vw" className="-z-20 object-cover object-[64%_bottom] lg:object-bottom" />
          <div className="absolute inset-0 -z-10 bg-linear-to-b from-[#04192c]/85 via-[#06243a]/50 to-transparent lg:bg-linear-to-r lg:from-[#04192c]/85 lg:via-[#06243a]/45 lg:to-transparent" />
          <div className="text-white">
            <h1 className="text-[clamp(2rem,7.8vw,4.6rem)] leading-[1.07] font-bold tracking-[-.05em] lg:text-[clamp(2.6rem,4.4vw,4.6rem)]">Merre csavargunk<br />legközelebb?</h1>
            <p className="mt-6 max-w-[29em] text-base leading-relaxed text-white sm:text-lg xl:text-xl">A mentett helyektől a napi programokig egyetlen közös útitervben láthatjátok az egész utazást.</p>
            <div className="mt-8"><Start /></div>
          </div>
          <TripPreview />
          <details className="absolute right-2 bottom-1 text-white">
            <summary aria-label="Fotó forrása" title="Fotó forrása" className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-black/40 hover:bg-black/65 [&::-webkit-details-marker]:hidden">
              <HiOutlineInformationCircle aria-hidden className="size-5" />
            </summary>
            <div className="absolute right-0 bottom-11 w-64 rounded-xl bg-surface p-3 text-xs leading-relaxed text-foreground shadow-lg">
              Fotó: <a className="underline" href="https://commons.wikimedia.org/wiki/File:Kelingking_Beach.jpg">Kelingking Beach – Siapus</a>
              {" · "}<a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a> (átméretezett képkivágás)
            </div>
          </details>
        </section>
        <section aria-label="Így tervezhetsz a Csavargóval" className="grid gap-8 px-2 py-12 sm:px-[5%] md:grid-cols-3 lg:gap-14 lg:py-16">
          {features.map(({ title, description, icon: Icon }) => (
            <article key={title}>
              <Icon className="mb-4 size-8 text-action dark:text-brand" aria-hidden />
              <h2 className="text-xl font-bold tracking-tight">{title}</h2>
              <p className="mt-2 leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
            </article>
          ))}
        </section>
        <section className="mb-8 flex flex-wrap items-center justify-between gap-6 rounded-3xl border border-border bg-surface px-[5%] py-10">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Van már egy hely, ahová eljutnál?</h2>
          <Start />
        </section>
      </main>
    </div>
  );
}

