"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ReportView } from "./ReportView";
import type { Report } from "@/lib/types";

const STEPS = [
  "Pagina ophalen…",
  "robots.txt lezen…",
  "Crawlerbeleid nalopen…",
  "HTML uitpluizen…",
  "Score berekenen…",
];

const EXAMPLES = ["nos.nl", "vercel.com", "wikipedia.org"];

export function ScanForm() {
  const [url, setUrl] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = useCallback(async (target: string) => {
    const trimmed = target.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setReport(null);
    setStep(0);

    try {
      const response = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Er ging iets mis.");
        return;
      }
      setReport(data as Report);
    } catch {
      setError("Kon de scan niet uitvoeren. Controleer je verbinding en probeer opnieuw.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Let people share a result link: /?url=example.com scans on arrival.
  useEffect(() => {
    const shared = new URLSearchParams(window.location.search).get("url");
    if (shared) {
      setUrl(shared);
      void run(shared);
    }
  }, [run]);

  useEffect(() => {
    if (!loading) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 900);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (report) resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [report]);

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(url);
        }}
        className="mt-8 max-w-3xl"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-muted"
            >
              https://
            </span>
            <input
              ref={inputRef}
              type="text"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="jouwsite.nl"
              autoComplete="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label="URL van de website die je wilt controleren"
              className="w-full rounded-xl border border-border bg-surface py-3.5 pl-[5.5rem] pr-4 text-base shadow-[var(--shadow)] transition-colors placeholder:text-muted/60 hover:border-border-strong focus:border-brand focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading || url.trim().length === 0}
            className="rounded-xl bg-brand px-6 py-3.5 font-medium transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            style={{ color: "var(--bg)" }}
          >
            {loading ? "Bezig…" : "Controleer"}
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>Of probeer:</span>
          {EXAMPLES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setUrl(example);
                void run(example);
              }}
              className="rounded-md border border-border px-2 py-0.5 font-mono text-xs transition-colors hover:border-border-strong hover:text-text"
            >
              {example}
            </button>
          ))}
        </div>
      </form>

      <div ref={resultsRef} className="scroll-mt-8">
        {loading && (
          <div className="mt-10 rounded-2xl border border-border bg-surface p-6">
            <div className="h-1 w-full overflow-hidden rounded-full bg-surface-2">
              <div className="animate-sweep h-full w-1/4 rounded-full bg-brand" />
            </div>
            <p className="mt-4 font-mono text-sm text-muted" aria-live="polite">
              {STEPS[step]}
            </p>
          </div>
        )}

        {error && !loading && (
          <div
            role="alert"
            className="mt-10 rounded-xl border px-4 py-3 text-sm"
            style={{ borderColor: "var(--fail)", background: "var(--fail-soft)" }}
          >
            <strong className="font-medium" style={{ color: "var(--fail)" }}>
              Scan mislukt.
            </strong>{" "}
            <span>{error}</span>
          </div>
        )}

        {report && !loading && (
          <div className="mt-12">
            <ReportView
              report={report}
              onReset={() => {
                setReport(null);
                setUrl("");
                setError(null);
                inputRef.current?.focus();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
