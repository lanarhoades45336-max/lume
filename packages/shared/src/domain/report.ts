export const REPORT_REASONS = [
  "spam",
  "harassment",
  "nudity",
  "violence",
  "self_harm",
  "misinformation",
  "impersonation",
  "other",
] as const;

export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportSeverity = "low" | "medium" | "high";

export type ReportClassification = {
  reason: ReportReason;
  severity: ReportSeverity;
  confidence: number;
  matched: string[];
};

type Rule = { reason: ReportReason; severity: ReportSeverity; patterns: RegExp[]; weight: number };

const RULES: Rule[] = [
  {
    reason: "self_harm",
    severity: "high",
    weight: 1,
    patterns: [/suicid/i, /self[- ]?harm/i, /me matar/i, /me cortar/i, /kill (my|them)sel(f|ves)/i],
  },
  {
    reason: "nudity",
    severity: "high",
    weight: 0.9,
    patterns: [/nude|nudes|nudity/i, /porn|porn[oô]/i, /explicit/i, /pelad[oa]/i],
  },
  {
    reason: "violence",
    severity: "high",
    weight: 0.85,
    patterns: [/blood|gore/i, /violence|violent/i, /matar|morte/i, /animal abuse/i],
  },
  {
    reason: "harassment",
    severity: "medium",
    weight: 0.8,
    patterns: [/harass/i, /bully|bullying/i, /amea[cç]a|threat/i, /racis|homof[oó]b|transf[oó]b/i],
  },
  {
    reason: "impersonation",
    severity: "medium",
    weight: 0.75,
    patterns: [/impersonat/i, /fake account/i, /perfil falso/i, /se passando/i],
  },
  {
    reason: "misinformation",
    severity: "medium",
    weight: 0.6,
    patterns: [/misinformation|desinforma/i, /fake news/i, /hoax|golpe/i],
  },
  {
    reason: "spam",
    severity: "low",
    weight: 0.5,
    patterns: [
      /spam/i,
      /promo|desconto|coupon/i,
      /follow for follow|f4f/i,
      /compre agora|buy now/i,
    ],
  },
];

const SEVERITY_ORDER: Record<ReportSeverity, number> = { low: 0, medium: 1, high: 2 };

/** Deterministic first pass; a human reviews anything at medium or above. */
export function classifyReport(text: string): ReportClassification {
  const haystack = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  let best: ReportClassification = {
    reason: "other",
    severity: "low",
    confidence: 0.1,
    matched: [],
  };

  for (const rule of RULES) {
    const matched = rule.patterns.filter((pattern) => pattern.test(haystack)).map((p) => p.source);
    if (matched.length === 0) continue;
    const confidence = Math.min(0.99, rule.weight * (0.7 + 0.1 * matched.length));
    if (
      SEVERITY_ORDER[rule.severity] > SEVERITY_ORDER[best.severity] ||
      confidence > best.confidence
    ) {
      best = {
        reason: rule.reason,
        severity: rule.severity,
        confidence: Number(confidence.toFixed(2)),
        matched,
      };
    }
  }
  return best;
}

export function requiresHumanReview(classification: ReportClassification): boolean {
  return classification.severity !== "low" || classification.confidence >= 0.6;
}

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: "Spam or scam",
  harassment: "Harassment",
  nudity: "Nudity",
  violence: "Violence",
  self_harm: "Self-harm",
  misinformation: "Misinformation",
  impersonation: "Impersonation",
  other: "Something else",
};
