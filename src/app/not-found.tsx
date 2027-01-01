
import Link from "next/link";
import styles from "./not-found.module.css";

export default function NotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.visual} aria-hidden="true">
          <div className={styles.square} />
          <span>404</span>
        </div>

        <p className={styles.eyebrow}>OUPS, MAUVAIS CHEMIN</p>

        <h1>Ça arrive de se perdre…</h1>

        <p className={styles.description}>
          {`Cette page ne mène nulle part. Le plus important,
          c'est de retrouver une direction qui nous convient.`}
        </p>

        <Link href="/" className={styles.button}>
          {`Retour à l'accueil`}
        </Link>

        <p className={styles.footer}>
          Respire. Tout va bien.
        </p>
      </div>
    </main>
  );
}
