import type { CSSProperties } from "react";
import { createSeededRandom } from "../race/random";

const colors = ["#ffcc42", "#ff6848", "#54ead1", "#ff91bd", "#fff7e8", "#7098ff"];

export function Confetti({ seed }: { readonly seed: number }) {
  const random = createSeededRandom(seed);
  return (
    <div aria-hidden="true" className="winner-confetti">
      {Array.from({ length: 88 }, (_, index) => (
        <i
          key={index}
          style={
            {
              left: `${random() * 100}%`,
              backgroundColor: colors[index % colors.length],
              animationDelay: `${random() * 0.9 - 0.35}s`,
              animationDuration: `${2.1 + random() * 1.7}s`,
              "--drift": `${random() * 30 - 15}vw`,
              "--spin": `${(index % 2 ? 1 : -1) * (450 + random() * 650)}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function WinnerCrest() {
  return (
    <svg
      className="winner-crest"
      viewBox="0 0 280 140"
      fill="var(--yellow)"
      stroke="var(--ink-900)"
      strokeWidth="3"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {[false, true].map((flipped) => (
        <g key={String(flipped)} transform={flipped ? "translate(280 0) scale(-1 1)" : undefined}>
          <path d="M97 124 Q47 107 56 55" fill="none" stroke="var(--yellow)" strokeWidth="4" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={`rotate(${-i * 16} 123 65)`}>
              <path d="M55 66 Q39 52 47 33 Q64 45 55 66Z" />
              <path d="M56 69 Q58 48 76 43 Q76 62 56 69Z" />
            </g>
          ))}
          <path
            d="M20 39 Q21 25 32 23 Q21 22 20 7 Q18 21 7 23 Q18 26 20 39Z"
            stroke="none"
            fill="var(--cream)"
          />
          <path d="M88 21L92 29L100 32L92 35L88 43L85 35L77 32L85 29Z" stroke="none" />
          <circle cx="23" cy="89" r="4" stroke="none" />
        </g>
      ))}
      <g transform="rotate(-9 140 42)">
        <path d="M114 47L105 15L126 28L140 6L154 28L175 15L166 47Z" />
        <rect x="113" y="40" width="54" height="10" rx="4" />
        <path d="M140 20L146 28L140 36L134 28Z" fill="var(--orange)" strokeWidth="2" />
        {[105, 140, 175].map((x) => (
          <circle key={x} cx={x} cy={x === 140 ? 6 : 15} r="4" />
        ))}
      </g>
    </svg>
  );
}
