# Fiche du modèle d’alerte d’assiduité

## Objectif et précautions

Le modèle estime la probabilité d’absence à la séance suivante à partir de données d’historique. Il ne prend aucune décision et ne déclenche aucune sanction. Une alerte ne signifie pas qu’un étudiant sera absent; l’enseignant décide seul s’il souhaite proposer un échange. L’entraînement et l’inférence s’exécutent localement, sans API externe.

## Données

Deux générateurs déterministes produisent chacun 1200 observations synthétiques. A utilise un effet marqué du taux de présence récent et un effet secondaire du créneau tardif. B utilise d’autres coefficients, un effet fort des absences consécutives et du créneau matinal, ainsi que davantage de bruit. Ce sont des hypothèses inventées, pas des observations de promotions réelles. Les descripteurs sont : taux de présence sur les huit dernières séances, nombre d’absences consécutives (0–8), et deux indicateurs de créneau (matin/soir; midi/après-midi servent de référence).

Les deux CSV sont generes avec les graines 20261230 et 20261231. Le jeu A est melange avec la graine de separation 20261231, puis separe en 840/180/180 observations (apprentissage/validation/test, 70/15/15). Le test A est evalue uniquement apres le choix du modele et du seuil sur validation. Le jeu B mesure le changement d hypotheses.

Taux d absence genere : A 37.2 %, B 34.1 %.

## Comparaison des reglages sur validation

| Reglage | Exactitude | Precision | Rappel | F1 | TP/FP/TN/FN |
|---|---:|---:|---:|---:|---:|
| L2 0.1 | 70.6 % | 60.3 % | 61.2 % | 60.7 % | 41/27/86/26 |
| L2 0 | 63.9 % | 51.1 % | 71.6 % | 59.6 % | 48/46/67/19 |

## Resultats sur les tests

| Modèle | Exactitude | Précision | Rappel | F1 | TP/FP/TN/FN |
|---|---:|---:|---:|---:|---:|
| Régression logistique, L2 0.1 | 66.1 % | 50.9 % | 46.8 % | 48.7 % | 29/28/90/33 |
| Référence majoritaire | 65.6 % | 0.0 % | 0.0 % | 0.0 % | 0/0/118/62 |
| Logistique sur générateur B | 60.7 % | 43.3 % | 49.9 % | 46.4 % | 204/267/524/205 |

Seuil choisi : 0.40. La matrice de confusion est écrite dans ai/reports/evaluation.json. Sur cinq découpages, F1 moyen = 0.548; écart-type = 0.035. Deux réglages de régularisation ont été comparés sur le même jeu de validation; leurs metriques de validation sont dans le rapport JSON.

## Cinq erreurs du modèle sur A

- synthetic-A-0407: score 40.2 %, résultat réel présence, présence récente 0.50, absences consécutives 0, créneau intermédiaire.
- synthetic-A-0037: score 37.7 %, résultat réel absence, présence récente 0.88, absences consécutives 0, créneau soir.
- synthetic-A-0459: score 45.4 %, résultat réel présence, présence récente 0.63, absences consécutives 0, créneau soir.
- synthetic-A-0386: score 26.2 %, résultat réel absence, présence récente 1.00, absences consécutives 0, créneau intermédiaire.
- synthetic-A-1189: score 37.7 %, résultat réel absence, présence récente 0.88, absences consécutives 0, créneau soir.

## Limites et usage déconseillé

Les données sont synthétiques et la cible suit précisément des règles que le générateur a fabriquées. Une bonne mesure sur A indique surtout que le modèle retrouve ces règles; la baisse ou le déplacement des scores sur B montre la sensibilité aux hypothèses. Cela ne permet pas d’affirmer que le modèle prédit l’assiduité de vrais étudiants. Les facteurs sociaux, transport, santé, emploi et changements de groupe ne sont pas représentés. N’utilise pas ce score pour noter, punir, refuser une inscription ou cibler automatiquement un étudiant. Le score doit rester une suggestion confidentielle visible aux enseignants autorisés, recalculée à la demande et jamais stockée avec les données réelles.

## Reproductibilité

Les commandes npm ai:generate et ai:train produisent les deux CSV avec les graines 20261230 et 20261231, entraînent la régression logistique pleine-batch (700 époques, taux 0,08), comparent L2 0 et 0,1, choisissent au F1 de validation, mesurent cinq découpages et écrivent le modèle local public/risk-model.json. Le modèle est inférieur à 1 Mio.
