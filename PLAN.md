# Plan de développement

## Choix techniques

| Décision | Choix | Pourquoi |
|---|---|---|
| Type d'app | PWA | S'installe depuis le navigateur sur iPhone et Android, sans store ni compte développeur ; un seul code |
| Stack | HTML, CSS et JS modules, sans framework ni build | Petit périmètre, rien à maintenir, déploiement statique |
| Lecture du PDF | pdf.js embarqué, analyse des positions du texte | Le PDF reste le format d'entrée, sans étape manuelle |
| Stockage | IndexedDB, sur l'appareil | Pas de serveur ni de compte ; export/import JSON comme sauvegarde |
| Hors ligne | Service worker, toute l'app en cache | Utilisable au lit, même en mode avion |
| Hébergement | GitHub Pages | Gratuit, HTTPS (obligatoire pour une PWA), mise à jour par push |
| Révision | Leitner, 6 boîtes (1 à 32 jours) | Simple, prévisible, efficace pour du vocabulaire |

## MVP (v1, livré)

1. **Import de PDF** : détection des colonnes par l'en-tête, cellules multi-lignes, en-tête
   répété à chaque page, déduplication par mot (la progression est conservée).
2. **Session du soir** : mots dus plus N nouveaux, carte recto/verso, « À revoir » / « Je savais »
   (boutons ou glisser), cartes ratées repassées en fin de session, écran « Bonne nuit ».
3. **Jeu Relier** : 3 manches de 4 mots, à relier à leur définition, leurs synonymes ou leur traduction.
4. **Jeu Synonymes** : 8 questions, 1 à 3 bons synonymes parmi 6 ; les leurres sont tirés des
   synonymes des autres mots, sans jamais être un vrai synonyme.
5. **Mots** : liste et recherche, détail (progression, réapprendre, supprimer), fichiers importés
   (retirer un PDF et ses mots).
6. **Réglages** : nouveaux mots par soir, sens des cartes (EN→FR, FR→EN, mélangé), export et restauration.
7. **Installable** : manifeste, icônes, cache hors ligne.

## Pistes pour la suite

- Rappel le soir par notification (possible pour une PWA installée, iOS 16.4+).
- Partager un PDF directement vers l'app (*share target*, Android uniquement).
- Mode « écoute » : prononciation du mot (synthèse vocale du navigateur).
- Jeu « phrase à trous » à partir de la phrase d'exemple.
- Synchronisation entre appareils (demanderait un petit backend).
