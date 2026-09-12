import { X } from "lucide-react";
import type { ReactNode } from "react";
import { playSfx } from "@/game/audio";
import { cn } from "@/lib/utils";

export function ImperialWindow({
  title,
  subtitle,
  tone = "gold",
  onClose,
  children,
  wide,
  className,
}: {
  title: string;
  subtitle?: string;
  tone?: "gold" | "cyan" | "red" | "green" | "purple";
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const border =
    tone === "red"
      ? "border-danger/70"
      : tone === "cyan"
        ? "border-accent/50"
        : tone === "green"
          ? "border-ok/50"
          : tone === "purple"
            ? "border-shadow/50"
            : "border-primary/55";
  return (
    <div
      className={cn(
        "pointer-events-auto flex max-h-[min(82dvh,720px)] w-full max-w-[min(92vw,420px)] flex-col overflow-hidden rounded-[20px] border bg-surface/95 shadow-[0_24px_80px_rgba(0,0,0,0.55)]",
        wide && "max-w-[min(94vw,560px)]",
        border,
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg tracking-[0.14em] text-primary">{title.toUpperCase()}</h2>
          {subtitle ? <p className="mt-1 text-xs tracking-wide text-accent">{subtitle}</p> : null}
        </div>
        {onClose ? (
          <button
            type="button"
            aria-label="Cerrar"
            className="flex size-11 shrink-0 items-center justify-center rounded-[8px] text-muted hover:bg-elevated hover:text-fg"
            onClick={() => {
              playSfx("click");
              onClose();
            }}
          >
            <X className="size-4" strokeWidth={1.75} />
          </button>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </div>
  );
}

export function Card({
  title,
  danger,
  children,
}: {
  title: string;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-[12px] border px-3.5 py-3",
        danger ? "border-danger/50 bg-danger/10" : "border-border bg-elevated/80",
      )}
    >
      <h3 className={cn("mb-2 font-display text-[11px] tracking-[0.16em]", danger ? "text-danger" : "text-accent")}>
        {title.toUpperCase()}
      </h3>
      {children}
    </section>
  );
}

export function Stat({ label, value, tone = "fg" }: { label: string; value: string; tone?: string }) {
  const color =
    tone === "gold"
      ? "text-primary"
      : tone === "cyan"
        ? "text-accent"
        : tone === "green"
          ? "text-ok"
          : tone === "red"
            ? "text-danger"
            : "text-fg";
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5 text-sm">
      <span className="shrink-0 text-muted">{label}</span>
      <span className={cn("text-right tabular-nums", color)}>{value}</span>
    </div>
  );
}

export function ImperialButton({
  children,
  onClick,
  tone = "gold",
  danger,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: "gold" | "cyan" | "green" | "red" | "muted";
  danger?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const colors = danger
    ? "border-danger/60 text-danger hover:bg-danger/15"
    : tone === "cyan"
      ? "border-accent/40 text-accent hover:bg-accent/10"
      : tone === "green"
        ? "border-ok/40 text-ok hover:bg-ok/10"
        : tone === "red"
          ? "border-danger/50 text-danger hover:bg-danger/10"
          : tone === "muted"
            ? "border-border text-muted hover:bg-elevated hover:text-fg"
            : "border-primary/45 text-primary hover:bg-primary/10";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        playSfx(danger ? "warn" : "click");
        onClick?.();
      }}
      className={cn(
        "min-h-11 w-full rounded-[8px] border bg-elevated/70 px-3 py-2 font-display text-[13px] tracking-[0.12em] transition-colors duration-[var(--motion-quick)] disabled:cursor-not-allowed disabled:opacity-40",
        colors,
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Backdrop({ children, onClose }: { children: ReactNode; onClose?: () => void }) {
  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-bg/55 p-3 backdrop-blur-[2px] animate-in fade-in-0 duration-[var(--motion-fast)]"
      style={{ touchAction: "auto" }}
    >
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Cerrar" onClick={onClose} />
      <div className="relative z-10 max-h-full overflow-visible animate-in fade-in-0 zoom-in-95 duration-[var(--motion-fast)]">
        {children}
      </div>
    </div>
  );
}

export function Meter({ value, max = 100, tone = "gold" }: { value: number; max?: number; tone?: "gold" | "green" | "red" | "cyan" }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const fill =
    tone === "green" ? "bg-ok" : tone === "red" ? "bg-danger" : tone === "cyan" ? "bg-accent" : "bg-primary";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
      <div className={cn("h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}
