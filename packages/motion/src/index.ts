export type Spring = { stiffness: number; damping: number; mass: number; settleMs: number };

export type EasingName = "standard" | "outExpo" | "inOutQuint";

export const springs = {
  snappy: { stiffness: 320, damping: 28, mass: 1, settleMs: 180 },
  standard: { stiffness: 210, damping: 26, mass: 1, settleMs: 240 },
  gentle: { stiffness: 120, damping: 20, mass: 1, settleMs: 320 },
  settle: { stiffness: 90, damping: 24, mass: 1, settleMs: 420 },
} as const satisfies Record<string, Spring>;

export const easings: Record<EasingName, string> = {
  standard: "cubic-bezier(0.2, 0, 0, 1)",
  outExpo: "cubic-bezier(0.16, 1, 0.3, 1)",
  inOutQuint: "cubic-bezier(0.83, 0, 0.17, 1)",
};

export const durations = { instant: 80, fast: 140, base: 200, moderate: 280, slow: 420 } as const;

/** CSS transition shorthand. At most two animated properties, per the design system rule. */
export function transition(
  properties: string[],
  duration: keyof typeof durations = "fast",
  easing: EasingName = "standard",
): string {
  if (properties.length > 2) {
    throw new Error("The design system allows at most two animated properties.");
  }
  return properties
    .map((property) => `${property} ${durations[duration]}ms ${easings[easing]}`)
    .join(", ");
}

/** Linear() approximation of a critically damped spring, for CSS where JS motion is unavailable. */
export function springLinear(spring: Spring, steps = 24): string {
  const omega = Math.sqrt(spring.stiffness / spring.mass);
  const zeta = spring.damping / (2 * Math.sqrt(spring.stiffness * spring.mass));
  const damped = omega * Math.sqrt(Math.max(0, 1 - zeta * zeta));
  const raw: number[] = [];
  for (let index = 0; index <= steps; index += 1) {
    const t = (index / steps) * (spring.settleMs / 1000);
    const envelope = Math.exp(-zeta * omega * t);
    raw.push(
      1 - envelope * (Math.cos(damped * t) + ((zeta * omega) / damped) * Math.sin(damped * t)),
    );
  }
  // A spring is "settled" before it reaches exactly 1, so the curve is normalised to end at 1.
  const scale = raw[raw.length - 1] || 1;
  const points = raw.map((value, index) =>
    index === raw.length - 1 ? "1.0000" : Math.min(1, Math.max(0, value / scale)).toFixed(4),
  );
  return `linear(${points.join(", ")})`;
}
