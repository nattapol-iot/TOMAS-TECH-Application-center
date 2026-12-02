"use client";

export type BrandTone = "light" | "dark";

const TONES = {
  light: { mark: "/brand/tomastc-mark.png", word: "#0B57A4" },
  dark: { mark: "/brand/tomastc-mark-white.png", word: "#ffffff" },
} as const;

export function BrandMark({ size = 32, tone = "light", className }: { size?: number; tone?: BrandTone; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a fixed-size static brand file gains nothing from the image optimizer
  return <img className={className} src={TONES[tone].mark} alt="TOMAS TECH" height={size} style={{ height: size, width: "auto" }} />;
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
