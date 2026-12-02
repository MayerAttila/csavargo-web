"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { HiOutlineArrowDownTray, HiOutlineTicket, HiOutlineXMark, HiTicket } from "react-icons/hi2";
import type { operations } from "@/generated/api";
import type { TripTravel } from "@/lib/api";
import { TripDeleteButton } from "./trip-delete-button";

type Attachment = operations["uploadTripStopAttachment"]["responses"][201]["content"]["application/json"];
export type TripAttachmentScope = {
  slug: string;
  date: string;
  savedStopIds: string[];
  attachedStopIds: string[];
  onPresenceChange: (stopId: string, hasAttachments: boolean) => void;
};

const maxBytes = 5 * 1024 * 1024;
const maxFiles = 5;

async function attachmentRequest(url: string, options?: RequestInit) {
  const response = await fetch(url, { cache: "no-store", ...options });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(body?.message ?? "A csatolmányok jelenleg nem érhetők el.");
  }
  return response;
}

function readFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new Error("A fájl nem olvasható."));
    reader.readAsDataURL(file);
  });
}

export function TripStopAttachments({ scope, stopId, label }: { scope: TripAttachmentScope; stopId: string; label: string }) {
  return <TripAttachments slug={scope.slug} label={label} target={{ date: scope.date, stopId }}
    saved={scope.savedStopIds.includes(stopId)} hasAttachments={scope.attachedStopIds.includes(stopId)}
    onPresenceChange={(present) => scope.onPresenceChange(stopId, present)} />;
}

type AttachmentProps = {
  slug: string;
  label: string;
  target: { date: string; stopId: string } | { travelLeg: keyof TripTravel };
  saved?: boolean;
  hasAttachments: boolean;
  onPresenceChange: (present: boolean) => void;
};

export function TripAttachments({ slug, label, target, saved = true, hasAttachments, onPresenceChange }: AttachmentProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const listRequest = useRef<AbortController | null>(null);
  const titleId = useId();
  const [files, setFiles] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [listReady, setListReady] = useState(false);
  const filled = saved && hasAttachments;
  const TicketIcon = filled ? HiTicket : HiOutlineTicket;
  const base = `/api/trips/${encodeURIComponent(slug)}/attachments`;
  const listUrl = `${base}?${new URLSearchParams(target)}`;
  useEffect(() => () => listRequest.current?.abort(), []);
  const loadWhenSaved = useEffectEvent(() => { if (dialog.current?.open) void loadFiles(); });
  useEffect(() => { if (saved) loadWhenSaved(); }, [saved]);

  async function loadFiles() {
    listRequest.current?.abort();
    setError(undefined);
    setListReady(false);
    if (!saved) return;
    const request = new AbortController();
    listRequest.current = request;
    setLoading(true);
    try {
      const response = await attachmentRequest(listUrl, { signal: request.signal });
      const items = await response.json() as Attachment[];
      if (!request.signal.aborted) {
        setFiles(items);
        onPresenceChange(items.length > 0);
        setListReady(true);
      }
    } catch (reason) {
      if (!request.signal.aborted) setError((reason as Error).message);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }

  async function upload(selected: File[]) {
    if (!selected.length || busy) return;
    if (files.length + selected.length > maxFiles) {
      setError("Legfeljebb 5 fájl csatolható.");
      return;
    }
    if (selected.some((file) => !file.size || file.size > maxBytes || file.name.length > 180)) {
      setError("A fájl mérete legyen 1 bájt és 5 MB között, a neve pedig legfeljebb 180 karakter.");
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      for (const file of selected) {
        const data = await readFile(file);
        const response = await attachmentRequest(listUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: crypto.randomUUID(), name: file.name, data }),
        });
        const item = await response.json() as Attachment;
        setFiles((current) => [...current, item]);
        onPresenceChange(true);
      }
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(file: Attachment) {
    if (busy) return;
    setError(undefined);
    setBusy(true);
    try {
      await attachmentRequest(`${base}/${file.id}`, { method: "DELETE" });
      const remaining = files.filter(({ id }) => id !== file.id);
      setFiles(remaining);
      onPresenceChange(remaining.length > 0);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" aria-haspopup="dialog" aria-label={`Csatolmányok: ${label}`}
      title={filled ? "Van feltöltött fájl" : "Csatolmányok"}
      onClick={() => { dialog.current?.showModal(); void loadFiles(); }}
      className={`grid size-10 shrink-0 place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-brand ${
        filled ? "border-brand/30 bg-brand/12 text-brand hover:bg-brand/20" : "border-border text-muted-foreground hover:bg-surface-alt hover:text-brand"
      }`}>
      <TicketIcon aria-hidden="true" className="size-5" />
    </button>
    <dialog ref={dialog} aria-labelledby={titleId} onClose={() => listRequest.current?.abort()}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-background p-5 text-foreground shadow-xl backdrop:bg-black/60">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={titleId} className="text-base font-semibold">Csatolmányok</h2>
          <p className="mt-1 wrap-break-word text-sm text-muted-foreground">{label}</p>
        </div>
        <button type="button" aria-label="Bezárás" disabled={busy} onClick={() => dialog.current?.close()}
          className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50">
          <HiOutlineXMark aria-hidden="true" className="size-5" />
        </button>
      </header>
      {!saved ? <p role="status" className="text-sm text-muted-foreground">A fájlfeltöltés a program automatikus mentése után lesz elérhető.</p>
        : loading ? <p role="status" className="text-sm text-muted-foreground">Csatolmányok betöltése…</p>
        : listReady ? <>
          {files.length ? <ul className="mb-4 divide-y divide-border rounded-xl border border-border">
            {files.map((file) => <li key={file.id} className="flex items-center gap-1 px-2 py-1">
              <a href={`${base}/${file.id}`} download={file.name}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-lg p-2 text-sm text-brand hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">
                <HiOutlineArrowDownTray aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 wrap-break-word">{file.name}</span>
              </a>
              <TripDeleteButton label={`Fájl törlése: ${file.name}`} compact disabled={busy} onConfirm={() => void remove(file)} />
            </li>)}
          </ul> : <p className="mb-3 text-sm text-muted-foreground">{"travelLeg" in target ? "Ehhez az úthoz még nincs csatolmány." : "Ehhez a programhoz még nincs csatolmány."}</p>}
          <label className="grid gap-1.5 text-sm font-medium">
            Fájlok feltöltése
            <input type="file" multiple disabled={busy || files.length >= maxFiles} onChange={(event) => {
              const selected = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              void upload(selected);
            }} className="w-full min-w-0 rounded-lg border border-border bg-surface p-1.5 text-xs text-muted-foreground file:mr-2 file:rounded-md file:border-0 file:bg-action file:px-3 file:py-2 file:font-semibold file:text-white focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50" />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">{files.length} / {maxFiles} fájl · Fájlonként legfeljebb 5 MB</p>
        </> : <button type="button" onClick={() => void loadFiles()} className="rounded px-2 py-1 text-sm text-brand hover:underline">Újrapróbálás</button>}
      {busy && <p role="status" className="mt-3 text-sm text-muted-foreground">Művelet folyamatban…</p>}
      {error && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </dialog>
  </>;
}
