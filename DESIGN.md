# Veilleuse — design system de Vocab

Une app qu'on ouvre au lit, lumière éteinte. Tout part de là :

1. **Reposant pour les yeux.** Fond nuit chaud, aucun blanc pur, aucun bleu vif. Le seul
   accent est une lueur ambrée de bougie.
2. **Une seule chose à la fois.** Un écran = une carte, une question, une action principale.
3. **Le pouce, pas l'index.** L'information importante est au centre et dans le tiers haut,
   les actions en bas de l'écran. Rien d'important collé aux bords.
4. **Lent et doux.** Les animations glissent (420 ms, courbe sortante). Rien ne clignote ni ne sursaute.
5. **Le mot est la star.** Les mots anglais sont en serif (Fraunces) ; l'interface est en
   police système, discrète.

Tous les tokens sont des variables CSS sur `:root` dans [css/app.css](css/app.css).

## Couleurs

| Token | Valeur | Usage |
|---|---|---|
| `--bg` | `#15131c` | Fond (encre prune), avec halo `--bg-glow` en haut |
| `--surface` / `--surface-2` | `#1e1b27` / `#282433` | Cartes, boutons, champs / niveau au-dessus |
| `--line` | `#363044` | Bordures fines |
| `--text` | `#efe7da` | Texte principal (papier chaud, jamais `#fff`) |
| `--text-2` / `--text-3` | `#b4abbd` / `#7f778f` | Secondaire / discret |
| `--accent` | `#e8b46c` | Lueur de bougie : action principale, traduction, progression |
| `--ok` | `#a3c7a5` | Sauge : « Je savais », bonne réponse |
| `--ko` | `#dd9c8f` | Terre cuite : « À revoir », erreur (pas de rouge alarmant) |

Les variantes `*-soft` (14 % d'opacité) servent de fond aux états.

## Typographie

| Rôle | Police | Taille |
|---|---|---|
| Mot sur la carte | Fraunces 420 | `--t-3xl` 3.25rem |
| Titres d'écran | Fraunces 450 | `--t-2xl` 2.5rem |
| Traduction | Fraunces (accent) | `--t-xl` 1.75rem |
| Exemple | Fraunces italique | 1.05rem |
| Interface | système | `--t-md` 1rem, `--t-sm`, `--t-xs` |
| Surtitre | système, capitales espacées | `--t-xs`, `--text-3` |

Fraunces est embarquée (`fonts/`), donc l'app reste belle hors ligne.

## Espacements, formes, mouvement

- Espacements en base 4 : `--s1` 4 → `--s7` 48. Gouttière d'écran : 16 px.
- Rayons : `--r-sm` 10 (petits boutons), `--r-md` 14 (boutons, choix), `--r-lg` 22 (cartes, feuilles).
- Cibles tactiles : au moins 44 px ; boutons principaux de 52 px.
- `--t-fast` 160 ms (appui), `--t-slow` 420 ms (entrées d'écran), retournement de carte 560 ms.
- `prefers-reduced-motion` désactive les animations.

## Composants

| Composant | Classe | Notes |
|---|---|---|
| Bouton principal | `.btn.btn-principal` | Ambre, un seul par écran, en bas |
| Bouton secondaire | `.btn` | Surface + bordure |
| Réponses | `.btn-ok` / `.btn-ko` | Fond doux, texte coloré |
| Bouton discret | `.btn-fantome` | Sans bordure |
| Destruction | `.btn-danger` | Toujours suivi d'une confirmation |
| Flashcard | `.flashcard > .face.recto / .verso` | Retournement 3D, glisser à droite = su, à gauche = à revoir |
| Choix de jeu | `.choix` (+ `.juste`, `.faux`, `.manque`, `[aria-pressed]`) | `.manque` = bonne réponse oubliée (pointillés) |
| Tuile | `.tuile` | Entrée vers un jeu |
| Statistique | `.stats > .stat` | Trois chiffres maximum |
| Niveau | `.niveau` | 6 points = 6 boîtes de Leitner |
| Feuille | `.feuille` | Panneau qui monte du bas (détail d'un mot, confirmations) |
| Segmenté | `.segment` | Choix exclusif (mode de jeu, sens des cartes) |
| Toast | `.toast` (`.erreur`) | Retour d'import, 4 s |

## Ton

On tutoie, phrases courtes, chaleureuses, jamais culpabilisantes : « Tout est révisé pour
ce soir », « Bonne nuit », « Presque ». On ne dit jamais « échec » ou « retard ».
