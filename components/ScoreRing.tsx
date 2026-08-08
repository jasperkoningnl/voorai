interface ScoreRingProps {
  score: number;
  grade: string;
  size?: number;
}

function toneFor(score: number): string {
  if (score >= 75) return "var(--pass)";
  if (score >= 50) return "var(--warn)";
  return "var(--fail)";
}

export function ScoreRing({ score, grade, size = 132 }: ScoreRingProps) {
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const tone = toneFor(score);

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Score ${score} van 100, cijfer ${grade}`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dasharray 0.9s cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="font-mono text-4xl font-semibold tabular-nums leading-none"
          style={{ color: tone }}
        >
          {score}
        </span>
        <span className="mt-1 text-xs uppercase tracking-widest text-muted">
          cijfer {grade}
        </span>
      </div>
    </div>
  );
}
