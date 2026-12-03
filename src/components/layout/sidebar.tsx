"use client";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { HiOutlineSquares2X2, HiOutlineGlobeEuropeAfrica, HiArrowRightOnRectangle, HiOutlineBars3,
  HiOutlineMoon, HiOutlineSun, HiOutlineUsers } from "react-icons/hi2";
import { Brand } from "@/components/brand";
import { UserAvatar } from "@/components/auth/user-avatar";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import type { Me } from "@/lib/api";

const rowClass = "flex h-11 w-full items-center gap-1.5 lg:h-9 overflow-hidden rounded-lg px-1.5 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const slotClass = "flex w-8 shrink-0 items-center justify-center [&>svg]:size-6 [&>svg]:shrink-0";
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

type SidebarProps = { user: Me["user"]; pending: boolean; onLogout: () => void };
type MenuProps = SidebarProps & { onCloseMobile?: () => void; onSelectDesktop?: () => void; dismissExpansion?: boolean };

function SidebarMenu({ user, pending, onLogout, onCloseMobile, onSelectDesktop, dismissExpansion }: MenuProps) {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const textClass = `min-w-0 whitespace-nowrap transition-opacity duration-200 motion-reduce:transition-none ${onCloseMobile
    ? "opacity-100"
    : dismissExpansion ? "opacity-0" : "opacity-0 group-hover/sidebar:opacity-100 group-has-[:focus-visible]/sidebar:opacity-100"}`;
  const dark = hydrated && resolvedTheme === "dark";
  const ThemeIcon = dark ? HiOutlineSun : HiOutlineMoon;
  const active = pathname === "/attekintes";
  return <>
    <header className="flex h-11 shrink-0 items-center gap-1.5 overflow-hidden px-1.5">
      <Brand href="/attekintes" className="[&>span:last-child]:hidden [&>span:first-child]:size-8 [&_img]:size-12" />
      <span className={`${textClass} flex-1 text-base font-bold tracking-tight text-brand`}>csavargó</span>
      {onCloseMobile && <ModalCloseButton label="Menü bezárása" onClose={onCloseMobile} />}
    </header>
    <nav aria-label="Fő navigáció" className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto overflow-x-hidden">
      <Link href="/attekintes" aria-label="Áttekintés" aria-current={active ? "page" : undefined} title="Áttekintés" onClick={onCloseMobile} onNavigate={onSelectDesktop}
        className={`${rowClass} ${active ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-surface-alt hover:text-foreground"}`}>
        <span className={slotClass}><HiOutlineSquares2X2 aria-hidden="true" /></span>
        <span className={textClass}>Áttekintés</span>
      </Link>
      <Link href="/utazasok" aria-label="Utazások" aria-current={pathname === "/utazasok" ? "page" : pathname?.startsWith("/utazasok/") ? "location" : undefined} title="Utazások" onClick={onCloseMobile} onNavigate={onSelectDesktop}
        className={`${rowClass} ${pathname === "/utazasok" || pathname?.startsWith("/utazasok/") ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-surface-alt hover:text-foreground"}`}>
        <span className={slotClass}><HiOutlineGlobeEuropeAfrica aria-hidden="true" /></span><span className={textClass}>Utazások</span>
      </Link>
      <Link href="/utitarsak" aria-label="Útitársak" aria-current={pathname === "/utitarsak" ? "page" : undefined} title="Útitársak" onClick={onCloseMobile} onNavigate={onSelectDesktop}
        className={`${rowClass} ${pathname === "/utitarsak" ? "bg-brand/10 text-brand" : "text-muted-foreground hover:bg-surface-alt hover:text-foreground"}`}>
        <span className={slotClass}><HiOutlineUsers aria-hidden="true" /></span><span className={textClass}>Útitársak</span>
      </Link>
    </nav>
    <footer className="mt-3 shrink-0 space-y-0.5">
      <button type="button" disabled={!hydrated} aria-label={dark ? "Világos mód" : "Sötét mód"} title={dark ? "Világos mód" : "Sötét mód"}
        onClick={() => setTheme(dark ? "light" : "dark")}
        className={`${rowClass} text-muted-foreground hover:bg-surface-alt hover:text-foreground`}>
        <span className={slotClass}><ThemeIcon aria-hidden="true" /></span>
        <span className={textClass}>{dark ? "Világos mód" : "Sötét mód"}</span>
      </button>
      <button type="button" disabled={pending} onClick={onLogout} aria-label="Kijelentkezés" title="Kijelentkezés"
        className={`${rowClass} text-red-600 hover:bg-red-500/10 disabled:cursor-wait disabled:opacity-50 dark:text-red-400`}>
        <span className={slotClass}><HiArrowRightOnRectangle aria-hidden="true" /></span>
        <span className={textClass}>{pending ? "Kijelentkezés…" : "Kijelentkezés"}</span>
      </button>
      <div className="mt-2 border-t border-border pt-1">
        <Link href="/profil" aria-label="Profilom" title="Profilom" aria-current={pathname === "/profil" ? "page" : undefined} onClick={onCloseMobile} onNavigate={onSelectDesktop}
          className={`${rowClass} min-h-11 ${pathname === "/profil" ? "bg-brand/10" : "hover:bg-surface-alt"}`}>
          <span className={slotClass}><UserAvatar name={user.name} image={user.image} className="size-7 rounded-lg text-xs" /></span>
          <span className={`${textClass} flex-1`}>
            <span className="block truncate text-sm font-semibold">{user.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
        </Link>
      </div>
    </footer>
  </>;
}

export function Sidebar(props: SidebarProps) {
  const [dismissExpansion, setDismissExpansion] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const id = useId();
  const pathname = usePathname();
  const finishClose = useCallback(() => {
    clearTimeout(closeTimer.current);
    const panel = dialog.current;
    if (panel?.open) panel.close();
    panel?.removeAttribute("data-closing");
    document.body.classList.remove("overflow-hidden");
  }, []);
  const closeMobile = useCallback(() => {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute("data-closing")) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      finishClose();
      return;
    }
    panel.setAttribute("data-closing", "");
    closeTimer.current = setTimeout(finishClose, 300);
  }, [finishClose]);
  useEffect(() => { closeMobile(); }, [pathname, closeMobile]);
  useEffect(() => {
    const desktop = window.matchMedia?.("(min-width: 64rem)");
    const onResize = () => { if (desktop?.matches) finishClose(); };
    desktop?.addEventListener("change", onResize);
    return () => {
      desktop?.removeEventListener("change", onResize);
      clearTimeout(closeTimer.current);
      document.body.classList.remove("overflow-hidden");
    };
  }, [finishClose]);
  return <>
    <aside aria-label="Oldalsáv"
      className={`group/sidebar hidden w-14 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-sm transition-[width] duration-300 motion-reduce:transition-none lg:flex ${dismissExpansion ? "" : "hover:w-56 has-[:focus-visible]:w-56"}`}
      onPointerLeave={() => setDismissExpansion(false)}
      onFocusCapture={(event) => { if (event.target.matches(":focus-visible")) setDismissExpansion(false); }}>
      <SidebarMenu {...props} dismissExpansion={dismissExpansion} onSelectDesktop={() => setDismissExpansion(true)} />
    </aside>
    <header className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center rounded-2xl border border-border bg-surface px-2 py-2 lg:hidden">
      <button type="button" aria-label="Menü megnyitása" aria-haspopup="dialog" aria-controls={id}
        onClick={() => { dialog.current?.showModal(); document.body.classList.add("overflow-hidden"); }}
        className="flex size-11 items-center justify-center rounded-xl text-foreground hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">
        <HiOutlineBars3 aria-hidden="true" className="size-6" />
      </button>
      <span className="text-center text-lg font-bold tracking-tight text-brand sm:text-xl">csavargó</span>
      <Brand href="/attekintes" className="justify-self-end [&>span:last-child]:hidden" />
    </header>
    <dialog ref={dialog} id={id} aria-label="Navigáció"
      onCancel={(event) => { event.preventDefault(); closeMobile(); }}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "translate" && event.currentTarget.hasAttribute("data-closing")) finishClose();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) closeMobile(); }}
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[calc(100vw-2rem)] border-0 bg-transparent p-2 text-foreground lg:hidden
        max-lg:[&[open]:not([data-closing])::backdrop]:bg-black/50
        max-lg:motion-safe:-translate-x-full max-lg:motion-safe:transition-[translate] max-lg:motion-safe:duration-[260ms] max-lg:motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]
        max-lg:motion-safe:[&[open]:not([data-closing])]:translate-x-0 max-lg:motion-safe:starting:[&[open]:not([data-closing])]:-translate-x-full
        max-lg:motion-safe:backdrop:bg-transparent max-lg:motion-safe:backdrop:transition-colors max-lg:motion-safe:backdrop:duration-[260ms] max-lg:motion-safe:backdrop:ease-in-out
        max-lg:motion-safe:starting:[&[open]:not([data-closing])::backdrop]:bg-transparent">
      <div className="group/sidebar flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface p-1.5 shadow-xl">
        <SidebarMenu {...props} onCloseMobile={closeMobile} />
      </div>
    </dialog>
  </>;
}
