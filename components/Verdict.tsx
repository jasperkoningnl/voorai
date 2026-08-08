import type { Verdict } from "@/lib/types";

const STYLES: Record<Verdict, { color: string; background: string; label: string }> = {
  pass: { color: "var(--pass)", background: "var(--pass-soft)", label: "Goed" },
  warn: { color: "var(--warn)", background: "var(--warn-soft)", label: "Let op" },
  fail: { color: "var(--fail)", background: "var(--fail-soft)", label: "Probleem" },
  info: { color: "var(--muted)", background: "var(--surface-2)", label: "Info" },
};

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const style = STYLES[verdict];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ color: style.color, background: style.background }}
    >
      <span
        aria-hidden="true"
        className="size-1.5 rounded-full"
        style={{ background: style.color }}
      />
      {style.label}
    </span>
  );
}

export function verdictColor(verdict: Verdict): string {
  return STYLES[verdict].color;
}
