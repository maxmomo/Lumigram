# Game Center et Google Play Jeux

Contenu à créer à l'identique dans **App Store Connect** (Game Center) et dans la **Play Console** (services de jeux Play). Le code se trouve dans `src/services/achievements.ts`, qui fixe les règles, et dans `src/services/game-services.ts`.

- **iOS :** l'identifiant ci-dessous doit être saisi **exactement** dans App Store Connect, car l'app le construit à partir de la clé.
- **Android :** la Play Console génère ses propres identifiants (`CgkI…`). Il faut les recopier dans `android/app/src/main/res/values/game_services.xml`, sur la ligne `gs_…` de la clé correspondante, ainsi que l'ID du projet dans `game_services_project_id`.

## Classement

| Clé | ID Game Center | Nom FR | Nom EN | Score |
|---|---|---|---|---|
| `stars` | `lumigram.leaderboard.stars` | Étoiles | Stars | Entier, du plus grand au plus petit, meilleur score conservé. Maximum 90 (3 par niveau). |

## Succès

Total : 450 points. Plafonds : 1000 points par jeu sur Game Center (100 maximum par succès) ; sur Play, des multiples de 5 avec 1000 XP au total.

| Clé | ID Game Center | Points | Nom FR | Description FR | Nom EN | Description EN |
|---|---|---|---|---|---|---|
| `first_light` | `lumigram.achievement.first_light` | 10 | Première lumière | Termine le niveau 1. | First Light | Complete level 1. |
| `tutorial` | `lumigram.achievement.tutorial` | 20 | Apprenti opticien | Termine les 6 niveaux d'apprentissage. | Apprentice Optician | Complete the 6 tutorial levels. |
| `level_10` | `lumigram.achievement.level_10` | 50 | Faisceau dompté | Termine les niveaux 1 à 10. | Beam Tamer | Complete levels 1 to 10. |
| `level_20` | `lumigram.achievement.level_20` | 80 | Maître des faisceaux | Termine les niveaux 1 à 20. | Beam Master | Complete levels 1 to 20. |
| `level_30` | `lumigram.achievement.level_30` | 100 | Spectre complet | Termine tous les niveaux. | Full Spectrum | Complete every level. |
| `perfect_10` | `lumigram.achievement.perfect_10` | 90 | Du premier coup | Obtiens 3 étoiles sur 10 niveaux. | First Try | Earn 3 stars on 10 levels. |
| `all_stars` | `lumigram.achievement.all_stars` | 100 | Ciel étoilé | Obtiens 3 étoiles sur tous les niveaux. | Starry Sky | Earn 3 stars on every level. |

Aucun succès ne dépasse le plafond Game Center de 100 points, et il reste de la marge pour en ajouter.

- **Images :** chaque succès demande une image, en 512×512 ou 1024×1024 sur Game Center, et une icône de 512×512 sur Play.
- **Succès cachés :** aucun.
- **Après une mise à jour :** les succès sont recalculés à partir de la sauvegarde à chaque connexion. Un joueur qui a déjà progressé reçoit donc d'un coup tous ceux qu'il mérite.
