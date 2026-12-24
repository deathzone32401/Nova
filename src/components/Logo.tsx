export function LogoMark({ size = 28, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <span
      className={`nova-gradient inline-flex shrink-0 items-center justify-center rounded-[9px] text-white ${glow ? "animate-pulse-glow" : ""}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2c.6 5.6 4.4 9.4 10 10-5.6.6-9.4 4.4-10 10-.6-5.6-4.4-9.4-10-10 5.6-.6 9.4-4.4 10-10Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-[1.05rem] font-semibold tracking-[0.14em]">
        NOVA <span className="nova-gradient-text">AI</span>
      </span>
    </span>
  );
}
