"use client";

import { useEffect, type KeyboardEvent, type RefObject } from "react";
import { ArrowUp, Square } from "lucide-react";

type Props = {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  onStop: () => void;
  streaming: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
};

export function Composer({ value, onChange, onSend, onStop, streaming, inputRef }: Props) {
  useEffect(() => {
    const ta = inputRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(ta.scrollHeight, 220)}px`;
  }, [value, inputRef]);

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    // En pantallas táctiles Enter inserta salto de línea; en escritorio envía.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    if (!streaming && value.trim()) onSend();
  }

  const canSend = value.trim().length > 0 && !streaming;

  return (
    <div className="safe-bottom shrink-0 px-3 pt-2 sm:px-4">
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface p-2 shadow-lg shadow-black/10 transition focus-within:border-accent/60 focus-within:ring-2 focus-within:ring-accent/20">
          <textarea
            ref={inputRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={8000}
            placeholder="Escribe un mensaje a NOVA…"
            aria-label="Mensaje"
            className="max-h-[220px] min-h-[44px] flex-1 resize-none bg-transparent px-3 py-[11px] text-[0.95rem] leading-snug text-fg outline-none placeholder:text-muted/70"
          />
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              title="Detener generación"
              aria-label="Detener generación"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface2 text-fg transition hover:border-red-500/50 hover:text-red-400"
            >
              <Square size={16} fill="currentColor" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              title="Enviar mensaje"
              aria-label="Enviar mensaje"
              className="nova-gradient flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowUp size={20} />
            </button>
          )}
        </div>
        <p className="mt-2 text-center text-[0.7rem] text-muted/80">
          NOVA puede cometer errores. Verifica la información importante.
        </p>
      </div>
    </div>
  );
}
