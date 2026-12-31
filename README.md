# Breathing Session

Réinitialisation du projet historique sur une base Next.js moderne, statique et TypeScript.

## Stack

- Next.js 16.5.2 — App Router
- React 19
- TypeScript strict
- Zustand 5 + middleware `persist`
- Export statique Next.js (`output: "export"`)
- Aucun backend, aucune API Route, aucune base de données, aucune authentification

Node.js 20.9 ou supérieur est requis par Next.js 16.

## Démarrer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:3000.

Commandes utiles :

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Le build statique est généré dans `out/`.

## Structure

```text
src/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── features/
│   └── breathing/
│       ├── components/
│       │   ├── BreathingVisual.tsx
│       │   └── BreathingVisual.module.css
│       ├── machine.ts
│       └── types.ts
└── store/
    └── useRoot.ts
```

### Logique reprise de l'ancien projet

- `WARMUP_FAST_SPEED = 2680` et `WARMUP_SLOW_SPEED = 3640` sont conservés.
- Les noms de phases historiques `warm-up`, `training` et `recovery` restent la base du vocabulaire métier.
- `warmUpRep` et `warmUpSpeed` sont conservés dans la configuration.
- `APNEA_SESSION` représente désormais une session complète ; les tours sont regroupés dans `apneaSession`. L'ancien type représentait en pratique une ligne par tour, ce qui compliquait le calcul des statistiques et les exports.
- `relativeId` reste le numéro de tour.
- La récupération conserve les valeurs de l'ancien code : 3 secondes d'inspiration puis 15 secondes de rétention, avec une commande permettant de passer la récupération.
- Les statistiques sont calculées depuis les sessions enregistrées au lieu d'être maintenues dans plusieurs états React.

### Règles du timer

- Le rythme Fast/Slow et le nombre de respirations sont choisis avant la session et ne changent pas en cours de route.
- Une respiration complète = une inspiration et une expiration, chacune durant la durée sélectionnée.
- La rétention (`training`) est libre et se termine manuellement.
- La pause n'est disponible que pendant `warm-up-in` et `warm-up-out`.
- La récupération peut être passée à tout moment.
- En fin de récupération, le choix est manuel : nouveau tour ou fin de session.
- Interrompre pendant une rétention enregistre le temps écoulé comme rétention incomplète.
- Le chronométrage se base sur des timestamps et des échéances de phase, pas sur l'accumulation de ticks `setInterval`.
- L'animation `BreathingVisual` est pilotée par la phase de la machine et la durée Fast/Slow ; le CSS ne décide jamais des transitions. Elle se met en pause avec les respirations guidées et respecte `prefers-reduced-motion`.

## Persistance et sauvegarde

Zustand `persist` enregistre uniquement :

- l'historique des sessions ;
- la configuration préférée ;
- l'acceptation de l'écran de sécurité.

Le timer actif reste en mémoire. Un rafraîchissement ou une fermeture pendant une session déclenche une sauvegarde comme session interrompue via `beforeunload` lorsque le navigateur le permet. L'historique peut être exporté et importé au format JSON versionné. L'import reconnaît aussi l'ancien export plat `APNEA_SESSION[]` et regroupe ses tours par `sessionId`.

Les données sont propres à ce navigateur et à cette origine. Il n'y a pas de synchronisation entre appareils. L'export JSON est donc important pour conserver une copie indépendante.

## À faire ensuite

- Ajouter des tests automatisés de la machine à états (transitions, pause/reprise, interruption, import/export).
- Ajouter une migration facultative des anciens exports `APNEA_SESSION[]` (ancien format plat par tour) vers le nouveau format groupé par session.
- Ajouter un historique détaillé et des graphiques, une fois la logique validée.
- Décider si l'application doit fonctionner hors ligne via un service worker/PWA.

## Sécurité

L'application ne fournit pas de conseil médical et ne fixe aucun objectif de rétention. Les exercices respiratoires peuvent entraîner des étourdissements ou une perte de connaissance. Utiliser uniquement dans un environnement sûr, assis ou allongé, jamais dans l'eau ou à proximité de l'eau, en conduisant ou debout. Ne pas forcer et arrêter en cas de malaise. En cas de doute sur l'adéquation de cette pratique à sa situation, demander conseil à un professionnel de santé.


### Animations et apparence

- Un seul composant visuel accompagne toutes les phases. Les carrés partagent le même centre et le même point de rotation ; leur taille varie légèrement pour laisser apparaître un dégradé de six tons.
- Pendant la respiration guidée, le carré foncé se remplit et se vide verticalement. Les couleurs s’adaptent au thème clair ou bleu nuit.
- Pendant la rétention, six carrés en dégradé tournent en sens opposés. Chaque carré effectue un tour complet en 240 secondes : les deux sens se rejoignent visuellement toutes les 30 secondes, sans redémarrage brutal au point de rencontre.
- Pendant la récupération, six carrés tournent dans le même sens. Ils partent d’angles différents et convergent vers la même orientation à la fin de la fenêtre de récupération de 18 secondes.
- À la fin d’un tour, la composition reste affichée et le message indique le numéro du tour terminé.
- Le chronomètre est volontairement affiché à la seconde, sans centièmes.
- Le thème bleu nuit / crème est accessible depuis le bouton lune/soleil dans l’en-tête ; le choix est conservé localement dans le navigateur.
- Les animations respectent `prefers-reduced-motion`. Elles restent purement visuelles et ne pilotent jamais le chronomètre.

## Animations et raccourci clavier

- La palette des animations reste bleu nuit / crème dans les deux thèmes.
- Les six carrés ont la même dimension et partagent le même centre.
- Pendant la rétention, les extrêmes bleu et crème tournent en sens opposés et se réalignent toutes les 30 secondes, sans remise à zéro.
- La récupération se déroule en trois temps visuels : inspiration avec remplissage vertical (3 s), convergence des six carrés pendant le maintien (15 s), puis expiration avec vidage vertical.
- Les transitions visuelles utilisent un fondu croisé pour éviter les changements brusques entre les familles d'animation.
- Sur ordinateur, la barre espace termine la rétention ou démarre le tour suivant lorsque le tour est terminé. Le raccourci est ignoré lorsque le focus est dans un champ ou sur un bouton.
