import { useMemo } from 'react';

const COLORS = ['#ffd208', '#ffe46b', '#0a9429', '#111111', '#ffffff'] as const;

type Piece = {
  id: number;
  left: string;
  delay: string;
  duration: string;
  color: string;
  size: number;
};

export function ConfettiCelebration({ active }: { active: boolean }) {
  const pieces = useMemo<Piece[]>(() => {
    if (!active) return [];
    return Array.from({ length: 48 }, (_, id) => ({
      id,
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 0.6}s`,
      duration: `${2.4 + Math.random() * 1.4}s`,
      color: COLORS[id % COLORS.length]!,
      size: 6 + Math.floor(Math.random() * 6),
    }));
  }, [active]);

  if (!active) return null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {pieces.map((piece) => (
        <span
          key={piece.id}
          className="confetti-piece"
          style={{
            left: piece.left,
            width: piece.size,
            height: piece.size * 1.4,
            backgroundColor: piece.color,
            animationDelay: piece.delay,
            animationDuration: piece.duration,
          }}
        />
      ))}
    </div>
  );
}
