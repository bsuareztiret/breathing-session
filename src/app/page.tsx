"use client";

import { ChangeEvent, useEffect, useMemo, useState } from "react";
import {
  APNEA_SESSION,
  BreathingPhase,
} from "@/features/breathing/types";
import { createExportFile, parseExportFile, useRootStore } from "@/store/useRoot";
import { BreathingVisual } from "@/features/breathing/components/BreathingVisual";

const SAFETY_ITEMS = [
  "Je pratiquerai assis ou allongé, dans un endroit où je peux rester en sécurité.",
  "Je ne pratiquerai jamais dans l'eau ou à proximité de l'eau, en conduisant ou debout.",
  "Je ne forcerai jamais la respiration ni la rétention et j'arrêterai si je ressens un malaise.",
  "Je comprends que cette application est un chronomètre, pas un avis médical ni un objectif de performance.",
];

function formatTime(milliseconds: number, hundredths = false) {
  const safe = Math.max(0, milliseconds);
  const minutes = Math.floor(safe / 60_000).toString().padStart(2, "0");
  const seconds = Math.floor((safe % 60_000) / 1_000).toString().padStart(2, "0");
  if (!hundredths) return `${minutes}:${seconds}`;
  const centiseconds = Math.floor((safe % 1_000) / 10).toString().padStart(2, "0");
  return `${minutes}:${seconds}.${centiseconds}`;
}

function getPhaseLabel(phase: BreathingPhase) {
  const labels: Record<BreathingPhase, string> = {
    ready: "Prêt",
    "warm-up-in": "Inspire",
    "warm-up-out": "Expire",
    training: "Rétention",
    "recovery-inhale": "Grande inspiration",
    "recovery-hold": "Récupération",
    "round-complete": "Tour terminé",
    finished: "Session terminée",
    paused: "En pause",
  };
  return labels[phase];
}

function getBestRetention(sessions: APNEA_SESSION[]) {
  return sessions
    .flatMap((session) => session.apneaSession)
    .filter((round) => round.trainingCompleted)
    .reduce((best, round) => Math.max(best, round.trainingTime), 0);
}

export default function HomePage() {
  const sessions = useRootStore((state) => state.sessions);
  const settings = useRootStore((state) => state.settings);
  const safetyAcknowledged = useRootStore((state) => state.safetyAcknowledged);
  const current = useRootStore((state) => state.current);
  const setSettings = useRootStore((state) => state.setSettings);
  const acknowledgeSafety = useRootStore((state) => state.acknowledgeSafety);
  const startSession = useRootStore((state) => state.startSession);
  const tick = useRootStore((state) => state.tick);
  const pauseWarmup = useRootStore((state) => state.pauseWarmup);
  const resumeWarmup = useRootStore((state) => state.resumeWarmup);
  const finishTraining = useRootStore((state) => state.finishTraining);
  const skipRecovery = useRootStore((state) => state.skipRecovery);
  const startNextRound = useRootStore((state) => state.startNextRound);
  const finishSession = useRootStore((state) => state.finishSession);
  const interruptSession = useRootStore((state) => state.interruptSession);
  const clearCurrent = useRootStore((state) => state.clearCurrent);
  const deleteSession = useRootStore((state) => state.deleteSession);
  const importSessions = useRootStore((state) => state.importSessions);

  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(0);
  const [safetyChecks, setSafetyChecks] = useState<boolean[]>(SAFETY_ITEMS.map(() => false));
  const [importMessage, setImportMessage] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "light";

    const savedTheme = window.localStorage.getItem("breathing-session:theme");
    return savedTheme === "dark" || savedTheme === "light" ? savedTheme : "light";
  });

  function changeTheme(nextTheme: "light" | "dark") {
    const root = document.documentElement;

    root.classList.add("theme-transition");
    root.dataset.theme = nextTheme;

    localStorage.setItem("breathing-session:theme", nextTheme);
    setTheme(nextTheme);

    window.setTimeout(() => {
      root.classList.remove("theme-transition");
    }, 250);
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("breathing-session:theme", theme);
  }, [theme]);

  useEffect(() => {
    let mounted = true;

    const hydrate = async () => {
      try {
        await useRootStore.persist.rehydrate();
      } catch (error) {
        console.error("ERREUR réhydratation :", error);
      } finally {
        if (mounted) {
          setHydrated(true);
        }
      }
    };

    void hydrate();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!current || current.phase === "finished") return;

    const update = () => {
      const timestamp = Date.now();
      setNow(timestamp);
      tick(timestamp);
    };

    update();

    const interval = window.setInterval(update, 40);

    return () => window.clearInterval(interval);
  }, [
    current?.phase,
    current?.phaseStartedAt,
    current?.retentionStartedAt,
    tick,
  ]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      const active = useRootStore.getState().current;
      if (active && active.phase !== "finished" && active.phase !== "ready") {
        useRootStore.getState().interruptSession();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  // Space is a context-aware shortcut: finish retention or start the next round.

  useEffect(() => {
    const handleSpace = (event: KeyboardEvent) => {
      if (
        event.code !== "Space" ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      ) return;

      const target = event.target;

      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        const isShortcutButton = target.closest("[data-space-shortcut]");

        if (
          target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(tag) ||
          target.closest("a, [role='button']") ||
          (tag === "BUTTON" && !isShortcutButton)
        ) return;
      }

      const phase = useRootStore.getState().current?.phase;

      if (phase === "training") {
        event.preventDefault();
        useRootStore.getState().finishTraining();
      } else if (phase === "round-complete") {
        event.preventDefault();
        useRootStore.getState().startNextRound();
      }
    };

    window.addEventListener("keydown", handleSpace);
    return () => window.removeEventListener("keydown", handleSpace);
  }, []);


  const bestRetention = useMemo(() => getBestRetention(sessions), [sessions]);
  const totalRounds = useMemo(() => sessions.reduce((sum, session) => sum + session.apneaSession.length, 0), [sessions]);

  const remainingMs = current && current.phaseStartedAt !== null && current.phaseDurationMs !== null
    ? Math.max(0, current.phaseStartedAt + current.phaseDurationMs - now)
    : current?.phase === "paused" ? current.pausedRemainingMs ?? 0 : 0;
  const retentionElapsed = current?.phase === "training" && current.retentionStartedAt !== null
    ? Math.max(0, now - current.retentionStartedAt)
    : 0;

  const allSafetyChecked = safetyChecks.every(Boolean);

  const handleExport = () => {
    const file = createExportFile(sessions);
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `breathing-session-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = parseExportFile(await file.text());
      const count = importSessions(parsed);
      setImportMessage(`${count} session(s) importée(s).`);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Import impossible.");
    } finally {
      event.target.value = "";
    }
  };

  if (!hydrated) {
    return <main className="page"><p className="muted">Chargement de Breathing Session…</p></main>;
  }

  return (
    <main className="page">
      <header className="topbar">
        <div>
          <p className="eyebrow">RESPIRATION · HISTORIQUE PERSONNEL</p>
          <h1>Breathing Session</h1>
        </div>
        <button className="theme-toggle" type="button" onClick={() => changeTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Activer le thème clair" : "Activer le thème sombre"} title={theme === "dark" ? "Thème clair" : "Thème sombre"}>
          <span aria-hidden="true">{theme === "dark" ? "☼" : "☾"}</span>
        </button>
      </header>

      <section className="stats-grid" aria-label="Statistiques personnelles">
        <article className="stat-card"><span>Sessions</span><strong>{sessions.length}</strong></article>
        <article className="stat-card"><span>Tours enregistrés</span><strong>{totalRounds}</strong></article>
        <article className="stat-card"><span>Meilleure rétention terminée</span><strong>{formatTime(bestRetention)}</strong></article>
      </section>

      {!current || current.phase === "finished" ? (
        <section className="panel setup-panel">
          <div className="section-heading">
            <div><p className="eyebrow">NOUVELLE SESSION</p><h2>Préparer une session</h2></div>
          </div>
          {current?.phase === "finished" && (
            <div className="notice success">
              Session {current.session.sessionStatus === "completed" ? "terminée" : "interrompue"} · {current.session.apneaSession.length} tour(s) enregistré(s).
              <button className="text-button" onClick={clearCurrent}>Fermer le résumé</button>
            </div>
          )}
          <div className="form-grid">
            <label className="field">
              <span>Nombre de respirations guidées</span>
              <input
                type="number" min={1} max={100} step={1}
                value={settings.warmUpRep}
                onChange={(event) => setSettings({ ...settings, warmUpRep: Math.min(100, Math.max(1, Number(event.target.value) || 1)) })}
              />
            </label>
            <fieldset className="field speed-field">
              <legend>Rythme de respiration</legend>
              <div className="choice-row">
                <label className={settings.warmUpSpeed === "fast" ? "choice selected" : "choice"}>
                  <input type="radio" name="speed" checked={settings.warmUpSpeed === "fast"} onChange={() => setSettings({ ...settings, warmUpSpeed: "fast" })}/>
                  <strong>Rapide</strong>
                  {/*<span>2,68 s / phase</span>*/}
                </label>
                <label className={settings.warmUpSpeed === "slow" ? "choice selected" : "choice"}>
                  <input type="radio" name="speed" checked={settings.warmUpSpeed === "slow"} onChange={() => setSettings({ ...settings, warmUpSpeed: "slow" })}/>
                  <strong>Lent</strong>
                  {/*<span>3,64 s / phase</span>*/}
                </label>
              </div>
            </fieldset>
          </div>

          {!safetyAcknowledged ? (
            <div className="safety-box">
              <h3>Avant de commencer : sécurité</h3>
              <p>Cette pratique peut provoquer des étourdissements ou une perte de connaissance. Utilise ce timer uniquement dans un environnement sûr. En cas de doute sur son adéquation à ta situation, demande conseil à un professionnel de santé.</p>
              {SAFETY_ITEMS.map((item, index) => (
                <label className="check-row" key={item}>
                  <input type="checkbox" checked={safetyChecks[index]} onChange={(event) => setSafetyChecks((previous) => previous.map((checked, i) => i === index ? event.target.checked : checked))}/>
                  <span>{item}</span>
                </label>
              ))}
              <button className="primary-button" disabled={!allSafetyChecked} onClick={acknowledgeSafety}>{`J'ai lu et compris`}</button>
            </div>
          ) : (
            <div className="start-row">
              <p className="muted">Le rythme restera identique pendant toute la session. Chaque tour se termine par une récupération que tu peux interrompre.</p>
              <button className="primary-button" onClick={() => startSession(settings)}>Commencer</button>
            </div>
          )}
        </section>
      ) : (
        <section className="panel timer-panel">
          <div className="section-heading">
              <div>
                <p className="eyebrow">
                  SESSION EN COURS · TOUR {current.currentRound}
                </p>
                <h2>
                  {current.isLastBreath && current.phase === "warm-up-in"
                    ? "Dernière inspiration"
                    : current.isLastBreath && current.phase === "warm-up-out"
                      ? "Dernière expiration"
                      : getPhaseLabel(current.phase)}
                </h2>
              </div>
            <button className="subtle-button" onClick={() => { if (window.confirm("Interrompre et enregistrer cette session ?")) interruptSession(); }}>Interrompre</button>
          </div>
          {(current.phase === "warm-up-in" || current.phase === "warm-up-out" || current.phase === "paused" || current.phase === "training" || current.phase === "recovery-inhale" || current.phase === "recovery-hold" || current.phase === "round-complete") && (
            <div className="breathing-visual-wrap">
              <BreathingVisual
                mode={current.phase === "training" ? "retention" : current.phase === "recovery-inhale" ? "recovery-inhale" : current.phase === "recovery-hold" ? "recovery-hold" : current.phase === "round-complete" ? "recovery-out" : "breathing"}
                phase={current.phase === "paused"
                  ? current.pausedFromPhase === "warm-up-in" ? "in" : "out"
                  : current.phase === "warm-up-in" ? "in" : "out"}
                durationMs={current.phase === "warm-up-in" || current.phase === "warm-up-out" || current.phase === "paused"
                  ? current.session.sessionConfig.warmUpSpeed === "fast" ? 2680 : 3640
                  : current.phase === "recovery-inhale" ? 3_000 : current.phase === "recovery-hold" ? 15_000 : 1_200}
                paused={current.phase === "paused"}
              />
            </div>
          )}
          <div className="timer-display" aria-live="off">
            {current.phase === "training" ? formatTime(retentionElapsed) :
              current.phase === "round-complete" ? "00:00" : formatTime(remainingMs)}
          </div>
          <p className="phase-caption">
            {current.phase === "warm-up-in" || current.phase === "warm-up-out"
              ? current.isLastBreath
              ? "Dernière respiration. Prépare-toi tranquillement à la rétention."
              : `Respiration ${current.currentBreath} / ${current.session.sessionConfig.warmUpRep}`
              : current.phase === "training" ? "Termine la rétention quand tu le souhaites. Ne cherche pas à battre un record."
              : current.phase === "recovery-inhale" ? "Inspiration de récupération — tu peux passer cette phase à tout moment."
              : current.phase === "recovery-hold" ? "Récupération — ne force pas et arrête si tu ressens un malaise."
              : current.phase === "round-complete" ? `Tour ${current.currentRound} terminé. Prends ton temps, puis tu peux terminer la session ou commencer un nouveau tour.`
              : current.phase === "paused" ? "La respiration guidée est en pause."
              : ""}
          </p>
          <div className="progress-meta">
              <span>
                {current.isLastBreath && current.phase === "warm-up-in"
                  ? "DERNIÈRE INSPIRATION"
                  : current.isLastBreath && current.phase === "warm-up-out"
                  ? "DERNIÈRE EXPIRATION"
                  : current.phase === "warm-up-in"
                  ? "IN"
                  : current.phase === "warm-up-out"
                  ? "OUT"
                  : getPhaseLabel(current.phase)}
            </span>
            <span>{current.session.sessionConfig.warmUpSpeed === "fast" ? "RAPIDE" : "LENT"}</span>
          </div>
          <div className="progress-track"><div className="progress-fill" style={{ width: `${current.phase === "warm-up-in" || current.phase === "warm-up-out" ? (current.currentBreath / current.session.sessionConfig.warmUpRep) * 100 : current.phase === "round-complete" ? 100 : 0}%` }}/></div>

          <div className="timer-actions">
            {(current.phase === "warm-up-in" || current.phase === "warm-up-out") && <button className="secondary-button" onClick={pauseWarmup}>Pause</button>}
            {current.phase === "paused" && <button className="primary-button" onClick={resumeWarmup}>Reprendre</button>}
            {current.phase === "training" &&
                <button
                  data-space-shortcut
                  className="primary-button"
                  onClick={finishTraining}
                >
                  Terminer la rétention
                  <kbd className="shortcut-key">
                    Espace
                  </kbd>
                </button>}
            {(current.phase === "recovery-inhale" || current.phase === "recovery-hold") && <button className="secondary-button" onClick={skipRecovery}>Passer la récupération</button>}
            {current.phase === "round-complete" && <>
              <button className="secondary-button" onClick={finishSession}>Terminer la session</button>
              <button
                data-space-shortcut
                className="primary-button"
                onClick={startNextRound}
              >
                Nouveau tour <kbd className="shortcut-key">Espace</kbd>
              </button>
            </>}
          </div>
          <p className="round-summary">{current.session.apneaSession.length} rétention(s) enregistrée(s) dans cette session.</p>
        </section>
      )}

      <section className="panel history-panel">
        <div className="section-heading">
          <div><p className="eyebrow">DONNÉES LOCALES</p><h2>Historique</h2></div>
          <div className="history-actions">
            <button className="subtle-button" onClick={handleExport} disabled={sessions.length === 0}>Exporter JSON</button>
            <label className="subtle-button file-button">Importer JSON<input type="file" accept="application/json,.json" onChange={handleImport}/></label>
          </div>
        </div>
        {importMessage && <p className="notice">{importMessage}</p>}
        {sessions.length === 0 ? <p className="muted">Aucune session enregistrée pour le moment.</p> : (
          <div className="history-list">
            {sessions.map((session) => (
              <article className="history-item" key={session.id}>
                <div className="history-title">
                  <div><strong>{new Date(session.sessionDate).toLocaleString("fr-BE", { dateStyle: "medium", timeStyle: "short" })}</strong><span>{session.sessionConfig.warmUpRep} respirations · {session.sessionConfig.warmUpSpeed.toUpperCase() === "FAST" ? "RAPIDE" : "LENT"}</span></div>
                  <button className="delete-button" onClick={() => { if (window.confirm("Supprimer cette session de l'historique ?")) deleteSession(session.id); }}>Supprimer</button>
                </div>
                <div className="round-list">
                  {session.apneaSession.map((round) => (
                    <span className="round-chip" key={round.id}>Tour {round.relativeId} · {formatTime(round.trainingTime)}{!round.trainingCompleted ? " · interrompu" : ""}</span>
                  ))}
                </div>
                <span className={session.sessionStatus === "completed" ? "status completed" : "status interrupted"}>{session.sessionStatus === "completed" ? "Terminée" : "Interrompue"}</span>
              </article>
            ))}
          </div>
        )}
        <p className="storage-note">Les sessions restent dans le stockage local de ce navigateur. Elles ne sont ni synchronisées ni envoyées à un serveur. Pense à exporter régulièrement une copie JSON.</p>
      </section>

      <footer className="footer-note">Breathing Session · Outil personnel de suivi, sans objectif de performance.</footer>
    </main>
  );
}
