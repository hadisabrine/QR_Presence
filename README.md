# PrésenceQR

Application de gestion des présences par QR code, destinée au réseau local de l’école. Interface en français et adaptée aux téléphones.

## État

Étape 1 : socle Vue 3/Vite, écran d’accueil et structure de dépôt. Les données affichées sont des espaces réservés, sans connexion ni stockage réel.

Le cahier des charges fourni vise une équipe de cinq sur quatre semaines. Pour une réalisation individuelle en une journée, le plan ci-dessous priorise une démonstration MVP; les exigences de déploiement sur le réseau de l’école, d’exploitation éprouvée et de dossier complet demandent des validations qui ne peuvent pas être simulées par le code seul.

## Démarrer

Prérequis : Node.js et npm.

```bash
npm install
npm run dev
```

Pour construire les fichiers statiques : `npm run build`.

## Incréments Git prévus

1. `chore: initialize Vue app and project guide` — base Vue et interface de départ (en cours).
2. `feat: add local authentication and role guards` — comptes locaux, rôles, navigation protégée.
3. `feat: add class sessions and QR check-in` — création/ouverture/clôture de séance, QR et code court, pointage côté serveur.
4. `feat: add attendance roster and PDF export` — suivi de séance et feuille de présence.
5. `docs: add local deployment and security evidence` — couverture des accès, procédure d’installation et limites démontrées.

Chaque incrément doit être vérifié, commité, puis poussé avant de commencer le suivant. Aucun remote Git n’est configuré pour ce dépôt pour le moment.

## Contraintes reprises du cahier des charges

- Service local, sans dépendance à un service cloud ni ressource chargée depuis Internet en production.
- Pas d’inscription libre; comptes et rôles gérés par l’administration.
- Les autorisations sont appliquées côté serveur, y compris pour lecture, écriture et événements temps réel.
- L’heure du pointage est définie côté serveur; l’étudiant ne peut pointer que pour lui-même, une fois, sur une séance ouverte de son groupe.
- Les secrets d’exploitation ne sont jamais livrés au navigateur.

Le document demande aussi un modèle d’assiduité entraîné et évalué, sauvegarde/restauration éprouvée, tests d’accès automatisés, et dossier de justification. Ils restent à construire après le flux MVP.

## Étape 2 : connexion locale

L’interface utilise l’API d’authentification PocketBase à `http://127.0.0.1:8090` par défaut. L’adresse peut être changée avec `VITE_API_URL`. Les comptes ne sont pas créés dans l’écran de connexion. Le champ `role` attendu sur le compte vaut `student`, `teacher` ou `admin`.

Cette étape protège la navigation dans le navigateur et conserve la session PocketBase. Elle ne remplace pas les règles d’accès PocketBase : ne mets pas de données réelles dans l’application avant que les collections et leurs règles serveur soient versionnées et configurées.

### Démarrage du backend

1. Télécharge l’exécutable PocketBase pour ton système depuis le site officiel et place-le dans un dossier local `pocketbase/` (l’exécutable n’est pas versionné dans Git).
2. Depuis le dossier du projet, démarre-le avec `pocketbase/pocketbase serve --http=127.0.0.1:8090` (sur Windows, utilise `pocketbase\pocketbase.exe serve --http=127.0.0.1:8090`). Les migrations `pb_migrations/` s’appliquent au démarrage.
3. Crée le compte superutilisateur PocketBase pour l’exploitation, puis dans son tableau de bord crée un premier compte dans `users` avec `role=admin` et `active=true`. Le compte superutilisateur ne sert jamais à se connecter à PrésenceQR.
4. Lance le client avec `npm run dev` dans un second terminal.

La collection `users` n’autorise pas l’inscription libre. Seul l’administrateur de l’application peut créer, modifier ou désactiver les comptes. Chaque utilisateur peut lire son propre profil; l’administrateur peut lire les profils pour l’administration. Les accès au serveur n’ont pas encore été prouvés par une suite automatisée.

## Étape 4 : séance et pointage

La migration suivante crée `sessions` et `attendance`. Un enseignant peut créer une séance et modifier ses séances; un étudiant ne peut lire qu’une séance ouverte de son groupe. Les écritures de présence directes sont fermées. Le pointage passe par `POST /api/presenceqr/check-in` dans `pb_hooks/`: PocketBase vérifie le rôle, le groupe, l’état de la séance, le code et la plage horaire, puis écrit l’heure serveur. Un index unique bloque une seconde présence du même étudiant à la même séance.

L’adresse du QR doit être joignable depuis le téléphone. Dans `.env`, règle `VITE_PUBLIC_URL` sur l’adresse du poste qui sert Vue sur le réseau local, par exemple `http://192.168.1.20:5173`; règle `VITE_API_URL` sur l’adresse du serveur PocketBase. Redémarre Vite après ces changements. Le code court n’est pas renouvelé automatiquement dans ce MVP.

## Étape 5 : suivi et export

Depuis une séance ouverte, l’enseignant voit présents/absents, clôture la séance et télécharge une feuille PDF. Le serveur renvoie seulement les étudiants actifs du groupe de la séance. La liste s’actualise via la souscription PocketBase; le bouton `Actualiser` reste disponible en secours.

## Étape 6 : import des comptes

L’administrateur peut importer un CSV depuis `/administration`. En-têtes acceptés : `name,email,group,role` ou `nom,adresse e-mail,groupe,rôle`. Le rôle est facultatif et vaut `student` par défaut. Un groupe est exigé pour chaque étudiant. Le rapport donne un motif par ligne refusée et un mot de passe initial uniquement pour les comptes nouvellement créés; remets-le à la personne puis protège/supprime le rapport.

## Étape 7 : référentiel de modules et groupes

Dans `/administration`, l’administrateur ajoute des groupes et des modules, puis rattache un ou plusieurs comptes teacher à chaque module. La création d’une séance demande un module et un groupe existants. La règle serveur vérifie que l’enseignant est rattaché au module avant d’autoriser la séance. Les étudiants importés dans le CSV doivent garder un `group` qui correspond exactement au nom d’un groupe créé ici.

## Étape 8 : espace étudiant

L’étudiant peut pointer avec le code court depuis son accueil, consulter son historique personnel et changer son mot de passe en fournissant l’ancien. La règle d’accès au profil autorise les requêtes de l’étudiant qui ne modifient ni son nom, ni son e-mail, ni son rôle, ni son groupe, ni son état actif. L’historique ne renvoie que ses propres présences.

## Étape 9 : modèle local d’alerte

`npm run ai:generate` écrit deux jeux de 1 200 lignes synthétiques avec deux règles de génération et graines fixes. `npm run ai:train` entraîne une régression logistique locale, compare deux régularisations sur validation, choisit le seuil sur validation et produit `public/risk-model.json` ainsi que la fiche `ai/reports/model-card.md`. Les métriques comprennent précision, rappel, F1 et matrices de confusion. Le test A est séparé avant le calcul final; B mesure un changement de générateur; cinq découpages donnent une première mesure de variabilité.

Avant une séance planifiée, l’enseignant peut demander une liste à surveiller. Le serveur vérifie qu’il est propriétaire de la séance et calcule des descripteurs à partir des huit dernières séances closes du même module et groupe. Le navigateur applique le petit modèle local; aucun score n’est conservé. Le seuil modifie le nombre de suggestions, mais le nombre de fausses alertes ne peut être connu qu’après la séance. Les résultats synthétiques sont faibles et ne permettent pas d’affirmer une performance sur de vrais étudiants.

## Tests des contrôles d’accès

Télécharge PocketBase v0.44.0 pour ton système et place l’exécutable dans `pocketbase/` (ce dossier n’est pas versionné). Lance ensuite `npm run test:access`. Le script crée une base temporaire, applique les migrations, démarre PocketBase sur un port libre et supprime cette base à la fin. Sur Windows, le nom attendu est `pocketbase/pocketbase.exe`; tu peux aussi définir `POCKETBASE_BIN` pour pointer vers un autre emplacement. La suite couvre la création de comptes, l’élévation de rôle, l’affectation enseignant/module, le pointage unique, la visibilité des présences et le changement de mot de passe.

## Limites de la version MVP

Les sessions acceptent un délai de grâce et un seuil de retard configurables. Le serveur marque les présences tardives, refuse les pointages après la grâce et ferme les sessions expirées chaque minute. La remise complète du cahier des charges nécessite encore les justifications d’absence, les bilans avancés, le calcul des fausses alertes après résultats réels, un test automatisé du canal temps réel, la sauvegarde/restauration, le dossier de justification et l’essai d’installation sur une machine neuve. Le flux ci-dessus doit être essayé sur le réseau de l’école avant toute donnée réelle.
