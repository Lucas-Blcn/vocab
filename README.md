# Vocab — flashcards du soir

PWA pour réviser, le soir sur ton téléphone, le vocabulaire anglais relevé dans tes lectures
et tes vidéos. Tu importes les PDF générés par l'IA (tableau *Mot · Traduction · Définition ·
Exemple · Synonymes*) et chaque mot devient une carte.

- **Ce soir** : session de répétition espacée. Les mots dus, plus quelques nouveaux (10 par défaut).
- **Jeux** : *Relier* (mot ↔ définition, synonymes ou traduction) et *Synonymes* (QCM à plusieurs réponses).
- **Mots** : import de PDF, recherche, détail d'un mot, fichiers importés, réglages, sauvegarde.

Aucun serveur ni compte : tout est stocké sur le téléphone (IndexedDB) et l'app marche hors ligne.

## Format de PDF attendu

Un tableau dont la ligne d'en-tête contient (dans cet ordre ou un autre) :
`Mot` · `Traduction (FR)` · `Définition en anglais` · `Phrase d'exemple` · `Synonymes`.
L'en-tête peut se répéter sur chaque page. Les synonymes sont séparés par des virgules.
Réimporter un mot déjà connu met à jour son contenu sans perdre ta progression.

Si tu changes d'IA ou de prompt, garde ces titres de colonnes : c'est grâce à eux que l'app
retrouve les colonnes. Un PDF scanné (image) ne peut pas être lu.

## Répétition espacée

Boîtes de Leitner : une carte sue passe à la boîte suivante et revient après 1, 2, 4, 8, 16
puis 32 jours. Une carte ratée revient en boîte 1 (demain) et repasse une fois en fin de
session. Un mot est « maîtrisé » à partir de la boîte 5. Les jeux n'affectent pas ce calendrier.

## Développement

Pas de build : HTML, CSS et JS modules natifs. pdf.js est embarqué dans `vendor/`.

```sh
npm test                       # parseur PDF, répétition espacée, jeux (node --test)
python3 -m http.server 8000    # puis http://localhost:8000
node scripts/icones.mjs        # régénère les icônes
```

À chaque déploiement, incrémente `VERSION` dans [sw.js](sw.js), sinon les téléphones gardent l'ancienne version en cache.

## Déployer sur GitHub Pages

1. Crée un dépôt sur GitHub (par exemple `vocab`), puis :
   ```sh
   git remote add origin git@github.com:<toi>/vocab.git
   git push -u origin main
   ```
2. Sur GitHub : *Settings → Pages → Build and deployment → Deploy from a branch*, branche `main`, dossier `/ (root)`.
3. Une minute plus tard, l'app est sur `https://<toi>.github.io/vocab/`.

## Installer sur le téléphone

- **iPhone (Safari)** : ouvre l'URL, puis *Partager → Sur l'écran d'accueil*.
- **Android (Chrome)** : ouvre l'URL, puis *menu ⋮ → Installer l'application*.

Pour importer un PDF : onglet *Mots → Importer un PDF*, puis choisis le fichier dans *Fichiers*
(iPhone) ou dans les téléchargements (Android).

**Sauvegarde** : tes mots ne vivent que sur ce téléphone. Utilise de temps en temps
*Mots → Réglages → Exporter* (un fichier JSON à garder dans iCloud ou Drive). *Restaurer*
le recharge, par exemple sur un nouveau téléphone.
