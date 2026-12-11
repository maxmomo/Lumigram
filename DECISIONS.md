# DECISIONS — Lumigram

Choix techniques et points non spécifiés tranchés pendant le développement.

## v2 : refonte de la mécanique (10/12/2026)

La v1 (aiguillages à tourner pour tracer une figure d'un seul trait) ne demandait pas assez de réflexion. Le coût en coups d'une rotation de flèche n'était pas clair, et les couleurs n'apportaient rien. Après les retours du joueur, la mécanique est devenue :

- **Sources fixes**, chacune émettant un faisceau rouge, vert ou bleu, ou un mélange.
- **Bases** à allumer avec exactement leur couleur.
- **Cristaux** que la lumière doit traverser avec exactement leur couleur.
- Un **inventaire limité** de pièces à poser : **miroir**, **prisme** et **filtre**.
- **Mélange additif RVB** : R + V = jaune, R + B = magenta, V + B = cyan, les trois = blanc.
- **Planifier puis Lancer** : la lumière reste invisible jusqu'au tir, et un tir raté coûte une vie.

Ces trois choix (planifier puis lancer, RVB, miroir + prisme + filtre + cristaux) ont été validés par le joueur.

## v3 : lisibilité des éléments et plus d'objets (10/12/2026)

Retours du joueur : on ne comprenait pas à quoi servait chaque élément, il n'y avait pas assez de prismes ni d'objets, et le miroir semblait n'avoir qu'une face. Changements :

- **Une silhouette par rôle** (avant, tout était un disque à quartiers) :
  - **Émetteur** (ex-source) : boîtier carré, buse vers le faisceau, lentille de sa couleur.
  - **Récepteur** (ex-base) : cible ronde à encoches, avec une coupelle et la « recette » de sa couleur en points R/V/B.
  - **Porte** (ex-cristal) : crochets d'angle de sa couleur, qu'un faisceau doit traverser.
  - **Prisme** : triangle de verre marqué d'un « T » (une entrée, deux sorties sur les côtés).
  - **Filtre** : vitre teintée.
  - **Miroir** : lame identique sur ses deux faces.
- **Miroir simple face** (nouvelle pièce) : la face brillante réfléchit, le dos sombre et hachuré **arrête** la lumière (choix du joueur). Il tourne en 4 positions, d'un quart de tour par toucher.
- **Objets réels (v3.1, 10/12/2026).** Les silhouettes abstraites ci-dessus ne se comprenaient toujours pas. Le joueur a choisi des objets connus, et les noms suivent :
  - **Projecteur** (ex-émetteur) : boîtier à ailettes, face avant allumée, cône de lumière vers la sortie. Sa face avant est au centre de la case, là où part le faisceau.
  - **Ampoule** (ex-récepteur) : ampoule à culot, éteinte (verre sombre, contour de sa couleur, recette en points dans le verre), qui se remplit de sa couleur quand elle reçoit la bonne. L'objectif devient « Allume chaque ampoule avec sa couleur exacte ».
  - **Anneau** (ex-porte) : cerceau épais de sa couleur, que le faisceau traverse en son centre.
  - **Mur** : briques.
  - **Miroir** : lame argentée dans un cadre sombre ; **filtre** : vitre colorée dans un cadre ; **prisme** : bloc de verre teinté avec un reflet.
  - Le code garde les noms internes (`source`, `target`, `crystal`).
- **Explications :** toucher n'importe quel élément du plateau, ou sélectionner une pièce de l'inventaire, ouvre une bulle (icône, nom, une phrase avec sa couleur). La première fois qu'un élément apparaît, une carte « Nouveau » le présente (mémorisé dans la sauvegarde). Le texte explicatif reste hors des tutoriels, qui restent montrés par la main.
- **Règle du prisme inchangée** (gauche + droite, rien tout droit), confirmée par le joueur. Le « T » la montre.
- **Plus d'objets :** prismes dès le niveau 8, jusqu'à 3 par niveau, miroirs simple face dans 8 niveaux, et des **pièces pré-posées** (prismes en priorité) qui densifient le plateau sans exploser la recherche du solveur.

### Règles précises

- **Grille :** la lumière va de centre de case en centre de case, dans les 4 directions. Deux faisceaux qui se croisent dans une case vide passent l'un à travers l'autre sans interagir.
- **Miroir :** deux orientations, `/` et `\`. Il est réfléchissant des deux côtés. On le tourne d'un toucher, d'un quart de tour, toujours dans le sens horaire à l'écran.
- **Miroir simple face :** 4 orientations (`r` = quarts de tour depuis `/` face en haut à gauche). Une lumière qui arrive sur la face est réfléchie comme par un miroir ; sur le dos, elle s'arrête. Quand l'inventaire contient aussi des miroirs double face, le générateur ne le pose que là où son dos arrête vraiment un faisceau : sinon les deux miroirs seraient interchangeables et la solution ne serait plus unique. Dans les niveaux qui n'ont que des miroirs simple face, la difficulté est ailleurs : choisir parmi 4 orientations celle qui présente la face au faisceau.
- **Prisme :** sans orientation. Le faisceau entrant ressort des deux côtés, à ±90°, et ne continue pas tout droit. Un prisme fixe et sans rotation reste lisible en 2 s et laisse toute la difficulté au placement.
- **Filtre :** ne laisse passer que les primaires de sa couleur. S'il ne reste rien, la lumière s'arrête sur le filtre.
- **Récepteurs :** ils absorbent la lumière. La couleur reçue est l'union de toutes les primaires qui arrivent, de toutes directions. Elle doit être **exacte** : trop de couleur est une faute autant que pas assez.
- **Portes :** la lumière les traverse sans changer, et l'union des couleurs qui les traversent doit être exacte.
- **Obstacles :** les murs et les sources arrêtent la lumière. Elle sort aussi de la grille par les bords.
- **Accessibilité des couleurs :** chaque récepteur et porte porte sa **recette en points R/V/B** (R en haut, V en bas à droite, B en bas à gauche), et les filtres de couleur composée aussi. La règle du mélange se lit donc sans distinguer les couleurs : un récepteur magenta a des points R et B. Au tir, chaque point s'allume quand sa primaire arrive, et la coupelle se remplit quand la couleur est exacte.
- **Après un tir raté :**
  - Les récepteurs et portes fautifs clignotent en blanc, et non en rouge, car le rouge est une couleur de lumière.
  - Aucun message (retiré le 11/12/2026, à la demande du joueur) : le plateau suffit, et le joueur perd une vie, montrée par une ampoule qui grille dans le HUD.
  - Le plateau revient en planification **avec les pièces en place**.
  - Le tir raté reste affiché en **fantôme** léger, pour apprendre de l'erreur sans révéler le prochain tir.
- **Étoiles :** 3 si c'est réussi du 1er coup, 2 au 2e essai, 1 au-delà. Utiliser l'Indice ou l'Aperçu plafonne à 2 étoiles.
- **« Recommencer »** (pause) vide le plateau mais **garde le compteur d'essais**. Sinon, recommencer après un échec rendrait un « premier essai » gratuit.

### Gestes

- **Placer :** glisser une pièce du plateau d'inventaire vers une case. Toucher une pièce de l'inventaire la sélectionne ; toucher ensuite une case l'y pose.
- **Tourner :** toucher un miroir posé. Toucher un prisme ou un filtre posé affiche sa bulle d'explication.
- **Comprendre :** toucher un émetteur, un récepteur, une porte, un mur ou une pièce pré-posée affiche sa bulle d'explication.
- **Déplacer :** glisser une pièce posée vers une autre case.
- **Reprendre :** glisser une pièce posée hors du plateau.
- **Pièce soulevée :** pendant un glissement, la pièce est dessinée 0,55 case au-dessus du doigt, pour que le doigt ne la cache pas. La case visée est surlignée.
- **Main du tutoriel :** elle reproduit ce décalage, en finissant sous la case et en portant l'icône de la pièce. Un joueur qui copie exactement le geste pose donc la pièce au bon endroit, ce que vérifie `browser-check play`.
- **Lancer :** toucher le bouton Lancer (toucher un émetteur explique désormais ce qu'il fait). Le bouton pulse quand toutes les pièces sont posées.

### Boosters

- **Annuler :** illimité et gratuit. Il défait la dernière action de planification (poser, déplacer, tourner, reprendre). Pendant la planification, une limite à 3 n'aurait que de la friction.
- **Indice (×1 par niveau) :** il pose **une pièce de la solution** à sa place, verrouillée et marquée d'un point doré. Si besoin, il reprend une pièce mal placée du même type.
- **Aperçu (PUB) :** après une vidéo récompensée, il montre pendant 3 s la lumière que produirait le plateau actuel.

## Niveaux : génération et unicité

- **Tutoriels (1–6), faits à la main, un concept chacun :**
  1. Poser un miroir.
  2. Le tourner.
  3. Mélanger rouge et bleu en magenta.
  4. Le prisme.
  5. Le filtre.
  6. Les portes : le chemin court n'est pas le bon.
- **Niveaux générés (7–30)** par `scripts/level-gen.ts`, à partir des specs de `scripts/level-specs.ts` (taille, émetteurs, pièces, récepteurs, portes, murs, pièces pré-posées) :
  1. Les sources sont placées au bord, orientées vers l'intérieur, avec quelques murs.
  2. Les pièces de la solution sont posées une à une sur des cases éclairées. Une anticipation d'un coup vérifie que la pièce suivante aura encore une place, et un bonus favorise la création d'un **point de mélange**.
  3. Les récepteurs sont placés là où la lumière arrive : d'abord le point de mélange, puis les fins de faisceaux. Ils ne doivent ni voler la lumière d'un autre récepteur, ni laisser une pièce dans le noir. Avec des prismes, un faisceau peut sortir de la grille sans récepteur. Un faisceau arrêté par le dos d'un miroir simple face sert alors une porte.
  3 bis. Une partie de la solution peut être **pré-posée** (`fixed`), prismes d'abord : elle sort de l'inventaire et devient un indice à lire.
  4. Le **solveur** cherche toutes les solutions. Chaque solution parasite est éliminée par une **porte**, posée sur une case que la vraie solution éclaire autrement, ou par un **mur**, posé sur une case que seule la solution parasite utilise.
  5. Le niveau est retenu seulement si la solution est **unique** et **utilise tout l'inventaire**. Parmi ~100 à 250 graines, on garde le niveau dont l'arbre de recherche est le plus grand, qui sert de mesure de difficulté.
- **Contrainte de conception :** le nombre de récepteurs vaut au plus émetteurs + prismes − mélanges, puisqu'un récepteur de mélange absorbe deux faisceaux.
- **Progression :**
  - 7–12 : miroirs, mélanges, premiers prismes, miroirs simple face dès le 9.
  - Miroirs simple face aux niveaux 9, 10, 11, 13, 14, 16, 20 et 22. Ils sont absents des 25–30, où leur contrainte de croisement rendait la génération impossible avec 2 à 3 prismes et un mélange imposé.
  - 13–18 : 2 à 3 prismes, pièces pré-posées.
  - 19–24 : filtres, lumière blanche ou composée, avec prismes.
  - 25–30 : tout combiné, 6 à 9 objets sur 6×8.
- **Solveur** (`src/engine/solver.ts`) :
  - Une pièce non éclairée ne sert à rien, donc une solution minimale se construit pièce par pièce sur des cases éclairées au moment de la pose.
  - La recherche ne teste donc que ces cases (complète) et saute les ensembles déjà vus.
  - Les niveaux les plus gros explorent environ 10⁶ nœuds.
- **Tests** (`tests/levels.test.ts`) :
  - Pour chaque niveau, la solution stockée est rejouée via l'API du jeu, glissée pièce à pièce, puis lancée.
  - Pour les niveaux 7–30, le solveur vérifie l'**unicité** et que **toutes les pièces sont nécessaires**.

## Rendu : PixiJS v8 plutôt que Canvas 2D

- Le plateau est fait de **sprites réutilisés** (faisceaux, lueurs, particules). En WebGL, une frame se résume à quelques draw calls batchés, quel que soit le nombre de segments. En Canvas 2D, chaque `stroke()` avec `shadowBlur`, indispensable au néon, se paie à chaque frame et s'effondre sur mobile milieu de gamme.
- Le mélange additif (`blendMode: 'add'`) est natif et gratuit côté GPU. Deux faisceaux superposés s'additionnent visuellement comme leurs couleurs.
- Avec `cacheAsTexture`, la couche statique (cases, murs, émetteurs, récepteurs, portes, pièces fixes) est rendue une seule fois par niveau.
- Coût : environ 80 kB gzip de plus (chunk WebGL chargé à part). C'est acceptable pour une app embarquée.

Règles de perf adoptées avec Pixi v8, mesurées et non supposées :
- **Masquer par `alpha = 0`, jamais par `visible`.** Le setter `visible` reconstruit les instructions de rendu, avec des pics de 5 à 20 ms observés.
- **Aucune géométrie `Graphics` construite pendant le jeu :**
  - Les faisceaux sont un pool de sprites, un emplacement par « sortie » (case, direction).
  - Les pièces posées sont des vues pré-construites, réassignées aux cases à chaque frame.
  - Les points et coupelles allumés des récepteurs sont pré-dessinés et affichés en jouant sur leur alpha.
- **GC Pixi désactivé** (`gcActive: false`) : les ressources sont détruites explicitement à chaque changement de niveau.
- **Une seule boucle rAF**, avec un delta-time borné à 0,1 s. Elle est suspendue en arrière-plan, et le DPR est plafonné à 2.
- **Moteur :**
  - `propagate()` fait une BFS par primaire sur des tableaux typés, sans allocation. Le mélange additif est indépendant par primaire, donc chaque primaire peut être propagée seule.
  - La BFS donne aussi l'instant d'arrivée de la lumière dans chaque case. L'animation du tir le rejoue à 7,5 cases/s, indépendamment du taux de rafraîchissement (testé à 30, 60 et 120 Hz).

## Autres règles non spécifiées

- **Tutoriels 1–6 :** un tir raté ne coûte pas de vie.
- **Vies :** 5 au maximum, une de plus toutes les 20 min, calculées à partir d'horodatages, donc elles survivent à la fermeture de l'app. Une horloge qui recule est tolérée.
- **Pubs :** « +1 vie » et « Aperçu » sont des vidéos récompensées. Sur le web, `FakeAdService` affiche un faux écran de 3 s (« Publicité test »).
- **Son :** activé par défaut, synthétisé en WebAudio, sans fichier. Le contexte audio n'est créé qu'au premier toucher, car sa création coûtait environ 300 ms en pleine partie.
- **Langue :** suit `navigator.language` (fr* → FR, sinon EN), puis le réglage sauvegardé.
- **Sauvegarde :** via `@capacitor/preferences`, clé `lumigram.save.v1`. L'écriture est différée, et forcée à la mise en arrière-plan.

## Natif

- **`appId` :** `app.lumigram.game`, provisoire, à remplacer par le domaine réel avant publication.
- **Node :** Capacitor 9 exige Node ≥ 24 (`.nvmrc` = 24, `engines` dans package.json). Le reste de la chaîne (Vite, Vitest, tsx) fonctionne aussi sous Node 22.
- **Publicité : Unity LevelPlay (11/12/2026), à la place d'AdMob,** comme dans pronoVelo, où AdMob ne servait plus aucune pub sur iOS.
  - Plugin `capacitor-levelplay-ads` en version exacte **1.1.1**. Son paquet SPM embarque le SDK, ce qui rend inutile le patch de pronoVelo (0.1.42), et Capacitor 9 réécrit sa dépendance `capacitor-swift-pm` au `sync`.
  - **Vidéo récompensée seulement.** Pas d'interstitiel : pronoVelo l'a abandonné, car ses pubs duraient 1 à 2 min. Pas de bannière : elle prendrait la place du plateau.
  - **Consentement :** fenêtre « custom » du plugin, aux partenaires ironSource et Unity Ads. Elle est réglée en `opt_in`, le régime le plus strict, puisque le jeu sort d'abord en France. Ses textes sont ceux du plugin : ils vouvoient là où le jeu tutoie, mais les remplacer en partie aurait mélangé les deux.
  - **Ordre :** connexion Game Center, puis consentement, puis ATT, puis SDK, après le splash, pour n'avoir jamais deux fenêtres système à la fois.
  - **Sans identifiant** (`TODO`) : aucune pub, et « Aucune publicité disponible » s'affiche. La fausse pub reste réservée au web.
- **Game Center / Play Jeux (11/12/2026) :**
  - Aucun plugin compatible avec Capacitor 9 : le seul maintenu, `@openforge/capacitor-game-connect`, s'arrête à Capacitor 5. Un plugin `GameServices` est donc écrit dans l'app, en Swift/GameKit et en Java/Play Games v2, avec la même API JS.
  - Classement et succès sont **recalculés à partir de la sauvegarde** à chaque victoire et à chaque connexion. La sauvegarde ne contient aucun état en plus, et rien n'est perdu hors ligne.
  - Côté iOS, les succès déjà obtenus sont relus une fois pour éviter de réafficher leur bannière. Côté Android, un succès déjà débloqué ne fait rien.
  - GameKit ne présente sa fenêtre de connexion qu'une fois par lancement. Après un refus, le bouton renvoie donc vers Réglages > Game Center.
  - Android sans ID de projet Play Jeux : service coupé et boutons cachés.
- **iOS, divers :** un manifeste de confidentialité propre à l'app (`PrivacyInfo.xcprivacy`, UserDefaults CA92.1), `ITSAppUsesNonExemptEncryption = false` (ce qui supprime la question d'export à chaque build TestFlight) et `arm64` au lieu d'`armv7` dans `UIRequiredDeviceCapabilities`, l'app visant iOS 16 minimum.
- **Portrait verrouillé :** `screenOrientation="portrait"` sur Android. Sur iOS, portrait seul dans `UISupportedInterfaceOrientations`, plus `UIRequiresFullScreen`.
- **Zones sûres :** `viewport-fit=cover` + `env(safe-area-inset-*)`. Sur Android, Capacitor 9 `SystemBars` (`insetsHandling: 'css'`) fournit `--safe-area-inset-*`.
- **iOS :** `npx cap sync ios` échoue sous Windows (liens symboliques SPM). Il faut le lancer sur un Mac.

## Mesures de performance

**Méthode :**
- `npm run check:browser -- perf`, avec un **ralentissement CPU ×4 via CDP** sur un Intel Iris Xe (ANGLE/D3D11) et un écran à 60 Hz.
- Le script joue la partie dans la page, sans aller-retour CDP à chaque frame :
  1. il glisse chaque pièce depuis l'inventaire, avec le premier miroir à l'envers ;
  2. il lance, ce qui donne un échec, un clignotement, puis le fantôme ;
  3. il tourne le miroir et relance, jusqu'à la victoire.
- Les durées de frame viennent de `src/ui/frame-stats.ts`, aussi visibles avec `?debug=1`.

**Résultats (2026-12-10, CPU ×4) :**

| Niveau | Frames | Travail moyen | p50 | p99 | max | Frames > 16 ms de travail | Intervalle p50 / p99 / max |
|---|---|---|---|---|---|---|---|
| 26 (6×8) | 512 | 3,4 ms | 3,5 ms | 7,7 ms | 10,8 ms | 0 | 16,7 / 17,5 / 66,6 ms |
| 30 (6×8) | 577 | 3,3 ms | 3,5 ms | 7,7 ms | 9,9 ms | 0 | 16,7 / 17,4 / 83,3 ms |

- Aucune frame ne dépasse le budget de 16,7 ms en travail JS + rendu.
- Les quelques intervalles longs (1 ou 2 par partie) tombent sur des événements de la page (clic CDP, affichage d'écran). Ils ne viennent pas du travail de la frame, qui reste ≤ 11 ms.
- À confirmer sur un vrai appareil Android d'entrée de gamme : ces mesures ont été faites sur un ordinateur.

## Direction artistique : « Sobre et net »

Le joueur trouvait le style néon d'origine trop marqué « généré par IA » (dégradé cyan → magenta, halos partout, capitales très espacées, police « tech »). Un essai « carnet d'expériences » (manuscrit, papier quadrillé, boutons en papier) ne lui a pas plu non plus. Il a choisi le style sobre :
- **Fond noir mat** (#0b0b0d), aucune texture. Le canvas Pixi est transparent par-dessus.
- **Plateau :** une case légèrement éclairée par emplacement, pour qu'on voie où poser les pièces (la grille de points du premier essai sobre ne se lisait pas).
- **Une seule police, Manrope** (500 à 800), embarquée via `@fontsource`, sans CDN. Casse normale partout, chiffres tabulaires.
- **Boutons :** pleins (crème sur noir) pour l'action principale, filet fin pour le reste, rayon de 12 px, sans ombre. Lancer est en filet tant qu'il reste des pièces, puis plein quand tout est posé.
- **Une seule couleur d'accent** (#f5c451) : étoiles, indice, pub, pièce fixe.
- **Seule la lumière brille :** faisceaux, ampoules allumées et particules gardent leur halo additif. Aucun halo, dégradé ni ombre lumineuse dans l'interface.
- Couleurs de faisceau inchangées : R #ff3b5c, V #3dff8b, B #4d7bff, J #ffe03d, M #ff4dff, C #2ee6ff, blanc.
- Les animations d'interface ne touchent que `transform` et `opacity`. La main du tutoriel utilise des keyframes paramétrées par variables CSS.
