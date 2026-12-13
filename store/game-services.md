# Game Center et Google Play Jeux

Contenu à créer à l'identique dans **App Store Connect** (Game Center) et dans la **Play Console** (services de jeux Play). Le code se trouve dans `src/services/achievements.ts`, qui fixe les règles, et dans `src/services/game-services.ts`.

- **iOS :** l'identifiant ci-dessous doit être saisi **exactement** dans App Store Connect, car l'app le construit à partir de la clé.
- **Android :** la Play Console génère ses propres identifiants (`CgkI…`). Il faut les recopier dans `android/app/src/main/res/values/game_services.xml`, sur la ligne `gs_…` de la clé correspondante, ainsi que l'ID du projet dans `game_services_project_id`.

## Classement

| Clé | ID Game Center | Nom FR | Nom EN | Score |
|---|---|---|---|---|
| `stars` | `lumigram.leaderboard.stars` | Étoiles | Stars | Entier, du plus grand au plus petit, meilleur score conservé. Maximum 540 (3 par niveau, 180 niveaux ; le chapitre secret ne compte pas). Ne pas fixer de plafond plus bas dans la console : un score au-dessus serait refusé. |

## Succès

Total : 870 points. Plafonds : 1000 points par jeu sur Game Center (100 maximum par succès) ; sur Play, des multiples de 5 avec 1000 XP au total.

| Clé | ID Game Center | Points | Nom FR | Description FR | Nom EN | Description EN |
|---|---|---|---|---|---|---|
| `first_light` | `lumigram.achievement.first_light` | 10 | Première lumière | Termine le niveau 1. | First Light | Complete level 1. |
| `tutorial` | `lumigram.achievement.tutorial` | 20 | Apprenti opticien | Termine les 6 niveaux d'apprentissage. | Apprentice Optician | Complete the 6 tutorial levels. |
| `level_10` | `lumigram.achievement.level_10` | 50 | Faisceau dompté | Termine les niveaux 1 à 10. | Beam Tamer | Complete levels 1 to 10. |
| `level_20` | `lumigram.achievement.level_20` | 80 | Maître des faisceaux | Termine les niveaux 1 à 20. | Beam Master | Complete levels 1 to 20. |
| `level_60` | `lumigram.achievement.level_60` | 60 | Assistant de laboratoire | Termine les niveaux 1 à 60. | Lab Assistant | Complete levels 1 to 60. |
| `level_120` | `lumigram.achievement.level_120` | 80 | Opticien confirmé | Termine les niveaux 1 à 120. | Seasoned Optician | Complete levels 1 to 120. |
| `level_30` | `lumigram.achievement.level_30` | 100 | Spectre complet | Termine tous les niveaux. | Full Spectrum | Complete every level. |
| `perfect_10` | `lumigram.achievement.perfect_10` | 90 | Du premier coup | Obtiens 3 étoiles sur 10 niveaux. | First Try | Earn 3 stars on 10 levels. |
| `perfect_50` | `lumigram.achievement.perfect_50` | 80 | Main sûre | Obtiens 3 étoiles sur 50 niveaux. | Steady Hand | Earn 3 stars on 50 levels. |
| `all_stars` | `lumigram.achievement.all_stars` | 100 | Ciel étoilé | Obtiens 3 étoiles sur tous les niveaux. | Starry Sky | Earn 3 stars on every level. |
| `eclipse` | `lumigram.achievement.eclipse` | 100 | Éclipse | Ouvre la serrure du carnet. | Eclipse | Open the lock of the notebook. |
| `prism` | `lumigram.achievement.prism` | 100 | L'atelier secret | Termine le chapitre secret. | The Secret Workshop | Complete the secret chapter. |

Aucun succès ne dépasse le plafond Game Center de 100 points. Le total (870) reste sous les 1000.

- **Images :** chaque succès demande une image, en 512×512 ou 1024×1024 sur Game Center, et une icône de 512×512 sur Play.
- **Succès cachés :** `eclipse` et `prism`. Les cocher comme « cachés » dans les deux consoles, sinon leur description dévoile l'énigme.
- **Après une mise à jour :** les succès sont recalculés à partir de la sauvegarde à chaque connexion. Un joueur qui a déjà progressé reçoit donc d'un coup tous ceux qu'il mérite.
