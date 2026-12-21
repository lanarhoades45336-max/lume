"use client";

import { springLinear, springs } from "@lume/motion";

const PARTICLES = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * Math.PI * 2;
  const distance = 46 + (index % 4) * 9;
  return {
    dx: Math.cos(angle) * distance,
    dy: Math.sin(angle) * distance,
    delay: (index % 3) * 18,
  };
});

export function LikeBurst({ seed }: { seed: number }) {
  if (seed === 0) return null;
  return (
    <span
      key={seed}
      className="like-burst"
      aria-hidden="true"
      style={{ animationTimingFunction: springLinear(springs.snappy) }}
    >
      {PARTICLES.map((particle, index) => (
        <i
          key={index}
          style={
            {
              "--burst-x": `${particle.dx}px`,
              "--burst-y": `${particle.dy}px`,
              animationDelay: `${particle.delay}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}
