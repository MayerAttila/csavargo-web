"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { HiOutlineInformationCircle, HiOutlineMapPin } from "react-icons/hi2";
import { getTripCover } from "@/lib/api";
import { getSharedTripCover } from "@/lib/trip-invitations-api";

export function TripCardCover({ slug, sharedId, children, className = "aspect-video" }: {
  slug?: string; sharedId?: string; children?: ReactNode; className?: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [failedImageUrl, setFailedImageUrl] = useState<string>();
  const { data } = useQuery({
    queryKey: ["trip-cover", sharedId ? "shared" : "owner", sharedId ?? slug],
    queryFn: ({ signal }) => sharedId ? getSharedTripCover(sharedId, signal) : slug ? getTripCover(slug, signal) : null,
    enabled: Boolean(sharedId || slug) && (nearViewport || (typeof window !== "undefined" && typeof IntersectionObserver === "undefined")),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (nearViewport || !viewport.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setNearViewport(true);
    }, { rootMargin: "160px" });
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [nearViewport]);

  const cover = data?.imageUrl === failedImageUrl ? null : data;
  return <div ref={viewport} className={`relative overflow-hidden bg-linear-to-br from-sky-100 to-blue-200 dark:from-slate-700 dark:to-blue-950 ${className}`}>
    <HiOutlineMapPin aria-hidden="true" className="absolute top-1/2 left-1/2 size-12 -translate-1/2 text-blue-700/70 dark:text-blue-200/80" />
    {cover && <>
      <Image
        src={cover.imageUrl}
        alt=""
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-cover"
        onError={() => setFailedImageUrl(cover.imageUrl)}
      />
      <details className="pointer-events-none absolute inset-x-2 bottom-2 z-10">
        <summary aria-label="Kép forrása és licence" title="Kép forrása és licence"
          className="pointer-events-auto ml-auto grid size-8 cursor-pointer place-items-center rounded-full bg-black/70 text-white hover:bg-black/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white [&::-webkit-details-marker]:hidden">
          <HiOutlineInformationCircle aria-hidden="true" className="size-5" />
        </summary>
        <div className="pointer-events-auto absolute right-0 bottom-full mb-1 max-h-20 w-80 max-w-full overflow-y-auto rounded-lg bg-black/85 p-2 text-xs leading-snug text-white">
          <a href={cover.sourceUrl} target="_blank" rel="noreferrer" className="wrap-anywhere hover:underline focus-visible:underline">
            {cover.author || "Wikimedia Commons"}
          </a>
          {" · "}
          {cover.licenseUrl ? <a href={cover.licenseUrl} target="_blank" rel="noreferrer" className="hover:underline focus-visible:underline">
            {cover.license}
          </a> : cover.license}
        </div>
      </details>
    </>}
    {children}
  </div>;
}
