# Le Margouillat a parlé

Escape game de **première NSI**, thème « Représentation des données : types et valeurs de base ». Une séance de 55 minutes, sans bilan : 5 minutes de mise en route, 40 minutes de jeu (réglable), de la marge. Classe entière, un poste par groupe (2 à 4 élèves), inspecteur du navigateur disponible. Auteur : Babash - NSI Tani Malandi ; contenus CC BY-SA 4.0, code MIT ; conçu avec l'aide de l'IA. **Une fiction** : ni bombe, ni saboteurs, ni informateur réels.

## Le scénario

La page s'ouvre comme un TD en ligne ordinaire du site, « Bits, octets et préfixes ». Quand tous les groupes ont fini ses trois questions (ou au bout de 4 minutes), toutes les pages se dérèglent en même temps, et un informateur anonyme s'incruste, signé d'un petit margouillat vert (celui qui se cache dans les TD du site) : « Ne dites rien au prof. Ce n'est pas un exercice. » Il a volé à des saboteurs un dossier chiffré à six verrous ; au bout, une bombe et sa position. La position déchiffrée tombe… dans la salle de classe. Son nom, `M1`, écrit en ASCII, sert à désamorcer.

La salle et sa position sont écrites en dur (données par l'enseignant) : `M1`, à (−12,937576 ; 45,146853). Elles ne sont dans la page que chiffrées.

## Le déroulé (classe moyenne, 8 groupes)

| Temps | Étape | Qui | Notion (programme de première) |
|---|---|---|---|
| 0 à 4 min | **Le faux TD** : une taille en Go, Mo ou To à convertir ; des Mo en Mbit ; une durée de téléchargement | chaque groupe | bits, octets, préfixes kilo, méga, giga, téra |
| 4 à 9 | **Verrou 1, la couleur** : le mot de passe est la couleur exacte du margouillat, à lire dans l'inspecteur (`rgb(…)`) et à écrire en hexadécimal | chaque groupe | écriture hexadécimale, couleur |
| 9 à 13 | **Verrou 2, les mains** : trois « photos de surveillance » de mains, deux légendées (la première : le pouce seul, « 1 ») ; la troisième se lit en binaire sur les doigts. Le nombre trouvé est **gardé** (écrit dans le carnet en hexadécimal, en binaire ou en décimal selon le groupe) | chaque groupe | binaire ↔ décimal |
| 13 à 20 | **Verrou 3, la fresque** : une image de 16 × 16 pixels, une ligne = 4 chiffres hexadécimaux ; chaque groupe noircit sa bande ; assemblée, elle montre `41=A` et `42=B` | classe | hexadécimal ↔ binaire, image en pixels |
| 20 à 27 | **Verrou 4, le déluge** : 33 octets (en hexadécimal ou en binaire selon le groupe), un caractère par case ; un groupe a `C3 89` = « É » ; assemblé : `SIGNÉ, PUIS 2 CHIFFRES PAR OCTET` | classe | texte : ASCII, UTF-8 |
| 27 à 33 | **Verrou 5, la position** : huit octets en binaire, à écrire en décimal (le premier de la latitude, `11110100`, vaut −12 en complément à deux) ; puis la classe assemble la position et ouvre le coffre : le plan zoome de l'île au lycée, puis à la salle `M1` | classe | complément à deux |
| 33 à 40 | **Verrou 6, le boîtier** : la clé est la somme, en binaire, des octets de `M1` (`4D` + `31` = 126) et du nombre gardé par **chaque** groupe | classe | ASCII, conversions, addition binaire |

Les trois verrous de classe ne s'ouvrent que quand tous les groupes ont rendu leur morceau. Un groupe qui a fini voit les numéros des groupes qui cherchent encore, et le jeu l'invite à aller les aider (la méthode, pas la réponse). À zéro, **prolongation** : rien n'explose, la classe finit.

Les valeurs changent d'un groupe à l'autre (faux TD, couleur, mains, morceaux) et d'une partie à l'autre (les 4 lettres du code). Les morceaux (16 lignes, 32 caractères, 8 octets) sont répartis selon le nombre de groupes, de 1 à 16 ; avec plus de 8 groupes, des groupes ont le même octet de la position (une sécurité).

## La règle des mains

Une main ne montre **jamais un seul des quatre doigts longs levé** (avec ou sans le pouce) : un doigt seul, quel qu'il soit, se lit comme un geste grossier (décision du 1/12). Le pouce seul est permis. Restent 24 mains sur 32 : 0, 1, 6, 7, 10 à 15, 18 à 31. La photo à lire est tirée parmi les 22 de 6 à 31 (toutes différentes dans la classe, jusqu'à 16 groupes) ; la première photo légendée est toujours le pouce seul (1), la seconde est tirée parmi les mains permises. `source/calculer.py` le vérifie, et un contrôle a tiré les mains de 576 codes de partie pour 1 à 16 groupes (78 336 groupes) : aucune main interdite.

## Avant la séance

1. Ouvre `enseignant.html` **en mode démo** (`?demo`) et joue une partie seul·e dans plusieurs onglets (`?s=CODE&g=1&demo`, `&g=2`…). Sur ton ordinateur, sans rien publier : `python3 lancer-en-local.py` à la racine du dépôt, puis les adresses affichées.
2. Le jour J, sur ton ordinateur (pas au vidéoprojecteur) : nombre de groupes, durée, lien (en direct ou sans réseau). Note le code au tableau, comme pour un TD en direct, avec l'adresse des postes.
3. Garde ton écran pour toi jusqu'à la bascule. Ensuite, tu peux le **projeter** (bouton « Projeter ») : chrono et avancement de la classe, sans codes de passage ni actions.

Pendant la partie : « Valider l'étape à la main » (un poste en panne, un groupe absent), « Retirer » un groupe (ses morceaux passent aux autres ; son nombre gardé s'affiche pour toi, à donner à la classe), + 1 min, + 5 min, pause. Un poste qui recharge reprend où il en était ; un groupe qui change d'ordinateur entre le même code et son numéro, et rattrape la classe (s'il avait déjà ouvert le coffre, il retape la position trouvée par la classe).

**Sans réseau** (réglage, ou réseau en panne : la page le dit) : les postes basculent seuls à la fin du faux TD ; quand un groupe a rendu un morceau, il te dicte son **reçu** (3 lettres), que tu tapes dans sa ligne ; quand tous l'ont fait, donne au tableau le **code de passage** de l'étape assemblée (liste repliée sur ton écran). Le temps est sur ton écran.

## Le lien en direct : l'essai réel (1/12)

- **Essayé** : l'écran de l'enseignant·e et deux postes, chacun dans son propre navigateur, avec le vrai client temps réel et la clé « publishable » (dans les paramètres de connexion, comme QuizzNSI), code de partie et groupes inventés.
- **Résultat** : depuis l'ordinateur de l'essai, le réseau refuse l'accès au service (`CONNECT tunnel failed, response 403` vers `cukahpyqkljiddmimpyi.supabase.co`). Le lien en direct n'a donc **pas pu être essayé pour de vrai** : l'enseignant le fera en classe, ou chez lui (deux onglets du même navigateur ne suffisent pas : il faut deux navigateurs ou deux ordinateurs, sinon c'est le mode démo).
- **Ce que l'essai montre quand même** : sans lien, après 12 secondes, l'écran de l'enseignant·e affiche « Pas de lien en direct », chaque poste passe de lui-même en « Sans réseau » et le dit ; la bascule, les reçus, les codes de passage et la validation à la main marchent ; le client réessaie seul en arrière-plan.
- Le même parcours en direct a été joué avec un faux service qui relaie les messages comme le vrai (`tests/test_parcours.py`) : ce qui circule y est contrôlé (numéros de groupe et avancement, jamais un nom, un pseudo ni une réponse).

## L'aide : jamais la solution

Choix de l'enseignant pour ce jeu : la page ne donne **jamais** la réponse. Après un premier essai (même faux), trois indices s'ouvrent l'un après l'autre : attirer l'œil, nommer l'outil, un exemple résolu sur d'autres valeurs. Les erreurs typiques ont un retour propre (ci-dessous). Le filet : l'entraide, et ta validation à la main.

| Verrou | Indice 1 (l'œil) | Indice 2 (l'outil) | Indice 3 (un exemple) | Erreurs reconnues |
|---|---|---|---|---|
| Faux TD | (coups de pouce du TD) la règle des préfixes | un exemple chiffré | — | × 1 024 (« kibi »), division au lieu de multiplication, bits et octets confondus |
| 1. Couleur | « À l'œil, on ne lit pas une couleur exacte… où le navigateur l'a-t-il écrite ? » | clic droit, « Inspecter », `fill: rgb(…)` | `rgb(18, 200, 255)` → `#12C8FF` | les trois nombres en décimal ; composante par composante (juste / pas encore) ; la couleur de la signature |
| 2. Mains | « Sur la photo légendée e2, il n'y a pas e2 doigts levés » | levé = 1, baissé = 0 ; la photo légendée 1 (le pouce seul) donne le poids du pouce, puis 2, 4, 8, 16 | `01011` = 11 | doigts comptés ; bits lus à l'envers ; plus de 31 |
| 3. Fresque | un chiffre hexadécimal = 4 pixels | poids 8, 4, 2, 1 ; A = 1010 | `3C81` → □□■■ ■■□□ ■□□□ □□□■ | bande vide ; pixels à revoir, ligne par ligne |
| 4. Déluge | « Relis la fresque : 41 = A, 42 = B. Et 43 ? » | la table ASCII ; pour le groupe de l'accent : « As-tu remarqué l'accent ? … UTF-8, deux octets » | `4F 4B 20 21` → « OK ! » ; `C3 A0` → « à » | nombre de cases fausses ; « E » ou « Ã » pour « É » |
| 5. Octets | les poids 128 … 1 ; « le message commence par SIGNÉ » | complément à deux : on retire 256 | `11111011` → −5 ; `00101010` → 42 | 244 au lieu de −12 (« lecture sans signe ») |
| 5. Position | « des degrés, avec des chiffres après la virgule » | le premier octet donne les degrés, chaque autre deux chiffres | `−7 \| 12 \| 5 \| 99` → −7,120599 | signe oublié ; latitude et longitude inversées ; pas six décimales |
| 6. Boîtier | « réunissez tous les nombres gardés » | ASCII, une même base, l'addition binaire posée | « B2 » et deux groupes → 131 = `10000011` | somme en décimal ; nom de la salle oublié ; un nombre gardé oublié |

### Essai à blanc des indices (à confirmer par un essai réel)

Ce qu'un·e élève moyen·ne de première, en groupe, devrait faire, et ce qui fait douter :

- **Faux TD** : sans indice. Doute : la question 3 (débit) en 1 min 30 ; le coup de pouce l'explique.
- **Couleur** : l'idée de l'inspecteur viendra rarement seule ; la trace invisible de la bascule (« Clic droit, Inspecter ») et l'indice 1 devraient suffire à un groupe sur deux, l'indice 2 aux autres. La conversion décimal → hexadécimal : indice 3 pour les fragiles. **Doute fort** : sur certains ordinateurs de lycée, l'inspecteur est bloqué (F12 désactivé) ; dans Chromium, un Maj + clic sur la pastille de couleur l'affiche directement en hexadécimal (un raccourci, mais il faut l'avoir trouvé).
- **Mains** : indice 1 ou 2. La photo « 1 » (le pouce seul) et une autre photo légendée mettent sur la piste ; l'indice 2 donne les poids. Doute : un groupe qui lit de droite à gauche ; le retour « autre sens » le corrige.
- **Fresque** : indice 1 ou 2 ; c'est mécanique une fois l'idée des paquets de 4 bits. Doute : le temps pour 5 ou 6 lignes avec 3 groupes (20 à 24 chiffres).
- **Déluge** : l'idée « table ASCII » vient de la fresque (41 = A) pour beaucoup ; l'indice 2 la nomme. Le groupe de l'« É » aura besoin de l'indice 2 (« As-tu remarqué l'accent ? »), voire de l'exemple. Doute : l'espace (`20`) et la virgule (`2C`) demandent la vraie table ; le groupe qui a des octets en binaire a une étape de plus.
- **Position (octets)** : indice 2 pour le groupe qui a `11110100` ; les autres sans indice. **Position (assemblage)** : indice 1 ou 2 ; la phrase du déluge est lue au tableau.
- **Boîtier** : la difficulté est l'organisation (réunir les 8 nombres, écrits dans trois bases) plus que le calcul ; l'indice 1 la pointe. Doute : 7 minutes est juste si la classe ne s'organise pas ; c'est là que tu peux aider (une personne au tableau).

Minutage total visé : 40 minutes pour une classe moyenne ; si une classe fragile prend du retard, la prolongation et « Valider à la main » évitent de bloquer.

## Les réponses

- **Fixes** : dans `source/calculer.py` (le dépôt est public : un·e élève qui le trouve les a ; la page, elle, ne les montre pas). `python3 -I source/calculer.py` vérifie tout et écrit `donnees.js` (fresque, octets du déluge et de la position, coffre chiffré).
- **Par groupe** : `python3 -I source/calculer.py --code KTRB --groupes 8` imprime les réponses de chaque groupe et la clé finale (jumeau exact du générateur de `jeu.js`, vérifié par les tests).

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | la page des postes (le faux TD, puis le jeu) |
| `enseignant.html` | l'écran de l'enseignant·e |
| `jeu.js` | la définition du jeu et le générateur des valeurs |
| `eleve.js` | les écrans : faux TD, bascule, six verrous, fin |
| `dessins.js` | le margouillat, les mains, la fresque, le plan (dessins originaux) |
| `donnees.js` | écrit par `source/calculer.py`, ne pas modifier à la main |
| `jeu.css` | la touche propre au jeu (bande de bits, vert du margouillat) |
| `source/calculer.py` | toutes les valeurs et réponses |
