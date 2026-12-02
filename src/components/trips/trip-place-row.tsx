import { useId, useRef, useState, type ReactNode } from "react";
import { HiOutlineChevronRight, HiOutlineClock } from "react-icons/hi2";
import { TripDeleteButton } from "./trip-delete-button";

function focusTimeInput(input: HTMLInputElement | null) {
  input?.focus();
}

type Props = {
  label: string;
  expanded: boolean;
  dragHandle: ReactNode;
  details: ReactNode;
  summary?: ReactNode;
  attachments?: ReactNode;
  arrivalTime?: string;
  onTimeChange?: (time?: string) => void;
  onToggle: () => void;
  onRemove?: () => void;
};

export function TripPlaceRow({ label, expanded, dragHandle, details, summary, attachments, arrivalTime, onTimeChange, onToggle, onRemove }: Props) {
  const summaryId = useId();
  const editorId = useId();
  const timeTrigger = useRef<HTMLButtonElement>(null);
  const [draftTime, setDraftTime] = useState<string>();
  const editingTime = draftTime !== undefined;
  const timeLabel = `Tervezett érkezés: ${label}`;
  const timeAction = `Érkezési idő beállítása: ${label}`;

  function closeTimeEditor() {
    setDraftTime(undefined);
    timeTrigger.current?.focus();
  }

  return <>
    <div className="flex items-center gap-2 p-2">
      {dragHandle}
      {onTimeChange ? <button ref={timeTrigger} type="button" title={timeLabel}
        aria-label={arrivalTime ? `${timeAction}, ${arrivalTime}` : timeAction} aria-expanded={editingTime} aria-controls={editorId}
        className="grid min-h-10 min-w-8 shrink-0 place-items-center rounded-md px-0.5 text-xs font-semibold text-brand tabular-nums hover:bg-brand/10 focus-visible:outline-2 focus-visible:outline-brand"
        onClick={() => setDraftTime(editingTime ? undefined : arrivalTime ?? "")}>
        {arrivalTime ? <time dateTime={arrivalTime}>{arrivalTime}</time> : <HiOutlineClock aria-hidden="true" className="size-4" />}
      </button> : arrivalTime && <time dateTime={arrivalTime} className="shrink-0 text-xs font-semibold text-brand tabular-nums">{arrivalTime}</time>}
      <button type="button" aria-label={label} aria-expanded={expanded} aria-describedby={summary ? summaryId : undefined} onClick={onToggle}
        className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-1 rounded text-left text-sm font-medium hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
        <span className="min-w-0 wrap-break-word">
          {label}
          {summary && <span id={summaryId} className="block">{summary}</span>}
        </span>
        <HiOutlineChevronRight aria-hidden="true" className={`size-4 shrink-0 text-muted-foreground ${expanded ? "rotate-90" : ""}`} />
      </button>
      {attachments}
      {onRemove && <TripDeleteButton label={`${label} törlése`} onConfirm={onRemove} />}
    </div>
    {onTimeChange && <div id={editorId} hidden={!editingTime}>
      {editingTime && <form className="flex flex-wrap items-end gap-2 border-t border-border/70 px-2 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          closeTimeEditor();
          onTimeChange(draftTime || undefined);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            closeTimeEditor();
          }
        }}>
        <label className="grid min-w-0 gap-1 text-xs text-muted-foreground">
          Tervezett érkezés
          <input ref={focusTimeInput} type="time" aria-label={timeLabel} value={draftTime}
            onChange={(event) => setDraftTime(event.currentTarget.value)}
            className="h-9 min-w-0 rounded-lg border border-border bg-background px-2 text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-brand" />
        </label>
        <button type="submit" className="h-9 rounded-lg bg-action px-2.5 text-xs font-semibold text-white hover:bg-action-hover focus-visible:outline-2 focus-visible:outline-brand">Beállítás</button>
        <button type="button" onClick={closeTimeEditor} className="h-9 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">Mégse</button>
        {arrivalTime && <button type="button" onClick={() => { closeTimeEditor(); onTimeChange(undefined); }}
          className="h-9 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-surface-alt focus-visible:outline-2 focus-visible:outline-brand">Idő törlése</button>}
      </form>}
    </div>}
    {expanded && details}
  </>;
}
