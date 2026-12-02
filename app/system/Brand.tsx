"use client";

export type BrandTone = "light" | "dark";

const MARK_SRC = "/brand/tomastc-mark.png";

// The mark only reads in its own colours, so dark surfaces get it on a white disc instead of a white-only variant.
// The inset is a share of the mark size: CSS percentage padding would resolve against the parent's width.
const TONES = {
  light: { markClass: "brand-mark", inset: 0, word: "#0B57A4" },
  dark: { markClass: "brand-mark brand-mark-disc", inset: 0.1, word: "#ffffff" },
} as const;

export function BrandMark({ size = 32, tone = "light", className }: { size?: number; tone?: BrandTone; className?: string }) {
  const { markClass, inset } = TONES[tone];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a fixed-size static brand file gains nothing from the image optimizer
    <img className={`${markClass} ${className ?? ""}`.trim()} src={MARK_SRC} alt="TOMAS TECH" width={size} height={size} style={{ padding: Math.round(size * inset) }} />
  );
}

export function BrandLockup({ tone = "light", height = 40 }: { tone?: BrandTone; height?: number }) {
  return (
    <span className="brand-lockup" style={{ height }}>
      <BrandMark size={height} tone={tone} />
      <span className="brand-word" style={{ color: TONES[tone].word, fontSize: height * 0.52 }}>
        TOMAS TECH
      </span>
    </span>
  );
}
