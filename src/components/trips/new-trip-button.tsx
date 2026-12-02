"use client";

import { useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { HiOutlinePlus } from "react-icons/hi2";
import { ModalCloseButton } from "@/components/ui/modal-close-button";
import { getCompanions } from "@/lib/companions-api";
import { TripForm } from "./trip-form";

export function NewTripButton({ userId, label, className }: { userId: string; label: string; className: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const dialogId = useId();
  const companions = useQuery({ queryKey: ["companions", userId], queryFn: ({ signal }) => getCompanions(signal), enabled: open, retry: false });

  function close() {
    dialog.current?.close();
    setOpen(false);
    setBusy(false);
  }

  return <>
    <button type="button" className={className} aria-haspopup="dialog" aria-controls={dialogId} onClick={() => {
      dialog.current?.showModal();
      setOpen(true);
    }}>
      <HiOutlinePlus aria-hidden="true" className="size-5" /> {label}
    </button>
    <dialog ref={dialog} id={dialogId} aria-labelledby={titleId}
      onClose={() => { setOpen(false); setBusy(false); }}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
      onClick={(event) => { if (!busy && event.target === event.currentTarget) close(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl overflow-y-auto overscroll-contain rounded-2xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/60">
      <div className="space-y-5 p-5 sm:p-7">
        <header className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-2xl font-bold tracking-tight">Új utazás</h2>
          <ModalCloseButton onClose={close} disabled={busy} />
        </header>
        {open && <TripForm onCreated={close} onBusyChange={setBusy}
          companions={companions.data?.accepted ?? null} companionsLoading={companions.isPending} />}
      </div>
    </dialog>
  </>;
}
