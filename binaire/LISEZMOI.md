# Le Margouillat a parlé

Escape game de **première NSI**, thème « Représentation des données : types et valeurs de base ». Une séance de 55 minutes, sans bilan : 5 minutes de mise en route, **50 minutes de jeu** (compte à rebours réglable, faux TD compris). Classe entière, un poste par groupe (2 à 4 élèves), inspecteur du navigateur disponible. Auteur : Babash - NSI Tani Malandi ; contenus CC BY-SA 4.0, code MIT ; conçu avec l'aide de l'IA. **Une fiction** : ni bombe, ni saboteurs, ni informateur réels ; l'écran final le redit.

**Tout est permis pendant le jeu** (décision de l'enseignant, 1/12) : calculatrice, convertisseurs en ligne, recherche. Rien ne l'interdit dans la page. La difficulté n'est donc pas la conversion : c'est **avoir l'idée et s'organiser** (quoi convertir, dans quel sens, dans quel ordre, avec qui). Ce qu'un convertisseur rend facile est dit plus bas, verrou par verrou.

## Le scénario

La page s'ouvre comme un TD en ligne ordinaire du site, « Bits, octets et préfixes » (un « À retenir », trois questions). Quand tous les groupes ont fini (ou au bout de 4 minutes), toutes les pages se dérèglent en même temps, et un informateur anonyme s'incruste, signé d'un petit margouillat vert : « Ne dites rien au prof. Ce n'est pas un exercice. » Il a volé à des saboteurs un dossier chiffré à six verrous ; au bout, une bombe et sa position. La position déchiffrée tombe… dans la salle de classe. Son nom, `M1`, écrit en ASCII, sert à désamorcer.

La salle et sa position sont écrites en dur (données par l'enseignant) : `M1`, à (−12,937576 ; 45,146853). La salle n'est dans la page que chiffrée (le coffre). La position, elle, y est aussi en octets : c'est l'énigme du verrou 5.

## Le déroulé et le minutage (classe moyenne, 8 groupes, 50 minutes)

Chaque verrou de classe attend le groupe le plus lent : le minutage compte ce temps d'attente.

| Chrono | Étape | Qui | Ce qui coûte | Notion (programme de première) |
|---|---|---|---|---|
| 0 à 4 min | **Le faux TD** : une taille en Go, Mo ou To à convertir ; des Mo en Mbit ; une durée de téléchargement | chaque groupe | 3 conversions, l'« À retenir » sous les yeux | bits, octets, préfixes |
| 4 à 11 | **Verrou 1, la couleur** : le mot de passe est la couleur exacte du margouillat, à lire dans l'inspecteur (`rgb(…)`) et à écrire en hexadécimal | chaque groupe | l'idée de l'inspecteur (une trace visible : « Le code de cette page parle. ») | écriture hexadécimale, couleur |
| 11 à 16 | **Verrou 2, les mains** : trois « photos de surveillance », deux légendées (le pouce seul, « 1 », puis une autre) ; la troisième se lit en binaire sur les doigts. Le nombre trouvé est **gardé** (écrit dans le carnet en hexadécimal, en binaire ou en décimal selon le groupe) | chaque groupe | l'idée (doigt levé = 1), l'ordre des poids | binaire ↔ décimal |
| 16 à 23 | **Verrou 3, la fresque** : une image de 16 × 16 pixels, une ligne = 4 chiffres hexadécimaux ; chaque groupe noircit sa bande ; assemblée : `41=A` et `42=B` | classe | 2 lignes par groupe, 16 clics chacune | hexadécimal ↔ binaire, image |
| 23 à 31 | **Verrou 4, le déluge** : 46 octets (en hexadécimal ou en binaire selon le groupe), un caractère par case ; **chaque groupe a au moins une lettre accentuée** (2 octets en UTF-8) ; assemblé : `SIGNÉS : DEGRÉS, PUIS 2 DÉCIMALES PAR OCTET` | classe | 5 à 7 caractères par groupe, la table ASCII, les octets de trop | texte : ASCII, UTF-8 |
| 31 à 39 | **Verrou 5, la position** : huit octets signés ; **chaque groupe a une paire**, un octet de la latitude (négatif : complément à deux) et le même de la longitude ; puis la classe assemble la position et ouvre le coffre : le plan zoome sur la salle `M1` | classe | 2 octets par groupe, puis l'assemblage | complément à deux |
| 39 à 48 | **Verrou 6, le boîtier** : la clé est la somme, en binaire, des octets de `M1` (`4D` + `31` = 126) et du nombre gardé par **chaque** groupe | classe | réunir 8 nombres écrits dans 3 bases (une personne au tableau) | ASCII, conversions, addition |
| 48 à 50 | marge | | | |

- **Classe fragile** : un groupe encore au verrou 1 vers 13 minutes, ou un verrou de classe qui attend un seul groupe depuis 5 minutes : valide-le à la main (son étape est comptée), et envoie un groupe qui a fini l'aider.
- **3 groupes** : plus de travail par groupe (5 à 6 lignes de fresque, 15 à 17 octets au déluge, 2 ou 4 octets de position), mais un boîtier à 3 nombres : environ 48 minutes. **16 groupes** : des morceaux légers, mais 16 nombres au boîtier : 45 à 50 minutes.
- La répartition est **équitable** : les morceaux tournent d'un cran tiré du code de partie (les degrés de la latitude, `−12`, ne tombent plus toujours sur le groupe 1) ; avec plus de groupes que de morceaux, des groupes ont le même morceau (une sécurité).

**Les conversions à la main** (décision de l'enseignant, 2/12) : rien n'est ajouté au jeu pour les faire travailler sans outil. « Dans la pratique on ne pourra pas vérifier le non-usage d'outils en ligne. Autant laisser faire. » Son pari, connaissant ses élèves : peu auront ce réflexe d'eux-mêmes.

## Avec un convertisseur ouvert

| Verrou | Ce que le convertisseur fait | Ce qui reste à trouver |
|---|---|---|
| Faux TD | presque tout (convertisseurs d'unités, de débit) | rien de plus : c'est le faux départ, il doit être facile |
| 1. Couleur | `rgb → hex` : **trivial** une fois la valeur trouvée | l'idée : la couleur est écrite dans le code de la page (inspecteur, ou texte caché) |
| 2. Mains | peu (5 bits se lisent de tête) | l'idée du binaire sur les doigts, et quel doigt vaut 1 |
| 3. Fresque | `hex → binaire` : **trivial** | rien de plus que les clics ; c'est la fresque qui donne la clé de lecture du déluge |
| 4. Déluge | `hex (ou binaire) → texte` : **trivial**, accents compris | l'idée que des octets font du texte ; la casse et les accents exacts ; le collectif |
| 5. Octets | **trivial** si l'on choisit « entier signé 8 bits » | savoir qu'il faut le signe (« SIGNÉS ») ; puis assembler la position, que rien ne fait à sa place |
| 6. Boîtier | `décimal → binaire` : **trivial** | s'organiser : réunir le nombre de chaque groupe, dans une même base, plus la salle |

Deux verrous restent entiers avec un convertisseur (les mains, l'assemblage de la position) ; les autres deviennent des verrous d'idée et d'organisation, ce que la décision « tout est permis » assume.

## La couleur du verrou 1

Rouge de 0 à 60, vert de 90 à 140, bleu de 20 à 90 (des verts assez foncés), **sans** les valeurs des mains permises (6 à 31) ni les nombres des exemples (1, 2, 13, 16, 20, 42, 55, 66, 124) : une composante de couleur ne croise jamais une légende ni un exemple (R25 entre verrous). Il reste un rouge plus petit que 16 (0, 3, 4, 5, 8, 9) pour un groupe sur cinq environ : le zéro de tête à écrire (`#05…`), que l'indice 3 et un retour enseignent.

## La règle des mains

Une main ne montre **jamais un seul des quatre doigts longs levé** (avec ou sans le pouce), **ni le majeur levé entre l'index et l'annulaire baissés** (mains 20 et 21 retirées le 1/12) : ces mains se lisent comme un geste grossier. Le pouce seul est permis. Restent 22 mains : 0, 1, 6, 7, 10 à 15, 18, 19, 22 à 31. La photo à lire est tirée parmi celles de 6 à 31, **sauf 13** (l'exemple de l'indice 3, aussi le « D = 13 » de la fresque) **et une main réservée** par partie (de 15 à 30, pas 24) : 18 valeurs, toutes différentes dans la classe jusqu'à 16 groupes. La première photo légendée est le pouce seul (1) ; la seconde est une main permise qui n'est **aucune réponse numérique de la partie, à aucun verrou** (mains, faux TD, couleurs, octets de la position, salle, clé finale) : la main réservée en est toujours une, et le tirage prend l'une des mains libres.

## Les règles du jeu qui protègent les réponses

- **R25 : aucune valeur d'exemple n'est une réponse, à aucun verrou.** Chaque nombre montré en exemple (indice, coup de pouce, retour, légende) est hors de **toutes** les réponses numériques de la partie (mains, nombres gardés, réponses du faux TD, composantes de couleur, octets de la position signés et non signés, 77, 49, 126, clé finale), et hors des étapes de leur calcul : `1,5 To`, `2 Mo`, `2,5 Mo à 20 Mbit/s`, la main 13 (`01101`), les chiffres `D` et la ligne `9D3B` (absents de la fresque), `ok!` et `œ` (absents du message ; `C5 93` n'est l'octet d'aucun morceau), `42` et `−17 | −21 | −36 | −99` (absents de la position), la salle `B7` avec `02` et `00001` (somme 124, jamais une clé). Deux exemples sont **choisis par partie**, parce que la clé finale peut valoir 250 ou 251 : la couleur (`rgb(250, 160, 13)`, sinon `rgb(245, 170, 13)` ou `rgb(235, 165, 13)`) et l'octet négatif (−5, sinon −3 ou −6). `source/calculer.py --r25 N` le vérifie sur N codes de partie et 3 à 16 groupes, et les tests sur 1 500 codes (21 000 parties). Le cas trouvé par le Gardien (T243, partie `SLPB-3` : légende 14, octet de la longitude 14) ne peut plus arriver.
- **R29 : le contrôle R25 lit le texte affiché.** Les tests relèvent chaque indice, retour, coup de pouce et légende réellement affichés pendant les parties jouées, et comparent chaque octet, chaque ligne et chaque chiffre de la fresque, chaque composante de couleur et chaque nombre à ce que les groupes doivent trouver (c'est ce contrôle qui a fait remplacer `C3 A7`, dont l'octet `C3` est celui de « É »). Chaque nombre affiché est comparé à **toutes** les réponses numériques de la partie, pas seulement à celles du même verrou. Exceptions, voulues et écrites : « 41 = A, 42 = B » (la fresque assemblée, indice du jeu montré à toute la classe) ; les constantes de la règle (les bits 0 et 1, les poids 2, 4, 8… 256, 1 000, 1 024, « 5 bits », « 8 bits ») ; les chiffres d'une décomposition en base 16 (« 250 = 15 × 16 + 10 », « F vaut 15 », « 9 → 1001 ») ; les comptes d'un retour sur l'essai du groupe lui-même (« ligne 3 : 2 pixels à revoir », « 4 cases ne vont pas encore ») ; les constantes du format (« 6 chiffres », « (0 à 9, A à F) »). Le contrôle lit aussi le décor des photos des mains, qui ne porte plus aucun chiffre (« CAM A », « REC » : avant, un numéro de caméra ou une heure montrait par hasard une réponse sur 10 % des postes), et compare chaque octet hexadécimal d'un exemple aux couleurs des groupes écrites en hexadécimal (les couleurs évitent 6F, 6B, 21, 4B, 4A et 3B).
- **R26 : un message ne dit que l'état vrai.** « Rendu » n'est pas « ouvert » : à un verrou de classe, la page dit « Ont déjà rendu leur morceau : les groupes… », jamais « le verrou est ouvert » ; un morceau juste n'est dit « compté » que quand l'écran de l'enseignant·e l'a compté ; une validation à la main est dite avec le verrou qu'elle concerne (« L'écran de ton enseignant·e compte le verrou 1 comme ouvert pour ton groupe… Voici le verrou 2. ») ; sans réseau, la clé d'un groupe n'annonce pas la fin de la classe.
- **R27 : une réponse juste écrite autrement le sait.** La bonne réponse en binaire ou en hexadécimal au verrou 2, la bonne somme en décimal ou en hexadécimal au boîtier, un caractère juste à la majuscule près au déluge, un octet juste sans son signe : un retour le dit, sans l'accepter. Au déluge, la comparaison est exacte : `53` est « S », pas « s », et `C3 89` est « É », pas « é ». L'écriture Python `0b…` est acceptée au boîtier.
- **R28 : un retour ne tranche qu'entre des causes qu'il a départagées.** Un retour qui reconnaît une erreur d'après l'écart avec la réponse est d'abord essayé contre les autres erreurs courantes qui donnent le même écart (retenue oubliée ou en trop, nombre lu dans la mauvaise base, nombre oublié, compte des doigts, lecture à l'envers, ou 25 écrit « 19 » en hexadécimal, qui est aussi sa lecture à l'envers) ; s'il y en a plusieurs, il dit quoi vérifier. Au boîtier : « Ta clé est trop petite. Vérifie le nombre de chaque groupe, les deux octets de la salle, puis tes conversions et tes retenues. » ; « Ta clé est trop petite : il manque exactement la valeur des deux octets de la salle. Les as-tu ajoutés ? » seulement quand l'écart vaut la salle et qu'aucune autre erreur courante ne le donne ; trop grande de 32 : « As-tu écrit la salle en minuscules (m et M n'ont pas le même octet) ? Sinon, vérifie tes retenues. » Les tests l'éprouvent sur 4 200 parties (retenues de ±1 à ±256, nombre oublié, base mal lue, salle oubliée).

## Avant la séance

**À essayer avec le vrai service** : Chrome ralentit un onglet caché depuis plus de 5 minutes ; l'écran de l'enseignant·e n'enverrait alors son état qu'une fois par minute, et les postes, sans nouvelles depuis 30 secondes, passeraient en « sans réseau » puis reviendraient. Garde l'écran de l'enseignant·e visible (ou dans sa propre fenêtre).

1. Ouvre `enseignant.html` **en mode démo** (`?demo`), **dans sa propre fenêtre** (le navigateur ralentit un onglet caché), et joue une partie seul·e dans plusieurs onglets (`?s=CODE&g=1&demo`, `&g=2`…). Sur ton ordinateur, sans rien publier : `python3 lancer-en-local.py` à la racine du dépôt, puis les adresses affichées.
2. **Sur un poste de la salle**, deux essais : la touche F12 (l'inspecteur s'ouvre-t-il ?) et le lien en direct entre deux postes (le réseau de l'établissement peut bloquer le temps réel). Si l'inspecteur est bloqué, le jeu a un second chemin (indice 2 du verrou 1 : sélectionner le cadre du margouillat montre un texte caché).
3. Le jour J, sur ton ordinateur (pas au vidéoprojecteur) : nombre de groupes, durée (50 minutes par défaut), lien (en direct ou sans réseau). Note le code au tableau, avec l'adresse des postes. Lance quand les groupes ont commencé le faux TD : le chrono part tout de suite.
4. Garde ton écran pour toi jusqu'à la bascule. Ensuite, tu peux le **projeter** (bouton « Projeter »).

**Ce que montre la projection** : le chrono, l'avancement de la classe verrou par verrou (« 6 groupes sur 8 l'ont ouvert », « 5 morceaux rendus sur 8 ») et les verrous de classe qui attendent encore des morceaux, **sans aucun numéro de groupe** (on ne se compare pas), sans le texte d'introduction (qui nomme les notions : ASCII, complément à deux…), sans codes, sans actions et sans les boutons du chrono (seul « Quitter la projection » reste). Le détail par groupe reste sur ton écran, hors projection.

Pendant la partie : « Valider l'étape à la main » (un poste en panne, un groupe absent ; une confirmation, car cela ne se défait pas), « Retirer » un groupe (ses morceaux passent aux autres ; son nombre gardé s'affiche pour toi, à donner à la classe), + 1 min, + 5 min, pause. Un poste qui recharge reprend où il en était ; un groupe qui change d'ordinateur entre le même code et son numéro, et rattrape la classe.

**Sans réseau** (réglage, ou réseau en panne : la page le dit) : chaque poste bascule seul à la fin de son faux TD (les voisins peuvent donc voir la surprise avant d'avoir fini) ; quand un groupe a rendu un morceau ou trouvé la clé, il te dicte son **reçu** (3 lettres), que tu tapes dans sa ligne ; quand tous l'ont fait, donne au tableau le **code de passage** de l'étape assemblée, et à la fin le code « La fin ». Le temps est sur ton écran. Un groupe qui change de poste sans réseau refait le faux TD (ou attend la fin du temps de bascule) avant de voir le champ « Code de passage » : donne-lui alors le code de son verrou.

## Le lien en direct : l'essai réel (1/12)

- **Essayé** : l'écran de l'enseignant·e et deux postes, chacun dans son propre navigateur, avec le vrai client temps réel et la clé « publishable » (dans les paramètres de connexion, comme QuizzNSI), code de partie et groupes inventés.
- **Résultat** : depuis l'ordinateur de l'essai, le réseau refuse l'accès au service (`CONNECT tunnel failed, response 403` vers `cukahpyqkljiddmimpyi.supabase.co`). Le lien en direct n'a donc **pas pu être essayé pour de vrai** : l'enseignant le fera en classe, ou chez lui (deux onglets du même navigateur ne suffisent pas : il faut deux navigateurs ou deux ordinateurs, sinon c'est le mode démo).
- **Ce que l'essai montre quand même** : sans lien, après 12 secondes, l'écran de l'enseignant·e affiche « Pas de lien en direct », chaque poste passe de lui-même en « Sans réseau » et le dit ; la bascule, les reçus, les codes de passage et la validation à la main marchent ; le client réessaie seul en arrière-plan.
- Le même parcours en direct a été joué avec un faux service qui relaie les messages comme le vrai (`tests/test_parcours.py`) : ce qui circule y est contrôlé (numéros de groupe et avancement, jamais un nom, un pseudo ni une réponse).

## L'aide : jamais la solution

Choix de l'enseignant pour ce jeu : la page ne donne **jamais** la réponse. Rien avant un premier essai ; puis **chaque essai faux ouvre un indice de plus** (un envoi vide ne compte pas) : attirer l'œil, nommer l'outil, un exemple résolu sur d'autres valeurs (R25). Les erreurs typiques ont un retour propre (ci-dessous). Le filet : l'entraide (un groupe qui a fini voit qui cherche encore), et ta validation à la main.

| Verrou | Indice 1 (l'œil) | Indice 2 (l'outil) | Indice 3 (un exemple) | Erreurs reconnues |
|---|---|---|---|---|
| Faux TD | (coups de pouce) unité plus petite, nombre plus grand ; l'« À retenir » | un exemple chiffré (`1,5 To`, `2 Mo`, `2,5 Mo à 10 Mbit/s`) | — | × 1 024 (« kibi »), division au lieu de multiplication, bits et octets confondus |
| 1. Couleur | « Sous le margouillat, une phrase dit où chercher » | clic droit, « Inspecter », `fill: rgb(…)` ; sinon, sélectionner le cadre | `rgb(250, 160, 13)` → `#FAA00D` (zéro devant ; choisi par partie) | les trois nombres en décimal ; composante par composante ; cinq chiffres (« un zéro devant ») ; la couleur de la signature |
| 2. Mains | « Sur la photo légendée e2, il n'y a pas e2 doigts levés » | levé = 1, baissé = 0 ; poids 1, 2, 4, 8, 16 du pouce à l'auriculaire | `01101` = 13 | doigts comptés ; bits à l'envers ; la bonne réponse en binaire ou en hexadécimal ; plus de 31 |
| 3. Fresque | un chiffre hexadécimal = 4 pixels | poids 8, 4, 2, 1 ; D = 1101 | `9D3B` → ■□□■ ■■□■ □□■■ ■□■■ | bande vide ; pixels à revoir, ligne par ligne |
| 4. Déluge | « 41 = A, 42 = B. Et 4A ? … plus d'octets que de cases ? » (4A est J, absent du message) | la table ASCII ; au-delà de 7F, l'UTF-8 (deux octets) | `6F 6B 21` → « ok! » ; `C5 93` → « œ » | casse (« à la majuscule près ») ; « E » ou « Ã » pour « É » |
| 5. Octets | les poids 128 … 1 ; « le message commence par SIGNÉS » | complément à deux : on retire 256 | `11111011` → −5 ; `00101010` → 42 | lecture sans signe ; le bon nombre sans son signe ; le premier bit lu comme un simple signe (`A3` → −35) |
| 5. Position | « des degrés, avec des chiffres après la virgule » | degrés avec le signe, puis deux décimales par octet, le signe une seule fois | `−17 \| −21 \| −36 \| −99` → −17,213699 | signe oublié ; latitude et longitude inversées ; pas six décimales |
| 6. Boîtier | « réunissez tous les nombres gardés » | ASCII, une même base, l'addition | « B7 » et deux groupes → 124 = `1111100` | somme en décimal ou en hexadécimal ; sinon « trop petite » ou « trop grande », et quoi vérifier, sans trancher (R28) ; la salle oubliée seulement si aucune erreur simple ne l'explique |

## Jusqu'où les réponses sont protégées

L'enseignant fait ouvrir l'inspecteur : la console doit être vide de secrets.

- **La page des postes ne laisse rien dans `window`** : le socle, le jeu et ses données sont pris par `eleve.js` puis retirés (`Escape`, `Binaire`, `ESCAPE_BINAIRE_DONNEES`) ; ils ne vivent plus qu'en portée fermée. Un test parcourt tout ce qui est atteignable depuis `window` et la mémoire du poste : aucune réponse, aucune clé finale, aucun code de passage.
- **Les codes de passage, en direct**, viennent d'un secret tiré sur l'écran de l'enseignant·e, qui ne le quitte jamais ; les postes ne reçoivent que leur empreinte lente (PBKDF2, 600 000 tours) : vérifier un code tapé prend une fraction de seconde, essayer les 331 776 codes possibles plusieurs heures sur un ordinateur de la salle.
- **Les réponses du groupe ne sont gardées nulle part** : la page recalcule ses valeurs au moment de comparer, puis les oublie ; dans l'inspecteur, les écouteurs d'événements (« [[Scopes]] ») ne montrent plus les réponses du faux TD ni des verrous 1 et 2. **Ce qui reste lisible sans programmer** : les données des énigmes, qui sont l'énigme elle-même (les nombres du faux TD, la couleur `rgb(…)` du verrou 1, les octets des morceaux, et dans `donnees.js` les octets bruts de toute la classe : avec un convertisseur, on lit le message et la position avant les autres, mais aucun verrou de classe ne s'ouvre sans l'écran de l'enseignant·e) ; l'avancement du groupe et les empreintes des codes dans la mémoire du poste.
- **Ce qu'un·e élève malin·e peut encore faire** : mettre un point d'arrêt dans le débogueur et lire les valeurs de son groupe ; lire le code du jeu (dépôt public) et recalculer ses valeurs, celles des autres groupes et la clé finale à partir du code de partie ; **sans réseau**, recalculer les codes de passage et les reçus (le poste doit les vérifier sans rien recevoir : c'est la limite) ; avec un ordinateur puissant (carte graphique), retrouver un code « en direct » depuis son empreinte. Tout cela demande de savoir programmer ; en direct, ce qu'un poste fait hors du lien ne compte pas sur ton écran, qui reste juge (et tu peux retirer un groupe).

## Les réponses

- **Fixes** : dans `source/calculer.py` (le dépôt est public : un·e élève qui le trouve les a ; la page, elle, ne les montre pas). `python3 -I source/calculer.py` vérifie tout et écrit `donnees.js` (fresque, octets du déluge et de la position, coffre chiffré) ; cette écriture chiffre le coffre et demande la bibliothèque `cryptography` (`pip install cryptography`), les autres usages non.
- **La règle R25** : `python3 -I source/calculer.py --r25 2000`.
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
