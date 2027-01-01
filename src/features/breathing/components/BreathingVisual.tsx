import type { CSSProperties } from "react";
import styles from "./BreathingVisual.module.css";

type VisualMode = "breathing" | "retention" | "recovery-inhale" | "recovery-hold" | "recovery-out";
type BreathingVisualProps = {
  mode: VisualMode;
  phase?: "in" | "out";
  durationMs?: number;
  paused?: boolean;
};
type VisualStyle = CSSProperties & { "--breathing-duration": string; "--rotation-duration": string };

const LAYERS = [
  "tone1",
  "tone2",
  "tone3",
  "tone4",
  "tone5",
  "tone6",
];

export function BreathingVisual({ mode, phase = "in", durationMs = 18_000, paused = false }: BreathingVisualProps) {
  const isBreathing = mode === "breathing";
  const isInhaling = phase === "in";
  const isRecoveryInhale = mode === "recovery-inhale";
  const isRecoveryOut = mode === "recovery-out";
  const style: VisualStyle = {
    "--breathing-duration": `${durationMs}ms`,
    "--rotation-duration": mode === "retention" ? "240s" : `${durationMs}ms`,
  };
  const label = mode === "retention" ? "rétention" : mode === "recovery-inhale" ? "inspiration de récupération" : mode === "recovery-hold" ? "maintien de récupération" : mode === "recovery-out" ? "expiration de récupération" : "respiration guidée";

  const displayText = isRecoveryOut || (isBreathing && !isInhaling) ? "OUT" : isBreathing || isRecoveryInhale ? "IN" : "";
  return (
    <div
      className={`${styles.visual} ${styles[mode]} ${isBreathing && (isInhaling ? styles.inhaling : styles.exhaling)} ${paused ? styles.paused : ""}`}
      style={style}
      role="img"
      aria-label={`Animation de ${label}${paused ? ", en pause" : ""}`}
    >
      <div className={`${styles.square} ${styles.lightSquare}`} aria-hidden="true" />
      <div className={`${styles.fill} ${isRecoveryInhale ? styles.recoveryFillIn : ""} ${isRecoveryOut ? styles.recoveryFillOut : ""}`} aria-hidden="true">
        <div className={`${styles.label} ${styles.filledLabel}`}><span className={displayText === "IN" ? styles.visible : ""}>{displayText === "IN" ? "INSPIRE" : displayText === "OUT" ? "EXPIRE" : ""}</span></div>
      </div>
      <div className={styles.label} aria-hidden="true"><span className={displayText === "OUT" ? styles.visible : ""}>{displayText === "OUT" ? "EXPIRE" : displayText === "IN" ? "INSPIRE" : ""}</span></div>
      <div className={styles.layerStack} aria-hidden="true">
        {LAYERS.map((color) => (
          <div
            key={color}
            className={`${styles.layer} ${styles[color]}`}
          />
        ))}
      </div>
    </div>
  );
}
