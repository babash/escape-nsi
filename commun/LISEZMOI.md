# Le socle commun des escape games

Tout ce qui n'est propre à aucun jeu : un prochain escape game (réseau, SQL, web…) le réutilise tel quel et n'écrit que ses énigmes. Code MIT, Babash - NSI Tani Malandi.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `socle.js` | `window.Escape` : codes de partie, hasard reproductible, répartition des morceaux, mémoire de l'appareil, empreintes et coffres chiffrés, codes de passage et reçus, lien en direct (3 modes), schéma des messages, chrono, échelle d'aide |
| `partie.js` | `Escape.Partie` : l'arbitre, tenu par l'écran de l'enseignant·e (chrono, avancement des groupes, ouverture des étapes de classe, groupes retirés) ; logique pure, sans page |
| `poste.js` | `Escape.Poste` : le poste d'un groupe (rejoindre, garder l'avancement, suivre l'état de la classe, codes de passage) ; le jeu y branche ses écrans |
| `enseignant.js`, `enseignant.css` | `Escape.Enseignant` : l'écran de l'enseignant·e, commun à tous les jeux |
| `escape.css` | le décor commun (classes `ex-`), posé sur le socle des applications du site |
| `config.js` | l'adresse et la clé publique (« publishable ») du projet Supabase des applications du site |
| `vendor/` | le client temps réel de Supabase et le générateur de QR codes (MIT), repris de QuizzNSI |
| `site/` | la copie locale des feuilles du site (`signal-commun.css`, `applis.css`, polices, décors), chargée seulement si `https://babash.github.io/Babash-NSI-SNT/assets/` ne répond pas ; et `td-minimal.css`, la copie minimale des styles des TD en ligne, pour un faux départ en TD |

Les feuilles du site se chargent ainsi (une seule source, un repli local) :

```html
<script>function Escape0(l) { if (!l.dataset.fait) { l.dataset.fait = '1'; l.href = l.dataset.repli; } }</script>
<link rel="stylesheet" href="https://babash.github.io/Babash-NSI-SNT/assets/applis.css" data-repli="../commun/site/applis.css" onerror="Escape0(this)">
```

Copies faites le 1/12/2026 depuis `babash/Babash-NSI-SNT` (commit `ae78c40` de `main`) : `assets/signal-commun.css`, `assets/applis.css`, `assets/fonts/` (polices et licences), `assets/td/` (bandeau 2, margouillat, marge). `site/td-minimal.css` est extrait de `assets/td-en-ligne.css` (commit `bfe4d26`) par `tests/extraire-td-minimal.py` : 102 règles sur 689, celles qui touchent la page du faux TD. Pour mettre à jour : recopier, puis relancer l'extraction.

## Une partie, vue du socle

- **Le code de partie** : 4 lettres (sans I ni O) et le nombre de groupes, `KTRB-8`. Les lettres nomment le canal et font la graine du hasard ; le nombre est dans le code pour que chaque poste puisse tout calculer, même sans réseau. `Escape.lireCode('ktrb 8')` rend `{ lettres: 'KTRB', groupes: 8, code: 'KTRB-8' }` (casse, espaces, 0 pour O et 1 pour I tolérés).
- **Les valeurs de chaque groupe** sont tirées par le jeu de `Escape.hasard(Escape.graine('<jeu>|KTRB|8|3'))` : les mêmes sur tout ordinateur, après un rechargement comme sur un autre poste.
- **La répartition** : `Escape.repartir(n, G, g)` donne au groupe g des morceaux qui se suivent ; avec plus de groupes que de morceaux, des groupes ont le même morceau (une sécurité). `Escape.tenants(n, G, k)` dit qui tient le morceau k. Un jeu peut donner sa propre répartition, `def.morceaux(s, lettres, G, g)` (lue partout par `Escape.morceauxDe`) : dans « Le Margouillat a parlé », elle tourne d'un cran tiré du code de partie, pour que les morceaux difficiles ne tombent pas toujours sur le groupe 1, et elle garantit à chaque groupe un caractère accentué et un octet négatif.
- **Les étapes** (définies par le jeu) sont de trois sortes : `poste` (chaque groupe seul ; l'étape 0 est le faux départ), `classe` (un morceau par groupe ; l'étape s'ouvre quand tous les morceaux sont rendus ET que chaque groupe qui joue a rendu le sien) et `final` (la partie est finie quand chaque groupe qui joue l'a réussie).
- **L'arbitre** (`Escape.Partie`) est sur l'écran de l'enseignant·e : il tient le chrono, l'avancement `e[g]`, les morceaux `m[g]`, la couverture des morceaux `cov[s]`, les étapes ouvertes, les groupes retirés `x`. Il ne recule jamais : un poste repris sur un autre ordinateur repart chez lui de zéro, puis rattrape l'état de la classe.
- **L'inventaire des états** (`tests/inventaire_messages.py`) : en direct ; partie réglée sans réseau ; lien perdu (jamais établi) ; coupure (lien perdu après une partie commencée en direct) ; écran coupé, moins de 30 s ; lien retrouvé (vaut « en direct ») ; avant ou après la bascule ; groupe retiré ; validé à la main ; repris ailleurs ; partie finie ; chrono à zéro.
- **Un groupe retiré** : ses morceaux non rendus deviennent « sans groupe » ; tout groupe qui a rendu le sien peut les prendre (« Décoder le morceau du groupe 6 »).
- **La bascule** (le faux départ fini) : quand la partie est lancée et que tous les groupes ont fini le faux départ, ou après le temps réglé (4 minutes par défaut), ou à la main. Sans lien, chaque poste bascule seul : son faux départ fini, ou `def.bascule` minutes (4 pour « Le Margouillat a parlé ») après l'entrée de son groupe ; le réglage de l'écran ne l'atteint pas, et l'écran le dit (le réglage est désactivé pour une partie sans réseau).
- **Trois principes, quand le lien manque** :
  - **P1. L'écran de l'enseignant·e non relié** (partie sans réseau, lien perdu, coupure) ne dit que ce que lui-même a compté, sans dire d'où cela vient (lien en direct avant la coupure, reçu tapé, validation à la main) ni rien affirmer des postes : « N morceaux comptés par cet écran sur M », « dernier morceau compté par cet écran : Verrou 3 · La fresque », « cet écran ne le voit pas » pour le reste (le faux TD, les verrous 1 et 2). À la fin, la projection ne liste plus de verrou en attente.
  - **P2. Un poste sans nouvelles de l'écran de l'enseignant·e depuis 30 secondes** (l'écran diffuse l'état toutes les 2 secondes) passe en « sans réseau », que son propre lien tienne ou non (le silence se compte depuis le dernier état reçu, ou depuis l'arrivée du poste s'il n'en a reçu aucun : poste rechargé, repris ailleurs, écran jamais relié) : « Temps : écran de l'enseignant·e », reçus et codes de passage ; ce que l'écran avait compté avant reste dit (« L'écran de ton enseignant·e a compté ton morceau avant la coupure. ») ; un état reçu le remet en direct. Pendant ces 30 secondes, l'écran de l'enseignant·e coupé dit : « Lien perdu : dans les 30 secondes, les postes sans nouvelles de cet écran passent en « sans réseau ». »
  - **P3. « Ouvert » ne se dit que d'un verrou ouvert sur les postes.** Sans lien, tous les morceaux comptés : « tous les morceaux sont comptés par cet écran : donne le code « Verrou 3 : la fresque assemblée » ».
- **Limite connue** : si la WebSocket est coupée mais que le HTTP passe, la bibliothèque diffuse par HTTP : l'écran de l'enseignant·e peut alors atteindre des postes tout en se disant « sans lien ». Ses phrases restent prudentes (il ne dit que ce qu'il a compté), mais un poste peut recevoir un état et repasser en direct.
- **Le chrono** n'est tenu que par l'écran de l'enseignant·e ; en direct, les postes reçoivent le temps qui reste (sans lien, ils affichent « Temps : écran de l'enseignant·e »). À zéro : prolongation, rien ne s'arrête. La partie finie, le chrono s'arrête.

## Le lien en direct (« comme QuizzNSI »)

Trois modes : `direct` (le réseau), `demo` (`?demo` : entre les onglets d'un même navigateur, par `BroadcastChannel`), `sans` (`?sansreseau`, ou réglage de l'enseignant·e). Un poste qui ne joint pas le canal en 12 secondes, ou qui le perd, passe de lui-même en « sans réseau » et le dit.

En `direct`, une partie est un canal temps réel de Supabase (diffusion et présence), `escape-nsi:<jeu>:<CODE>`, **sans aucune table** : rien n'est enregistré en ligne, rien ne reste après la partie. La clé est la clé publique « publishable » du projet (dans les paramètres de connexion, comme QuizzNSI). Aucune base n'est modifiée par ce dépôt.

### Ce qui circule, exactement

| De | Vers | Quoi | Quand |
|---|---|---|---|
| un poste | tous (présence) | `{ id, r: 'poste', g, e, m, h }` : un identifiant tiré au hasard, le numéro du groupe, l'étape en cours, les morceaux rendus (un bit par étape), les morceaux pris pour un groupe retiré | à chaque changement |
| un poste | l'enseignant·e (diffusion) | `{ t: 'rendu', g, s, pour? }` : le groupe g a fini l'étape s (ou rendu le morceau du groupe `pour`) ; `{ t: 'bonjour', g }` en arrivant | au moment où ça arrive |
| l'enseignant·e | tous (diffusion) | `{ t: 'etat', v: 1, G, lance, b, p, fini, r, e[], m[], x, cov, ouv, pc }` : la version du format (`v`), le temps qui reste (ms), l'avancement de chaque groupe, les morceaux rendus, les groupes retirés, les étapes de classe ouvertes, et `pc`, les **empreintes lentes** des codes de passage (jamais les codes) | toutes les 2 secondes et à chaque changement |
| l'enseignant·e | tous (présence) | `{ id, r: 'hote' }` | à l'ouverture |

Ni nom, ni pseudo, ni réponse, ni texte libre. Si la WebSocket ne s'ouvre pas, la bibliothèque envoie la même diffusion par une requête HTTP (`POST /realtime/v1/api/broadcast`, en-tête `apikey` avec la clé « publishable ») : les mêmes messages, rien d'enregistré. Chaque message reçu passe un schéma strict (`Escape.etatValide`, `renduValide`, `presenceValide`) et est ignoré s'il n'est pas conforme.

### Ce qui est gardé, et où

- **En ligne** : rien.
- **Sur le poste** (`localStorage`, préfixe `escape-nsi:`) : l'avancement du groupe pour cette partie (étape, morceaux rendus, saisies en cours, indices ouverts) et le dernier code et numéro de groupe, pour reprendre après un rechargement ou une coupure ; effacés au premier chargement d'une page après 12 heures. Aucune réponse d'un autre groupe.
- **Sur l'écran de l'enseignant·e** : l'état de la partie (réglages, chrono, avancement), effacé après 6 heures ou par « Nouvelle partie ».

### Les risques acceptés (une partie de classe, sans compte)

- Qui connaît le code peut écouter le canal (il n'y lit que des numéros et de l'avancement) et y écrire : un faux état peut faire avancer un poste, un faux « rendu » peut compter un morceau. L'écran de l'enseignant·e reste juge : il peut retirer un groupe, et rien de faux n'est enregistré nulle part.
- Le dépôt est public : les scripts de `source/` donnent les réponses fixes d'un jeu (voir le LISEZMOI du jeu).

## Les réponses ne sont pas en clair dans la page

Les élèves fouillent la page (c'est le jeu). Donc :

- les valeurs de chaque groupe sont **calculées à l'ouverture**, à partir du code de partie : aucune n'est écrite dans le HTML ni dans un attribut ; seules les données qu'un groupe doit décoder sont dans la page (ce qu'il voit à l'écran) ;
- une réponse fixe qui dévoilerait la suite (un lieu, un nom) est dans un **coffre chiffré** (`Escape.ouvrirCoffre(coffre, secret)` : AES-GCM, clé = SHA-256 du secret) qui ne s'ouvre qu'avec la bonne réponse ; un mauvais secret rend `null` ;
- `Escape.empreinte(texte)` (SHA-256) sert à comparer une réponse à une empreinte, quand un jeu en a besoin.

- **rien d'utile dans la console** : la page des postes prend le socle, le jeu et ses données, puis les retire de `window` (portée fermée) ; un test parcourt tout ce qui est atteignable depuis `window` et la mémoire du poste.

Jusqu'où cela résiste : un·e élève qui lit le code du jeu (ou pose un point d'arrêt dans le débogueur) et sait programmer peut recalculer les valeurs de son groupe, ceux des autres et la clé finale (c'est alors faire l'exercice autrement) ; le contenu d'un coffre ne se lit pas sans sa réponse ; les scripts de `source/` du dépôt public, eux, la donnent. Le détail, pour un jeu : son LISEZMOI (« Jusqu'où les réponses sont protégées »).

## L'échelle d'aide : jamais la solution

`Escape.Echelle(zone, niveaux, etat, auChangement)` : rien avant un premier essai faux ; puis **chaque essai faux rend disponible un indice de plus** (un envoi vide ne compte pas). Convention des jeux : trois niveaux, **attirer l'œil**, **nommer l'outil**, **un exemple résolu sur d'autres valeurs**. Le dernier n'est jamais la réponse ; ensuite, la page renvoie vers un groupe qui a fini, ou l'enseignant·e. `etat` (`{ lus, essais }`) est gardé par le poste.

### Cinq règles pour tout jeu

- **R25 : aucune valeur d'exemple n'est une réponse.** Une valeur montrée en exemple (indice, coup de pouce, retour, légende d'une photo) est tirée hors des réponses de **tous** les groupes de la partie, et hors des étapes de leur calcul. Le script de `source/` du jeu le vérifie sur des milliers de codes de partie, de 3 à 16 groupes.
- **R26 : un message ne dit que l'état vrai** du poste et du verrou, dans chaque mode (en direct, sans réseau, groupe retiré, validé à la main, repris ailleurs) : « rendu » n'est pas « ouvert », « juste sur ce poste » n'est pas « compté par l'écran de l'enseignant·e ». `P.compte(s)` dit si l'écran a compté l'étape s ; un code de passage dit s'il a changé quelque chose.
- **R27 : une réponse juste écrite autrement** (une autre base, une autre casse) reçoit un retour qui le dit, sans être acceptée à tort ; un retour n'affirme jamais une erreur qu'il n'a pas vérifiée.
- **R28 : un retour ne tranche qu'entre des causes départagées.** Avant de dire « il te manque… » d'après l'écart avec la réponse, on l'essaie contre les autres erreurs courantes qui donnent le même écart ; s'il y en a, le retour dit quoi vérifier. Outil : `J.diagnostic(v, causes)` dans « Le Margouillat a parlé » (rend le message d'une seule cause, ou rien).
- **L'inventaire des phrases** (`tests/inventaire-messages.json`, écrit par `tests/inventaire_messages.py`) : chaque phrase que l'écran de l'enseignant·e et les postes peuvent afficher, les états où elle peut s'afficher, ceux où elle serait fausse, et pourquoi elle est vraie. Les tests vérifient que l'inventaire est complet, et, état par état (en direct, sans réseau, lien perdu), qu'aucune phrase interdite n'est à l'écran. Une phrase ajoutée au code doit y entrer.
- **R29 : le contrôle R25 lit le texte réellement affiché** (indices, retours, coups de pouce, légendes), octet par octet et composante par composante, pas une liste d'exemples recopiée à part.

## Sans réseau : reçus et codes de passage

- **Le reçu** (`Escape.recu(jeu, lettres, G, g, étape)`, 3 lettres) : sans réseau, un groupe qui a rendu son morceau (ou trouvé la clé) le montre ; l'enseignant·e le tape dans sa ligne, et l'étape compte (le reçu ne dit rien de la réponse). En direct, le poste ne l'affiche pas, et l'écran de l'enseignant·e n'a un champ « Reçu » que pour un poste jamais relié.
- **Le code de passage** (4 lettres) : il ouvre une porte définie par le jeu (`def.portes`), jamais en arrière ; une porte `fin` montre la fin à un groupe qui a la clé, sans réseau. Il sert sans réseau (ouvrir une étape de classe pour tous), pour reprendre sur un autre ordinateur, et pour débloquer un poste en panne. L'écran de l'enseignant·e les liste, repliés (« à ne pas projeter »).
  - **En direct** (et en démo), les codes viennent d'un **secret** tiré sur l'écran de l'enseignant·e (`Escape.codePassage(…, secret)`), qui ne le quitte jamais ; les postes ne reçoivent que leurs **empreintes lentes** (`Escape.empreinteLente`, PBKDF2 SHA-256, 600 000 tours, sel = jeu, lettres, nombre de groupes) et les gardent ; un poste qui les a n'accepte que ces codes. Essayer les 331 776 codes possibles prend plusieurs heures sur un ordinateur de la salle (minutes avec une carte graphique).
  - **Sans réseau**, ou pour un poste qui ne s'est jamais relié, les codes se calculent à partir du code de partie (`Escape.codePassage(jeu, lettres, G, porte)`) : le poste doit les vérifier sans rien recevoir, donc un·e élève qui lit ce code et sait programmer peut les recalculer. C'est la limite ; l'écran de l'enseignant·e le dit.

## Écrire un nouveau jeu

1. Un dossier `<jeu>/` avec `index.html` (les postes) et `enseignant.html` (copier ceux de `binaire/` : ils chargent le socle).
2. `jeu.js` : la définition `{ id, titre, duree, bascule, etapes: [...], portes: [...], garde(lettres, G, g) }` et le générateur des valeurs (à partir de `Escape.graine`).
3. Les écrans des étapes, branchés sur `Escape.Poste(def, { surChangement })` (voir `binaire/eleve.js`).
4. `source/` : le script qui calcule toutes les valeurs et réponses (jumeau du générateur) ; `tests/` : une partie jouée.
