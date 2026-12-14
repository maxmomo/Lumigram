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
- **Niveaux générés (7–180)** par `scripts/level-gen.ts`, à partir des specs de `scripts/level-specs.ts` (taille, émetteurs, pièces, récepteurs, portes, murs, pièces pré-posées) :
  1. Les sources sont placées au bord, orientées vers l'intérieur, avec quelques murs.
  2. Les pièces de la solution sont posées une à une sur des cases éclairées. Une anticipation d'un coup vérifie que la pièce suivante aura encore une place, et un bonus favorise la création d'un **point de mélange**.
  3. Les récepteurs sont placés là où la lumière arrive : d'abord le point de mélange, puis les fins de faisceaux. Ils ne doivent ni voler la lumière d'un autre récepteur, ni laisser une pièce dans le noir. Avec des prismes, un faisceau peut sortir de la grille sans récepteur. Un faisceau arrêté par le dos d'un miroir simple face sert alors une porte.
  3 bis. Une partie de la solution peut être **pré-posée** (`fixed`), prismes d'abord : elle sort de l'inventaire et devient un indice à lire.
  3 ter. **Mise en page** (`layout()`) : un plateau est refusé s'il a deux lignes, ou deux colonnes, que rien n'occupe et qu'aucune lumière ne traverse. Sinon il est noté : part du plateau éclairée, moins des pénalités pour les récepteurs et portes collés, les pièces collées et un récepteur juste devant un projecteur.
  4. Le **solveur** cherche toutes les solutions. Chaque solution parasite est éliminée par une **porte**, posée sur une case que la vraie solution éclaire autrement, ou par un **mur**, posé sur une case que seule la solution parasite utilise.
  5. Le niveau est retenu seulement si la solution est **unique** et **utilise tout l'inventaire**. Parmi 50 à 150 graines, on garde le meilleur score : taille de l'arbre de recherche (mesure de difficulté) + mise en page − ajouts de raffinage.
- **Contrainte de conception :** le nombre de récepteurs vaut au plus émetteurs + prismes − mélanges, puisqu'un récepteur de mélange absorbe deux faisceaux.

## v4 : 132 niveaux en 22 chapitres (12/12/2026)

- **Chapitres de six niveaux**, comme la carte en guirlandes (`CHAPTERS`, `src/ui/workshop.ts`) : un chapitre = une idée, et son nom dit laquelle. Les niveaux 7–30 ont été régénérés pour que leur contenu suive enfin les noms : le chapitre « Miroirs » n'avait pas que des miroirs (prismes aux niveaux 8, 10 et 12).
- **Grille maximale 7×10** (demande du joueur). 5×6 à 6×8 jusqu'au 30, 6×9 aux chapitres 6–7, 7×9 aux chapitres 8–11, 7×10 à partir du 67.
- **Chapitres :** 1 Les bases (tutoriels), 2 Miroirs (double et simple face, pas de prisme), 3 Prismes, 4 Filtres, 5 Tout ensemble, 6 Plus haut (6×9), 7 Simple face, 8 Trois projecteurs, 9 Lumière blanche, 10 Couleurs composées (projecteurs jaune, magenta, cyan), 11 Anneaux (3 portes et plus), 12 Grand format (7×10), 13 Cascades (4 prismes), 14 Faces cachées (beaucoup de simple face), 15 Quatre projecteurs, 16 Indices (4 pièces pré-posées), 17 Sept pièces, 18 Filtres croisés, 19 Spectre, 20 Labyrinthe (8 murs), 21 Maîtrise, 22 Lumière totale.
- **Progression :** chaque chapitre a 4 à 6 gabarits (specs). Pour chacun, une dizaine de niveaux candidats sont générés ; on en garde six (deux au plus par gabarit, meilleurs en difficulté et mise en page), **classés par taille d'arbre de recherche** à l'intérieur du chapitre. Pièces à poser : 2–4 au chapitre 2, 5 aux chapitres 4–8, 6 ensuite, 7 (parfois 8) à partir du chapitre 17. Pièces pré-posées : jusqu'à 4.
- **Reproductible :** chaque spec porte une clé `key`, qui fixe son flux aléatoire indépendamment de son numéro. On peut donc réordonner les niveaux sans les changer, et `npm run levels` les régénère à l'identique.
- **Solveur canonique** (`src/engine/solver.ts`) :
  - Les pièces d'une solution sont ordonnées par l'instant où la lumière les atteint. Posées dans cet ordre, la lumière arrivée avant la pièce suivante est déjà définitive. La recherche ne pose donc une pièce que sur une case atteinte au plus tôt en même temps que la précédente : chaque ensemble n'est vu qu'une fois, sans mémoire.
  - Elle coupe une branche dès qu'une lumière définitive donne à un récepteur ou une porte une primaire en trop, ou qu'une primaire manquante ne peut plus l'atteindre avec les pièces restantes (borne en nombre de virages, BFS 0-1).
  - Résultat sur les 30 anciens niveaux : 20 à 300 fois moins de nœuds, et 10 à 70 fois plus rapide. Le test `finds the same solutions as a plain search` le compare à une recherche naïve sur 400 petits plateaux aléatoires.
  - `scripts/solver-native.c` en est un portage C, 10 fois plus rapide, compilé à la volée avec gcc. Il sert au générateur et aux tests d'unicité ; s'il n'y a pas de compilateur C, le solveur TypeScript prend le relais. Les tests des niveaux 7–48 font tourner les deux et vérifient qu'ils donnent le même résultat.
- **Tests** (`tests/levels.test.ts`, `tests/unique-*.test.ts`) :
  - Pour chaque niveau, la solution stockée est rejouée via l'API du jeu, glissée pièce à pièce, puis lancée.
  - Pour les niveaux 7–180, le solveur vérifie l'**unicité** et que **toutes les pièces sont nécessaires**.
  - Chaque chapitre est vérifié contre son nom (pas de prisme dans « Miroirs », quatre projecteurs dans « Quatre projecteurs »…), ainsi que la taille des grilles et le nombre d'objets.

## Le prisme devient un séparateur (13/12/2026)

Un vrai prisme étale la lumière blanche en arc-en-ciel ; il ne coupe pas une couleur pure en deux. La pièce du jeu fait ce que fait un **séparateur de faisceau** à arête (deux miroirs en pointe) : le faisceau qui arrive sur l'arête part moitié à gauche, moitié à droite.
- La pièce s'appelle donc **Séparateur** (*Splitter*), et elle est dessinée comme un losange de miroirs, avec la flèche « un faisceau entre, deux sortent sur les côtés ».
- Le chapitre 3 devient « Séparateurs ». Les textes des stores et le succès `level_20` (« Maître des faisceaux ») suivent.
- Le comportement ne change pas. Le type reste `prism` dans les fichiers de niveaux et le code : pas de migration.

## Projecteurs primaires ou blancs, filtres réalistes (13/12/2026)

Demande du joueur : tout doit respecter la physique, et rester clair sans connaître la synthèse additive.

- **Projecteurs : rouge, vert, bleu ou blanc**, comme de vraies sources. Une couleur mélangée (jaune, magenta, cyan) se fabrique sur le plateau : en croisant des faisceaux dans une ampoule ou un anneau, ou en filtrant du blanc.
  - Les 35 niveaux qui avaient des projecteurs jaunes, magenta ou cyan ont été régénérés. Le projecteur mélangé est devenu un projecteur blanc (avec les filtres de la spec), ou trois primaires (cyan + magenta + jaune → rouge + vert + bleu).
  - Chaque chapitre touché a été retrié par difficulté. Le niveau 179 a été remplacé par un autre candidat de son chapitre.
  - Le chapitre 10 « Couleurs composées » devient **« Mélanges »**.
  - Le générateur refuse désormais tout autre projecteur, et un test le vérifie.
- **Filtres** : un filtre ne laisse passer que les primaires de sa couleur, il ne crée jamais de couleur. Du bleu à travers un filtre rouge ne donne rien ; du blanc à travers un filtre jaune donne du jaune. C'était déjà le cas dans le moteur.
- **Clarté :** une ampoule ou un anneau qui a besoin d'une composition affiche les faisceaux qui la composent (voir plus bas). Le joueur voit « bleu + jaune » sans avoir besoin de savoir que ça fait du blanc.

## Composition des couleurs dans les ampoules et les anneaux (13/12/2026)

Retour joueur : au niveau 21, on ne comprenait pas ce qui devait passer dans l'anneau blanc (bleu + jaune qui s'y croisent).

- **Un seul point** quand un faisceau de la couleur suffit. Quand la couleur doit être **composée** (aucun faisceau ne l'apporte entière : plusieurs faisceaux de couleurs différentes s'y additionnent dans la solution), on affiche **un petit point par faisceau composant** : bleu + jaune pour un anneau blanc, rouge + bleu pour une ampoule magenta.
- La composition est calculée depuis la solution stockée (`compositions()` dans `src/engine/beams.ts`) : ce sont les couleurs qui entrent par chaque côté.
- Au tir, chaque point s'allume quand son faisceau arrive. La bulle d'info nomme la composition (« blanc (bleu + jaune) »).

## v6 : cinq nouveaux objets, 180 niveaux en 30 chapitres (12/12/2026)

Validés par le joueur après le rapport de la v4 (« ajoute tout »).

- **Miroir dichroïque** (`dichroic`, pièce d'inventaire, avec une couleur et deux orientations) : il renvoie les primaires de sa couleur comme un miroir et laisse passer les autres tout droit. Dans `param`, l'orientation occupe le bit 0 et la couleur les bits 1 à 3 (`makeParam` / `orientOf` / `colorOf`).
- **Ampoule de nuit** (`darks`) : elle absorbe la lumière et doit rester éteinte. Elle est posée là où la lumière passait pendant la construction de la solution, ou là où elle déborderait si une pièce manquait. Le raffinage s'en sert aussi, à la place d'un mur, pour éliminer une solution parasite (`refineDarks`).
- **Pièce à tourner** (`fixed` avec `turn: true`) : elle est pré-posée dans la mauvaise orientation et le joueur peut la tourner, pas la déplacer. Son orientation finale est dans `turned`. L'indice la remet dans le bon sens en premier. Le solveur essaie toutes les combinaisons d'orientations de ces pièces.
- **Fibre optique** (`portals`, paires de cases) : la lumière qui entre par un bout ressort par l'autre, dans la même direction, au même instant.
- **Relais** (`relays` : un capteur et un projecteur) : le capteur absorbe la lumière, et le projecteur renvoie exactement les primaires reçues, au même instant. C'est la réaction en chaîne.
- **Pas de délai** pour les fibres et les relais : le BFS reste un parcours en largeur exact, donc les temps d'arrivée restent les plus courts, et l'ordre canonique du solveur reste valide.
  - Le solveur TypeScript est comparé à une recherche naïve (test, 500 plateaux aléatoires avec tous les objets), puis au solveur C (le même code porté).
  - Des fuzz ponctuels ont aussi tourné sur plus de 1 000 plateaux solubles.
- **Générateur :**
  - Fibres et relais sont posés pendant la construction : l'entrée (ou le capteur) sur une case éclairée, la sortie (ou le projecteur) sur une case sombre avec de la place devant.
  - Chacun doit porter de la lumière dans la solution.
  - Les pièces à tourner sont prises parmi les pièces pré-posées (miroirs, miroirs simple face, dichroïques).
- **Rendu :**
  - Dichroïque : une lame de verre coloré striée.
  - Ampoule de nuit : du verre noir et un croissant de lune.
  - Fibre : une douille cuivre.
  - Relais : une cellule photo et un projecteur acier.
  - Pièce à tourner : une plaque avec une flèche courbe dorée.
  - Les paires (bouts de fibre, capteur et projecteur) sont marquées de 1 à 4 points. Chaque objet a sa fiche « Nouveau » et sa bulle d'info.
- **Chapitres** (30 × 6 = 180 niveaux) : chaque objet a son chapitre d'introduction, puis il se mélange au reste.
  - Chapitres introduits : 12 Ampoules de nuit, 14 Dichroïques, 17 À tourner, 19 Fibres optiques, 22 Relais.
  - Chapitres adaptés aux nouveaux objets : 20 Indices (pièces à tourner), 23 Filtres croisés (dichroïques), 24 Spectre (ampoules de nuit), 26 Labyrinthe (fibres), 28 Maîtrise, 30 Lumière totale.
  - Nouveaux chapitres de mélange : 25 Nuit et couleurs, 27 Réseau, 29 Réaction en chaîne.
  - Les autres chapitres sont gardés tels quels (renumérotés grâce aux clés `key`).

## v5 : thème clair, effets, série, secrets (12/12/2026)

Demande du joueur : un jeu plus satisfaisant et plus marquant visuellement, sans changer l'univers, un thème clair, des easter eggs, et plus d'envie d'y revenir.

- **Thème Jour** (`DAY` dans `src/theme.ts`), à côté de **Nuit** (l'original). Réglages > Thème : Nuit → Jour → Auto (suit le système, en direct).
  - Mêmes formes. Seules changent les couleurs : papier chaud #f3efe6, corps clairs, faisceaux plus profonds pour rester lisibles sur fond clair. La lumière blanche devient un lavande clair.
  - Sur fond clair, les halos ne s'additionnent plus (mélange normal, opacité réduite) : l'additif n'éclaire rien sur du blanc.
  - Le plateau lit toutes ses couleurs dans le thème (`refreshTheme()` redessine tout, sans recharger). L'interface HTML passe par des variables CSS (`:root.day`), la barre d'état native suit.
- **Effets** (plateau) :
  - Une pièce posée tombe et rebondit, avec un anneau sous elle et un « toc » au son légèrement varié.
  - Au tir, chaque projecteur envoie un anneau de sa couleur.
  - Chaque ampoule allumée avec sa couleur exacte sonne une note plus haute que la précédente (gamme pentatonique) : chaque niveau joue sa petite mélodie.
  - À la victoire, les ampoules répondent en vague d'anneaux, puis les projecteurs.
  - En planification, de rares poussières flottent dans la lumière, dans la couleur des projecteurs (Nuit) ou en gris (Jour).
  - Tout est en pools pré-alloués (anneaux, particules) : aucune allocation par frame.
- **Interface :** le bouton Lancer respire quand tout est posé, et un reflet le traverse. Les étoiles « atterrissent », les ampoules du résultat se balancent en s'allumant.
- **Envie de revenir :**
  - *Série parfaite :* niveaux gagnés au premier essai sans aide d'affilée. Un tir raté la casse. Elle est affichée sur l'écran de victoire, avec son record.
  - *Chapitre :* sur l'accueil et à la victoire, la guirlande des six ampoules du chapitre en cours (« plus qu'une »). Finir un chapitre pour la première fois **recharge les vies**. Sur la carte, un chapitre fini a ses étoiles en or, et les ampoules d'un chapitre à 18/18 respirent.
- **Secrets** (compteur dans les réglages dès le premier trouvé, 4 au total). Les révéler ici gâcherait un peu la surprise :
  - accueil : toucher 5 fois l'ampoule → mode disco (les faisceaux changent de teinte) ;
  - accueil : toucher 7 fois le titre → « Fiat lux » ;
  - ouvrir le jeu entre minuit et 5 h ;
  - carte : toucher 3 fois le total d'étoiles → fête des lumières.
  - (Le clin d'œil du niveau 42, « la réponse était la lumière », a été retiré : il cassait l'ambiance du carnet.)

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

## Le fil rouge : la lumière de l'inventeur

**L'histoire.** Un inventeur, qui signe « A. », a quitté son atelier avant d'avoir fini. Le jour d'une éclipse, il a vu des couleurs autour du soleil caché et a passé des années à les chercher dans ses lampes. Il a fermé la dernière pièce (l'atelier secret) avec un mot et a caché ce mot dans sa lumière. Le joueur rallume ses expériences, déchiffre son carnet, ouvre la serrure et découvre le vrai prisme : le blanc contenait les couleurs depuis le début. Les textes restent simples, à la première personne, sans tirets longs ni effets de style.

- **L'énigme : ECLIPSE.** Sept niveaux dessinés à la main (`scripts/letter-levels.ts`) : leurs faisceaux, une fois résolus, tracent une lettre. Les lettres ne sont pas dans l'ordre du jeu : en jouant on voit S (28), I (57), E (76), L (87), C (135), E (141), P (166). C'est le carnet qui donne l'ordre (`LETTER_LEVELS` dans `src/ui/story.ts`). À la victoire, la lumière reste 2,4 s, le reste du plateau s'assombrit et les faisceaux respirent. Aucun texte, rien d'enregistré : rejouer un niveau redessine sa lettre.
  - `buildLetter` vérifie que les cases éclairées par la solution sont exactement la lettre, puis bloque les autres solutions avec des murs (ou des ampoules de nuit à partir du chapitre 12) hors de la lettre. `tests/story.test.ts` le vérifie, et vérifie aussi qu'aucun autre niveau ne dessine une de ces formes.
  - Le niveau 57 (I) a moins d'objets que ses voisins (pas encore d'ampoules de nuit à ce stade) : il est exempté de la règle « de plus en plus d'objets ».
- **Le carnet de laboratoire.** Une page par expérience, qu'on tourne d'un glissement du doigt ou avec les flèches : la page se soulève depuis la marge et laisse voir la suivante, les pages du dessous dépassent sur le bord. Un cahier qui a servi : papier quadrillé, taches de café, marge rouge, croquis au crayon scotchés, mots barrés, notes en rouge dans la marge, soulignés ondulés. L'écriture est Caveat (Google Fonts, licence OFL), une vraie écriture à la main. Le fichier est dans le projet (`src/assets/fonts/caveat.woff`, sous-ensemble latin, avec sa licence) : pas de dépendance npm à installer. L'avant-propos (fin du chapitre 1) ne dit pas quoi faire : seulement que la lumière a écrit à la place de l'inventeur. Puis une page par lettre, dans l'ordre du mot (Exp. n° 01 à 07), avec un titre d'observation (« Rouge et vert », « Insomnie »…). Tout le carnet est lisible dès le début : au joueur de faire le lien. Chaque page cite le chapitre en gras et glisse un seul chiffre, la place du niveau dans le chapitre. Un test le vérifie. La note finale, « Midi noir », définit le mot sans le dire.
- **La carte : un fil de lumière.** Un seul trait lumineux fin, couleur chaude, qui traverse chaque chapitre de gauche à droite puis de droite à gauche et descend de l'un à l'autre par le côté. Chaque niveau est un point : sombre tant qu'il n'est pas réussi, petite lumière avec son halo une fois réussi. Le fil s'arrête au premier point sombre, un anneau qui respire : le niveau à jouer. La liste des niveaux est la page de référence : après une victoire, « Continuer » y ramène (le point du niveau s'allume et le fil file jusqu'au suivant), le bouton du jeu et l'écran des vies y mènent aussi, et un bouton « Continuer » en bas lance le prochain niveau. (Essayés et abandonnés : des instruments d'optique colorés, puis des stations en dessin technique ; trop chargés.) Les niveaux à lettre gardent un minuscule reflet doré une fois joués.
- **Le ciel, en fond de l'accueil.** Pas d'écran à part : derrière l'accueil, une fenêtre sur les constellations autour du chapitre en cours, discrète, qui dérive lentement et s'efface derrière le titre. Une étoile par niveau réussi, une constellation nommée par chapitre fini, étoiles dorées pour les niveaux à lettre, et le Prisme en bas quand tout est rallumé.
- **Le menu.** Sous « Continuer », un sommaire en texte, comme une table des matières : Carte, Carnet, Succès, chacun avec son état à droite (chapitre en cours, « Nouveau », 5 / 12). Ni icône ni dessin. Les succès sont dans l'app, avec leur progression ; deux sont cachés jusqu'à ce qu'on les obtienne. Game Center / Play Games ne sont plus que deux liens en bas de cet écran, quand le joueur y est connecté.
- **La serrure.** Elle n'apparaît qu'une fois les 180 niveaux réussis : sinon, avec « ECLI », on devinerait la fin. Sept molettes ; le bon mot ouvre le Prisme (`prismOpen`).
- **Le Prisme**, chapitre secret (181 à 186, `src/levels/bonus/`), avec le **vrai prisme** (rouge à gauche, vert tout droit, bleu à droite). Le dernier niveau écrit une ultime page.
- **100 %.** Le carnet affiche un tampon : 180 niveaux sur 186 font 97 %.
- **Succès** (`src/services/achievements.ts`, `store/game-services.md`). Le classement ne compte que les 180 niveaux (540 étoiles au plus) ; il était documenté à 90, une limite qui aurait fait refuser les scores. Ajouts : 60 et 120 niveaux, 3 étoiles sur 50 niveaux, et deux succès cachés, `eclipse` (la serrure) et `prism` (le chapitre secret). Ils sont à créer dans App Store Connect et la Play Console.

## Vies et chapitres

Chaque nouveau chapitre commence avec toutes ses vies : la première fois qu'on ouvre son premier niveau, les vies reviennent au maximum et un message le dit (« Nouveau chapitre : vies rechargées »). La sauvegarde retient le dernier chapitre rechargé (`chapterRefill`) pour que rejouer un ancien chapitre ne recharge rien. La recharge à la fin d'un chapitre reste aussi.

## Lumière propre

Dans la solution de chaque niveau, toute lumière finit dans une ampoule (ou un capteur de relais, ou absorbée par une pièce). Aucun faisceau ne sort du plateau, ne s'arrête contre un mur ou contre un projecteur : ça faisait brouillon (signalé sur le niveau 36).

- Le générateur pose une ampoule au bout d'un faisceau qui se perdrait (jusqu'à deux de plus que demandé, `extraTargets` pour aller au-delà) et rejette le niveau s'il en reste un (`looseEnd` dans `scripts/level-gen.ts`).
- 105 niveaux ne respectaient pas la règle : 100 ont été régénérés avec la même spec (clé inchangée, `seeds` noté dans la spec pour rester reproductible ; le 178 a une nouvelle clé), les 5 niveaux-lettres concernés (I, E, L, C, P) ont été redessinés sans mur d'arrêt.
- Couleurs claires : chaque faisceau qui entre dans une ampoule est nécessaire à sa couleur. Pas de vert envoyé dans une ampoule déjà blanche (signalé sur le niveau 22), pas de rouge dans une ampoule déjà jaune (`extraBeam`). 14 niveaux régénérés pour ça (le 178 a encore changé de clé).
- `tests/levels.test.ts` vérifie les deux règles sur les 186 niveaux.
