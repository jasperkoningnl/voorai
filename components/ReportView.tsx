"use client";

import { CodeBlock } from "./CodeBlock";
import { ScoreRing } from "./ScoreRing";
import { VerdictBadge, verdictColor } from "./Verdict";
import { CRAWLERS, PURPOSE_DESCRIPTIONS, PURPOSE_LABELS } from "@/lib/crawlers";
import type { CrawlerPurpose, Finding, Report } from "@/lib/types";

function FindingCard({ finding, rank }: { finding: Finding; rank?: number }) {
  const showFix = finding.verdict !== "pass" && finding.verdict !== "info";

  return (
    <li className="border-t border-border px-4 py-4 first:border-t-0 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h4 className="flex items-baseline gap-2 font-medium">
          {rank !== undefined && (
            <span className="font-mono text-xs text-muted tabular-nums">{rank}.</span>
          )}
          {finding.title}
        </h4>
        <VerdictBadge verdict={finding.verdict} />
      </div>

      <p className="mt-1.5 text-sm text-muted">{finding.detail}</p>

      {showFix && finding.advice && (
        <p
          className="mt-3 border-l-2 pl-3 text-sm leading-relaxed"
          style={{ borderColor: verdictColor(finding.verdict) }}
        >
          {finding.advice}
        </p>
      )}

      {showFix && finding.snippet && (
        <CodeBlock code={finding.snippet.code} caption={finding.snippet.caption} />
      )}
    </li>
  );
}

function CategoryBar({ score }: { score: number }) {
  const tone = score >= 75 ? "var(--pass)" : score >= 50 ? "var(--warn)" : "var(--fail)";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
      <div
        className="h-full rounded-full"
        style={{
          width: `${score}%`,
          background: tone,
          transition: "width 0.9s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      />
    </div>
  );
}

function CrawlerGroup({ purpose, report }: { purpose: CrawlerPurpose; report: Report }) {
  const rows = report.crawlers.filter((c) => c.purpose === purpose);
  const info = new Map(CRAWLERS.map((c) => [c.token, c]));
  const blocked = rows.filter((r) => !r.allowed).length;

  return (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="font-medium">{PURPOSE_LABELS[purpose]}</h4>
        <span className="font-mono text-xs text-muted tabular-nums">
          {rows.length - blocked}/{rows.length} toegestaan
        </span>
      </div>
      <p className="mt-1 text-sm text-muted">{PURPOSE_DESCRIPTIONS[purpose]}</p>

      <ul className="mt-4 space-y-1.5">
        {rows.map((row) => (
          <li key={row.token} className="flex items-start gap-2.5 text-sm">
            <span
              aria-hidden="true"
              className="mt-1.5 size-1.5 shrink-0 rounded-full"
              style={{ background: row.allowed ? "var(--pass)" : "var(--fail)" }}
            />
            <div className="min-w-0">
              <span className="font-mono text-[13px]">{row.token}</span>
              <span className="text-muted"> · {row.vendor}</span>
              {!row.allowed && (
                <p className="mt-0.5 text-xs" style={{ color: "var(--fail)" }}>
                  Geblokkeerd{row.matchedAgent ? ` via "User-agent: ${row.matchedAgent}"` : ""}
                  {row.matchedRule ? ` → ${row.matchedRule}` : ""}.{" "}
                  <span className="text-muted">{info.get(row.token)?.consequence}</span>
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReportView({ report, onReset }: { report: Report; onReset: () => void }) {
  const host = (() => {
    try {
      return new URL(report.finalUrl).host;
    } catch {
      return report.finalUrl;
    }
  })();

  return (
    <div className="animate-rise space-y-8">
      <section className="rounded-2xl border border-border bg-surface p-5 shadow-[var(--shadow)] sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <ScoreRing score={report.score} grade={report.grade} />

          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-widest text-muted">Resultaat voor</p>
            <h2 className="mt-1 truncate text-2xl font-semibold">{host}</h2>
            <a
              href={report.finalUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="mt-1 block truncate font-mono text-xs text-muted underline-offset-4 hover:text-brand hover:underline"
            >
              {report.finalUrl}
            </a>
          </div>

          <button
            type="button"
            onClick={onReset}
            className="shrink-0 self-start rounded-lg border border-border px-3 py-2 text-sm text-muted transition-colors hover:border-border-strong hover:text-text sm:self-center"
          >
            Nieuwe scan
          </button>
        </div>

        {/* Given the full card width, the category names never need truncating. */}
        <dl className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-3">
          {report.categories.map((category) => (
            <div key={category.id} className="min-w-0">
              <dt className="flex items-baseline justify-between gap-3">
                <span className="text-muted">{category.title}</span>
                <span className="shrink-0 font-mono text-xs tabular-nums">
                  {category.score ?? "–"}
                </span>
              </dt>
              <dd className="mt-1.5">
                <CategoryBar score={category.score ?? 0} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {report.priorities.length > 0 && (
        <section>
          <h3 className="text-lg font-semibold">Begin hier</h3>
          <p className="mt-1 text-sm text-muted">
            De {report.priorities.length} punten met het meeste effect, op volgorde van gewicht.
          </p>
          <ol className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
            {report.priorities.map((finding, index) => (
              <FindingCard key={finding.id} finding={finding} rank={index + 1} />
            ))}
          </ol>
        </section>
      )}

      {report.categories.map((category) => (
        <section key={category.id}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg font-semibold">{category.title}</h3>
            <span className="font-mono text-sm text-muted tabular-nums">
              {category.score ?? "–"}/100 · weegt {category.weight}%
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">{category.description}</p>
          <ul className="mt-4 overflow-hidden rounded-xl border border-border bg-surface">
            {category.findings.map((finding) => (
              <FindingCard key={finding.id} finding={finding} />
            ))}
          </ul>
        </section>
      ))}

      <section>
        <h3 className="text-lg font-semibold">Wie mag er binnen</h3>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Beoordeeld op het pad dat je hebt gescand, volgens de regels in je robots.txt. Training
          blokkeren is een keuze die je niets kost; zoekcrawlers blokkeren kost je zichtbaarheid.
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {(["search", "user", "training"] as const).map((purpose) => (
            <CrawlerGroup key={purpose} purpose={purpose} report={report} />
          ))}
        </div>
      </section>

      <p className="text-xs text-muted">
        Gescand op{" "}
        {new Date(report.fetchedAt).toLocaleString("nl-NL", {
          dateStyle: "long",
          timeStyle: "short",
        })}{" "}
        · {report.durationMs} ms · alleen deze ene pagina, niet je hele site.
      </p>
    </div>
  );
}
