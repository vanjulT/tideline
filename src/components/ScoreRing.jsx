import { scoreColor } from '../lib/scoring.js'

// A depth gauge: tick marks around the edge, an arc that fills up to the score (0 to 100).
export default function ScoreRing({ score, size = 52 }) {
  const stroke = 4
  const r = (size - stroke) / 2 - 4
  const circumference = 2 * Math.PI * r
  const filled = (score / 100) * circumference
  const c = size / 2
  const tickR = size / 2 - 1.5

  return (
    <div className="score-ring" style={{ width: size, height: size }} title={`Tide score ${score}/100`}>
      <svg width={size} height={size} aria-hidden="true">
        <circle cx={c} cy={c} r={tickR} stroke="var(--line)" strokeWidth="2" fill="none" strokeDasharray="1 3.2" />
        <circle cx={c} cy={c} r={r} stroke="var(--track)" strokeWidth={stroke} fill="none" />
        <circle
          cx={c}
          cy={c}
          r={r}
          stroke={scoreColor(score)}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
          transform={`rotate(-90 ${c} ${c})`}
        />
      </svg>
      <span className="score-num" style={{ color: scoreColor(score) }}>{score}</span>
    </div>
  )
}
