"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Cpu } from "lucide-react";
import { toModelInfo, type ModelInfo } from "@/lib/models";

type Props = {
  models: ModelInfo[];
  selected: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
};

export function ModelSelector({ models, selected, onSelect, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setOpen(false);
      } else if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const list = models.some((m) => m.id === selected) ? models : [toModelInfo(selected), ...models];
  const current = toModelInfo(selected);

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Seleccionar modelo"
        className="flex max-w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-surface2 disabled:opacity-50"
      >
        <Cpu size={15} className="shrink-0 text-accent" />
        <span className="truncate">{current.label}</span>
        <ChevronDown size={15} className={`shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          role="listbox"
          className="absolute left-0 top-full z-50 mt-1 max-h-[60vh] w-[min(22rem,calc(100vw-1.5rem))] animate-pop overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-2xl shadow-black/40"
        >
          {list.map((m) => (
            <button
              key={m.id}
              type="button"
              role="option"
              aria-selected={m.id === selected}
              onClick={() => {
                setOpen(false);
                if (m.id !== selected) onSelect(m.id);
              }}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface2"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{m.label}</div>
                <div className="truncate text-xs text-muted">{m.description}</div>
              </div>
              {m.id === selected && <Check size={16} className="mt-0.5 shrink-0 text-accent" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
