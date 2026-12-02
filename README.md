# Escape NSI

**Des escape games à jouer en classe entière, sur les ordinateurs de la salle.** Chaque groupe a ses propres énigmes ; certains verrous ne s'ouvrent qu'avec les morceaux de toute la classe.

> Un seul jeu pour l'instant : **« Le Margouillat a parlé »**, en première NSI (représentation des données). La page commence comme un TD ordinaire sur les unités, puis se dérègle : un informateur anonyme, qui signe d'un petit margouillat vert, envoie à la classe un dossier chiffré à six verrous. Au bout : une bombe, une position GPS, et un twist.

## 👉 [Ouvrir : babash.github.io/escape-nsi](https://babash.github.io/escape-nsi/)

**Gratuit · sans compte · rien à installer · rien n'est enregistré en ligne : seuls un numéro de groupe et l'avancement passent, en direct, vers l'écran de l'enseignant·e**

Escape NSI fait partie des [Ressources NSI et SNT](https://babash.github.io/Babash-NSI-SNT/), rubrique [NSI Première](https://babash.github.io/Babash-NSI-SNT/nsi-premiere/).

---

## Une partie en trois étapes

1. **Tu** ouvres [l'écran de l'enseignant·e](https://babash.github.io/escape-nsi/binaire/enseignant.html) sur ton ordinateur (pas au vidéoprojecteur au début : le jeu commence comme un TD). Tu choisis le nombre de groupes (un groupe = un poste), la durée du jeu (50 minutes par défaut, sur une séance de 55) et le lien entre les postes : en direct par le réseau, ou sans réseau. Un code apparaît, par exemple `KTRB-8`, avec un lien et un QR code.
2. **Les groupes** ouvrent le lien sur leur poste, entrent le code et leur numéro de groupe, et font un TD banal sur les bits, les octets et les préfixes. Tu lances la partie : quand tous les groupes ont fini le TD (ou après 4 minutes), toutes les pages se dérèglent en même temps et le Margouillat s'incruste. Le compte à rebours de la classe apparaît alors.
3. **Six verrous** : la couleur (lue dans l'inspecteur du navigateur), les mains (le binaire sur les doigts), la fresque (une image en hexadécimal, une bande par groupe), le déluge (un message en octets, ASCII et UTF-8), la position (huit octets, un nombre négatif en complément à deux), le boîtier (une addition binaire avec les nombres gardés par tous les groupes). Les trois verrous de classe ne s'ouvrent que quand tous les groupes ont rendu leur morceau.

Pendant la partie, ton écran montre où en est chaque groupe (par numéro, jamais de classement), le chrono de la classe (+ 1 min, + 5 min, pause), et te permet de **valider à la main** l'étape d'un poste en panne ou de **retirer un groupe** (ses morceaux passent aux groupes qui ont fini). À zéro : **prolongation**, rien n'explose, la classe finit. **Projeté**, il ne montre que le chrono et l'avancement de la classe, sans numéro de groupe ni notion à trouver.

**Tout est permis pendant le jeu** : calculatrice, convertisseurs en ligne, recherche. Les énigmes ne se réduisent pas à une conversion : il faut avoir l'idée et s'organiser.

Tu veux d'abord essayer seul·e ? [L'écran de l'enseignant·e en mode démo](https://babash.github.io/escape-nsi/binaire/enseignant.html?demo), ouvert dans sa propre fenêtre (le navigateur ralentit un onglet caché) : la partie passe entre les onglets de ton navigateur (ouvre chaque groupe avec le lien `binaire/?s=CODE&g=1&demo`, `&g=2`…).

**Avant la première classe**, sur les postes de la salle : le vrai lien en direct entre deux postes, l'écran de l'enseignant·e restant visible (un onglet caché est ralenti par le navigateur) ; la touche F12 (l'inspecteur sert au premier verrou) ; et le navigateur des postes, si ce n'est pas Chrome (le jeu a été essayé sous Chromium). Le détail : [binaire/LISEZMOI.md](binaire/LISEZMOI.md), « Avant la séance ».

## Ce qui fait la différence

- **Toute la classe travaille** : des valeurs différentes pour chaque groupe ; trois verrous qui demandent le morceau de chaque groupe ; une clé finale qui additionne un nombre gardé par chaque groupe.
- **Les élèves ont les idées** : le jeu ne donne ni table ASCII ni mode d'emploi. Les indices sont cachés dans la page : une couleur à lire dans l'inspecteur, un commentaire dans le code, un texte invisible.
- **Jamais la solution** (choix de l'enseignant pour ce jeu) : trois indices par verrou, de plus en plus précis, un de plus par essai faux : attirer l'œil, nommer l'outil, puis un exemple résolu sur d'autres valeurs, qui n'est jamais la réponse d'un groupe de la partie (R25). Les messages ne disent que l'état vrai (R26) ; une réponse juste écrite dans une autre base ou une autre casse le sait (R27). Le filet, c'est l'entraide (un groupe qui a fini voit qui cherche encore) et la validation à la main.
- **Rien d'utile dans la console** : la page ne laisse aucun objet du jeu dans `window` ; en direct, les codes de passage viennent d'un secret de ton écran (limites : [binaire/LISEZMOI.md](binaire/LISEZMOI.md)).
- **Robuste** : l'avancement de chaque poste est gardé dans son navigateur (rechargement, coupure) ; un groupe reprend sur un autre ordinateur avec le même code et son numéro ; sans réseau entre les postes, les groupes te dictent un **reçu** et tu donnes des **codes de passage**.

Le mode d'emploi complet, le déroulé minute par minute et les réponses : [binaire/LISEZMOI.md](binaire/LISEZMOI.md).

## Données des élèves

- **Enregistré en ligne** : rien. Le lien en direct passe par les canaux temps réel (diffusion et présence) du projet Supabase des applications du site, **sans aucune table**, comme QuizzNSI.
- **Ce qui circule** : de chaque poste, un identifiant tiré au hasard à l'ouverture de la page, son numéro de groupe, l'étape où il en est et les morceaux rendus ; de l'écran de l'enseignant·e, le chrono, l'avancement de la classe et les empreintes lentes des codes de passage (jamais les codes). Ni nom, ni pseudo, ni réponse.
- **Sur l'appareil** : l'avancement du groupe (étape, morceaux, indices ouverts), effacé au premier chargement après 12 heures ; sur l'écran de l'enseignant·e, l'état de la partie, effacé après 6 heures ou par « Nouvelle partie ».

Le détail : [commun/LISEZMOI.md](commun/LISEZMOI.md), « Ce qui circule ».

## Le dépôt

| Dossier | Contenu |
|---|---|
| `index.html` | l'accueil des escape games |
| `commun/` | **le socle commun**, réutilisable par les prochains jeux : lien en direct, postes et reprise, arbitre de la partie, écran de l'enseignant·e, échelle d'aide, répartition des morceaux, coffres chiffrés ; mode d'emploi : [commun/LISEZMOI.md](commun/LISEZMOI.md) |
| `commun/site/` | copie locale des feuilles du site (repli si le site ne répond pas) et copie minimale des styles des TD en ligne |
| `binaire/` | « Le Margouillat a parlé » ; `binaire/source/calculer.py` calcule toutes les valeurs et réponses |
| `tests/` | les parties jouées dans Chromium (3 groupes, 8 groupes avec pannes, sans réseau, coupures du lien en cours de partie), l'inventaire des phrases de chaque écran et des états où chacune est vraie, le jumeau du générateur et la règle R25 sur 1 500 codes |

**Essayer en local, en une commande** : `python3 lancer-en-local.py` à la racine, puis `http://localhost:8000/binaire/enseignant.html?demo` (et un onglet par groupe : `http://localhost:8000/binaire/?s=CODE&g=1&demo`).
**Les tests** : `python3 -I -B tests/test_parcours.py --site CHEMIN_DU_SITE` (Playwright et Chromium ; aucune requête ne sort). Réécrire `binaire/donnees.js` (`python3 -I binaire/source/calculer.py`) demande la bibliothèque `cryptography`.

## Activer la publication (GitHub Pages), une seule fois

La branche `main` est celle que publie un Gardien. Pour mettre le jeu en ligne :

1. Sur GitHub, ouvre le dépôt `babash/escape-nsi`, puis **Settings** (Paramètres) → **Pages**.
2. **Source** : « Deploy from a branch ». **Branch** : `main`, dossier `/ (root)`. **Save**.
3. Puis **Settings** → **General** → **Default branch** : le bouton aux deux flèches, choisis `main`, **Update**, et confirme.
4. Après une ou deux minutes, `https://babash.github.io/escape-nsi/` montre l'accueil « Escape NSI », avec « Le Margouillat a parlé » et le bouton « Préparer une partie » (le fichier `.nojekyll` est déjà là).

## Contact

Conçu par Babash - NSI Tani Malandi pour les classes de NSI de l'académie de Mayotte, développé avec l'aide de l'IA ([Claude Code](https://claude.com/claude-code)). Toutes les ressources sont sur le site [Ressources NSI et SNT](https://babash.github.io/Babash-NSI-SNT/).

## Licence

- **Le code** (les fichiers `.html`, `.css`, `.js` et `.py`, hors bibliothèques et polices) est sous licence [MIT](LICENSE).
- **Les contenus pédagogiques** (textes des jeux, énigmes, dessins, ce README et les LISEZMOI) sont sous licence [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr).
- **Les bibliothèques** de `commun/vendor/` (le client temps réel de [Supabase](https://supabase.com), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) de Kazuhiko Arase) : licence MIT, notices dans [commun/vendor/LICENCES-BIBLIOTHEQUES.txt](commun/vendor/LICENCES-BIBLIOTHEQUES.txt). « QR Code » est une marque déposée de DENSO WAVE.
- **Les polices** de `commun/site/fonts/` (Atkinson Hyperlegible, JetBrains Mono, Anton, VT323) : licence SIL OFL 1.1 ; « TD Symboles » : un sous-ensemble de DejaVu Sans (licence de DejaVu, `LICENCE-dejavu.txt`). Textes dans le même dossier, avec la copie de `assets/fonts/LISEZMOI.md` du site, que la feuille copiée cite.

Une fiction : ni bombe, ni saboteurs, ni informateur réels.
