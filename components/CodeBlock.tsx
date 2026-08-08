"use client";

import { useState } from "react";

interface CodeBlockProps {
  code: string;
  caption?: string;
}

export function CodeBlock({ code, caption }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be denied; the code stays selectable either way.
    }
  }

  return (
    <figure className="mt-3 overflow-hidden rounded-lg border border-border bg-surface-2">
      <figcaption className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
        <span className="font-mono text-xs text-muted">{caption ?? "Zo los je het op"}</span>
        <button
          type="button"
          onClick={copy}
          className="rounded-md border border-border px-2 py-1 text-xs text-muted transition-colors hover:border-border-strong hover:text-text"
        >
          {copied ? "Gekopieerd" : "Kopieer"}
        </button>
      </figcaption>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code className="font-mono">{code}</code>
      </pre>
    </figure>
  );
}
