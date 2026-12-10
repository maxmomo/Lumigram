# Lumigram

Jeu de puzzle mobile (portrait, iOS et Android). Des faisceaux rouges, verts et bleus traversent une grille. Le joueur y pose un nombre limité de miroirs (double ou simple face), prismes et filtres pour que chaque récepteur reçoive exactement sa couleur (rouge + bleu = magenta…). On planifie, puis on lance : la lumière ne se montre qu'au tir.

Stack : Vite, TypeScript strict, PixiJS v8 et Capacitor 9. Les choix techniques sont expliqués dans [DECISIONS.md](DECISIONS.md).

## Prérequis

| Outil | Version | Usage |
|---|---|---|
| Node.js | **24+** (voir `.nvmrc`) | requis par la CLI Capacitor 9 |
| Android Studio | récent, SDK 37 (min 26) | émulateur Android |
| Xcode | 26+ (macOS uniquement) | simulateur iOS |
| Python 3 + Pillow | optionnel | régénérer les icônes et le splash |

```bash
nvm use        # ou toute installation de Node 24
npm install
```

## Développement web

```bash
npm run dev     # http://localhost:5173
npm test        # Vitest : moteur, solveur, vies, niveaux, i18n
npm run build   # tsc strict + build de production dans dist/
```

- `http://localhost:5173/?debug=1` affiche un compteur FPS et la ventilation des frames lentes.
- Sur le web, les publicités sont simulées : un faux écran « Publicité test » s'affiche 3 s, puis la récompense est accordée.
- Pour tester en conditions mobiles, utilisez les DevTools Chrome en mode appareil, par exemple un iPhone 12 (390×844) ou un petit Android (360×640).

## Simulateur iOS (sur un Mac)

```bash
npm install
npm run build
npx cap sync ios
npx cap open ios          # ouvre Xcode
```

Dans Xcode, choisissez un simulateur (par exemple iPhone 16) puis ▶︎ Run. Vous pouvez aussi lancer directement :

```bash
npx cap run ios --target "iPhone 16"
```

`npx cap run ios --list` affiche les simulateurs disponibles. Pour un appareil réel, il faut d'abord configurer la signature (Team) dans Signing & Capabilities.

> `cap sync ios` ne fonctionne pas sous Windows, car il doit créer des liens symboliques Swift Package Manager. Faites cette étape sur un Mac.

## Émulateur Android

1. Dans Android Studio, ouvrez **Device Manager** et créez un appareil virtuel (par exemple Pixel 8, API 35+), puis démarrez-le.
2. Lancez :

```bash
npm run build
npx cap sync android
npx cap run android       # choisit l'émulateur démarré
```

Vous pouvez aussi passer par `npx cap open android`, puis ▶︎ Run dans Android Studio.

Astuce : pour profiter du rechargement à chaud pendant le développement, lancez `npm run dev -- --host`, puis ajoutez temporairement `server: { url: 'http://10.0.2.2:5173', cleartext: true }` dans `capacitor.config.ts`. Retirez-le avant tout build de publication.

## Niveaux

Les 30 niveaux sont des fichiers JSON dans `src/levels/` :
- les tutoriels 1 à 6 sont écrits à la main dans `scripts/level-specs.ts` ;
- les niveaux 7 à 30 sont **générés** à partir des specs du même fichier (taille, émetteurs, pièces, récepteurs…).

```bash
npm run levels              # régénère tout (les gros niveaux prennent plusieurs minutes)
npx tsx scripts/build-levels.ts 12 13   # seulement certains niveaux
npm test                    # rejoue chaque solution, vérifie unicité et pièces toutes nécessaires
```

Le générateur (`scripts/level-gen.ts`) et le solveur exhaustif (`src/engine/solver.ts`) garantissent pour chaque niveau :
- une **solution unique** ;
- un inventaire **entièrement nécessaire**.

Le principe est détaillé dans DECISIONS.md.

## Vérifications automatiques dans le navigateur

Ces commandes nécessitent `npm run dev` lancé et Google Chrome installé.

```bash
npm run check:browser -- shots    <dossier>   # captures de tous les écrans FR/EN
npm run check:browser -- play     <dossier>   # joue L1–L6 en ne faisant que ce que montre la main
npm run check:browser -- perf     <dossier>   # CPU ×4 : pose les pièces, rate un tir, corrige, gagne (LEVEL=30)
npm run check:browser -- gallery  <dossier>   # chaque niveau, au départ et résolu (LEVELS=7,8 pour filtrer)
npm run check:browser -- boosters <dossier>   # Indice / Aperçu / Annuler
```

## Icônes et splash

```bash
npm run assets    # Pillow : génère icônes et splash Android/iOS dans les projets natifs
```

## Publicité (AdMob)

Le code contient **uniquement les identifiants de test officiels de Google** :

- l'App ID dans `AndroidManifest.xml` et `Info.plist` ;
- les blocs « récompensé » dans `src/services/ads.ts`.

Avant de publier, remplacez-les par vos identifiants réels en dehors du code versionné (variables de build, fichiers non suivis), puis passez `initializeForTesting` à `false`.

## Build dans le cloud (Codemagic)

Le fichier `codemagic.yaml` décrit deux workflows : `android-release` (AAB vers Google Play, piste interne, en brouillon) et `ios-release` (IPA vers TestFlight). Les deux se lancent quand on pousse un tag `v*` (par exemple `git tag v1.0.0 && git push --tags`), ou à la main depuis Codemagic. Chacun installe Node 24, lance les tests, fait `npm run build` puis `cap sync`. Le numéro de build (`versionCode` Android, `CURRENT_PROJECT_VERSION` iOS) est celui de Codemagic (`BUILD_NUMBER`). Aucun secret n'est dans le dépôt.

Mise en place, une seule fois :

1. Pousser le dépôt sur GitHub, GitLab ou Bitbucket, puis dans Codemagic : *Add application* → choisir le dépôt → *Codemagic YAML*.
2. Android, clé d'upload : en créer une (`keytool -genkey -v -keystore lumigram-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`), la garder hors du dépôt, puis l'importer dans *Team settings → Code signing identities → Android keystores* sous le nom **`lumigram_upload_key`**.
3. Google Play : créer l'app dans la Play Console et y téléverser **le premier AAB à la main** (l'API ne peut pas créer l'app). Activer la signature par Google Play. Créer un compte de service Google Cloud avec accès à l'app (*Utilisateurs et autorisations*), télécharger sa clé JSON et la coller dans un groupe de variables **`google_play`**, variable **`GCLOUD_SERVICE_ACCOUNT_CREDENTIALS`** (cochée *Secret*).
4. iOS : dans App Store Connect, créer l'app avec l'identifiant `app.lumigram.game`, puis une clé API (*Utilisateurs et accès → Intégrations*, rôle *App Manager*). L'ajouter dans *Team settings → Team integrations → Developer Portal* sous le nom **`Lumigram ASC`**. Dans *Code signing identities*, générer ou importer un certificat de distribution, puis récupérer le profil App Store de `app.lumigram.game` (*Fetch profiles*).
5. Lancer `android-release` puis `ios-release` à la main pour un premier essai, et lire les logs.

Avant la vraie sortie, remplacer les identifiants AdMob de test par les vrais **via la configuration native du build** (voir « Publicité »), jamais en dur dans le code commun.

## Structure

```
src/engine/     moteur pur (step, toggle, undo), solveur, vies
src/render/     rendu PixiJS (plateau, tracé, particules)
src/ui/         écrans HTML/CSS, contrôleur de partie, tutoriel
src/services/   sauvegarde, haptique, audio, publicité
src/i18n/       fr.json / en.json + t()
src/levels/     30 niveaux JSON
store/          fiches magasin FR/EN
tests/          Vitest
```
