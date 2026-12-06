import { SIGIL_SIZE, sigil } from '@/lib/world';

/** A generated Go-board sigil for a person. Decorative: the name sits beside it. */
export default function Sigil({ id, className = 'world-sigil' }: { id: string; className?: string }) {
  const cell = 12, pad = 8, span = cell * (SIGIL_SIZE - 1), size = span + pad * 2;
  const lines = Array.from({ length: SIGIL_SIZE }, (_, i) => pad + i * cell);
  return (
    <svg className={className} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
      <circle cx={size / 2} cy={size / 2} r={size / 2} className="world-sigil-ground" />
      <g className="world-sigil-grid">
        {lines.map(p => <path key={`h${p}`} d={`M${pad} ${p}H${pad + span}`} />)}
        {lines.map(p => <path key={`v${p}`} d={`M${p} ${pad}V${pad + span}`} />)}
      </g>
      {sigil(id).map((s, i) => (
        <circle key={i} cx={pad + s.x * cell} cy={pad + s.y * cell} r={5.2} className={s.white ? 'world-stone-white' : 'world-stone-black'} style={{ ['--i' as string]: i }} />
      ))}
    </svg>
  );
}
