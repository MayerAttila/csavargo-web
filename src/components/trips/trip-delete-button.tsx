"use client";

import { useRef, useState } from "react";
import { HiOutlineTrash, HiOutlineXMark } from "react-icons/hi2";

type Props = {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  compact?: boolean;
};

export function TripDeleteButton({ label, onConfirm, disabled, compact }: Props) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const buttonSize = compact ? "size-9" : "size-10";

  function cancel() {
    setConfirming(false);
    trigger.current?.focus();
  }

  return <div className="flex shrink-0 items-center"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setConfirming(false); }}
    onKeyDown={(event) => {
      if (event.key === "Escape" && confirming) {
        event.preventDefault();
        cancel();
      }
    }}>
    <button ref={trigger} type="button" aria-label={confirming ? `Törlés megerősítése: ${label}` : label}
      title={confirming ? "Kattints újra a törléshez" : label} disabled={disabled}
      onKeyDown={(event) => { if (event.key === "Enter" && event.repeat) event.preventDefault(); }}
      onClick={() => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        setConfirming(false);
        onConfirm();
      }}
      className={`grid ${buttonSize} shrink-0 place-items-center rounded-lg border focus-visible:outline-2 focus-visible:outline-brand disabled:opacity-50 motion-safe:transition-colors ${
        confirming ? "border-red-500/40 bg-red-500/15 text-red-700 hover:bg-red-500/25 dark:text-red-300"
        : `${compact ? "border-transparent" : "border-border"} text-muted-foreground hover:bg-surface-alt hover:text-red-600 dark:hover:text-red-400`
      }`}>
      <HiOutlineTrash aria-hidden="true" className="size-4" />
    </button>
    <div className={`overflow-hidden motion-safe:transition-[width,margin] ${confirming ? (compact ? "ml-1 w-9" : "ml-1 w-10") : "w-0"}`}>
      <button type="button" aria-label={`Törlés megszakítása: ${label}`} title="Mégse" disabled={disabled || !confirming}
        aria-hidden={!confirming} onClick={cancel}
        className={`grid ${buttonSize} place-items-center rounded-lg border border-transparent bg-surface-alt text-foreground hover:bg-brand/15 focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-brand`}>
        <HiOutlineXMark aria-hidden="true" className="size-4" />
      </button>
    </div>
  </div>;
}
