#!/usr/bin/env python3
"""Escape NSI : l'inventaire des phrases que l'écran de l'enseignant·e et les postes peuvent afficher.

    python3 -I -B tests/inventaire_messages.py            vérifie que chaque phrase des fichiers est inventoriée
    python3 -I -B tests/inventaire_messages.py --lister   imprime les phrases trouvées
    python3 -I -B tests/inventaire_messages.py --ecrire   réécrit l'inventaire à partir des règles ci-dessous

Les phrases sont lues dans commun/enseignant.js, commun/poste.js, binaire/eleve.js et binaire/enseignant.html
(chaînes entre apostrophes droites, et textes du HTML). L'inventaire (tests/inventaire-messages.json) dit pour
chacune dans quels états elle peut s'afficher, si elle y est vraie, et dans quels états elle est interdite ;
tests/test_parcours.py (scénario E) vérifie, état par état, que l'écran ne contient aucune phrase interdite.
Code MIT, Babash - NSI Tani Malandi.
"""
import json
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
FICHIERS = ['commun/enseignant.js', 'commun/poste.js', 'binaire/eleve.js', 'binaire/enseignant.html']
INVENTAIRE = os.path.join(ICI, 'inventaire-messages.json')
ETATS = ['direct', 'sans', 'lien perdu', 'lien retrouvé', 'avant bascule', 'après bascule', 'groupe retiré',
         'validé à la main', 'repris ailleurs', 'partie finie', 'chrono à zéro']


def chaines_js(texte):
    """Les chaînes littérales d'un fichier JavaScript (apostrophes, guillemets, gabarits simples), sans les commentaires."""
    res, i, n, ligne = [], 0, len(texte), 1
    while i < n:
        c = texte[i]
        if c == '\n':
            ligne += 1; i += 1
        elif texte.startswith('//', i):
            j = texte.find('\n', i); i = n if j < 0 else j
        elif texte.startswith('/*', i):
            j = texte.find('*/', i + 2); ligne += texte[i:j].count('\n'); i = n if j < 0 else j + 2
        elif c in '\'"`':
            j, buf = i + 1, []
            while j < n and texte[j] != c:
                if texte[j] == '\\':
                    buf.append(texte[j:j + 2]); j += 2
                else:
                    buf.append(texte[j]); j += 1
            res.append((ligne, ''.join(buf)))
            ligne += texte[i:j].count('\n'); i = j + 1
        elif c == '/' and re.match(r'[=(,:!&|?{};\s]', texte[i - 1] if i else ' ') and not texte.startswith('/ ', i):
            # une expression régulière littérale : on la saute
            m = re.match(r'/(?:\\.|\[(?:\\.|[^\]])*\]|[^/\\\n])+/[a-z]*', texte[i:])
            i += len(m.group(0)) if m else 1
        else:
            i += 1
    return res


def est_phrase(c):
    """Du français affichable : au moins un mot de 3 lettres et une espace ou une ponctuation, pas un nom de classe."""
    t = c.strip()
    if not re.search(r'[a-zàâçéèêëîïôûùœ]{3,}', t, re.I) or re.fullmatch(r'[\w.#:\-\[\]=()*>~ ]+', t) and not re.search(r'\s[a-zàâçéèêëîïôûù]{3,}\s', t):
        return False
    if re.match(r'^(ap|ex|td)-|^(escape|binaire)[-:|]|^https?:|^[a-z]+\(|querySelector|^input\[|^#', t):
        return False
    return bool(re.search(r'[ :.,?!’]', t)) and not re.fullmatch(r'[\w-]+(\s[\w-]+)*', t) or len(t.split()) >= 3


def phrases():
    vues = []
    for f in FICHIERS:
        texte = open(os.path.join(RACINE, f), encoding='utf-8').read()
        if f.endswith('.html'):
            corps = re.sub(r'<script.*?</script>|<style.*?</style>|<!--.*?-->', '', texte, flags=re.S)
            cands = [(texte[:texte.find(m)].count('\n') + 1 if m in texte else 0, m) for m in re.findall(r'>([^<>]*[a-zé][^<>]*)<', corps)]
            cands = [(n, re.sub(r'\s+', ' ', m).strip()) for n, m in cands]
            cands = [(n, m) for n, m in cands if len(m.split()) >= 2]
        else:
            cands = [(n, m) for n, m in chaines_js(texte) if est_phrase(m)]
        for n, m in cands:
            vues.append({'fichier': f, 'ligne': n, 'texte': m.strip()})
    return vues


# Les phrases qui dépendent de l'état : (morceau du texte, où elle peut s'afficher, où elle serait fausse, pourquoi elle est vraie).
# Toute autre phrase est un texte de l'énigme ou de la préparation : vraie dans tous les états où son écran s'affiche.
NR = ['sans', 'lien perdu']          # écran de l'enseignant·e non relié aux postes ; poste sans lien
REGLES = [
    ('(visible sur les postes)', ['direct', 'après bascule'], NR, 'dite seulement si cet écran est relié et la bascule faite'),
    ('n’apparaît sur les postes qu’à la bascule', ['direct', 'avant bascule'], NR, 'relié, avant la bascule'),
    ('sur cet écran seulement', NR, ['direct'], 'non relié : les postes affichent « Temps : écran de l’enseignant·e »'),
    ('Déclencher la bascule maintenant', ['direct', 'avant bascule'], NR + ['partie finie'], 'seulement si le message atteint les postes'),
    ('· bascule faite', ['direct', 'après bascule'], NR, 'relié : la bascule est diffusée aux postes'),
    ('la bascule a lieu quand tous ont fini le TD', ['direct', 'avant bascule'], NR, 'relié : l’écran déclenche la bascule'),
    ('Le chrono de cet écran part tout de suite', NR, ['direct'], 'non relié : les postes basculent seuls'),
    ('Cet écran n’atteint pas les postes', NR, ['direct'], 'non relié'),
    ('cet écran ne le voit pas', NR, ['direct'], 'non relié : ni reçu ni présence pour ce verrou'),
    ('l’a ouvert', ['direct'], NR, 'relié : l’avancement vient de la présence des postes'),
    ('l’ont ouvert', ['direct'], NR, 'relié'),
    ('l’a fini', ['direct'], NR, 'relié'), ('l’ont fini', ['direct'], NR, 'relié'),
    ('faux départ fini', ['direct'], NR, 'relié'), ('· cherche', ['direct'], NR, 'relié'),
    ('Faux départ en cours', ['direct', 'avant bascule'], NR, 'relié, avant la bascule'),
    ('reçus et validations', NR, ['direct'], 'non relié : compté d’après les reçus tapés et les validations'),
    ('dernier reçu ou validation', NR, ['direct'], 'non relié'), ('aucun reçu', NR, ['direct'], 'non relié'),
    ('En direct : les postes se relient', ['direct'], NR, 'le lien tient'),
    ('Pas de lien en direct', ['lien perdu'], ['direct', 'sans'], 'le lien est perdu ou jamais établi'),
    ('Sans réseau entre les postes : tu valides', ['sans'], ['direct', 'lien perdu'], 'réglage de la partie'),
    ('Connexion au lien en direct', ['direct'], ['sans'], 'pendant la connexion'),
    ('Sans lien, les postes ne le savent pas', NR + ['partie finie'], ['direct'], 'non relié, partie finie'),
    ('Mode démo', ['démo'], ['direct', 'sans', 'lien perdu'], 'mode démo seulement'),
    ('Prolongation : rien n’explose', ['chrono à zéro'], ['partie finie'], 'chrono à zéro, partie en cours'),
    ('Partie finie : le chrono', ['partie finie'], [], 'partie finie'),
    ('La partie est finie : le chrono est arrêté', ['partie finie'], [], 'partie finie'),
    ('Pour un poste relié à cet écran', ['direct', 'démo'], ['sans'], 'codes tirés du secret de l’écran'),
    ('Sans réseau, un poste ne reçoit rien : ces codes', ['sans'], ['direct'], 'codes calculés à partir du code de partie'),
    ('Temps : écran de l’enseignant·e', NR, ['direct'], 'poste sans lien'),
    ('Compte à rebours : ', ['direct'], NR, 'poste relié : temps reçu de l’écran'),
    ('En direct avec l’écran de ton enseignant·e', ['direct'], NR, 'poste relié'),
    ('Partie sans réseau entre les postes : ton enseignant·e', ['sans'], ['direct', 'lien perdu'], 'réglage sans réseau'),
    ('Pas de lien avec l’écran de ton enseignant·e', ['lien perdu'], ['direct', 'sans'], 'lien perdu'),
    ('L’écran de ton enseignant·e a compté ton morceau', ['direct'], NR + ['validé à la main', 'repris ailleurs'], 'relié, et l’état reçu le dit'),
    ('Ton morceau part vers l’écran', ['direct'], NR + ['validé à la main', 'repris ailleurs'], 'relié, pas encore compté'),
    ('Sans réseau : ton morceau n’est compté', NR, ['direct'], 'sans lien : compté par le reçu'),
    ('Montre ce reçu à ton enseignant·e', NR, ['direct'], 'sans lien'),
    ('Ont déjà rendu leur morceau', ['direct'], NR, 'relié : l’état de la classe le dit'),
    ('A déjà rendu son morceau', ['direct'], NR, 'relié'),
    ('N’ont pas encore', ['direct'], NR, 'relié'), ('Doivent encore entrer la clé', ['direct'], NR, 'relié'),
    ('Ton morceau est juste.', ['direct', 'sans', 'lien perdu'], ['validé à la main', 'repris ailleurs'], 'seulement si ce poste a trouvé le morceau'),
    ('Le morceau de ton groupe est compté par l’écran', ['validé à la main', 'repris ailleurs'], [], 'le morceau n’a pas été trouvé sur ce poste'),
    ('<b>Ta clé est la bonne.</b>', ['direct', 'sans', 'lien perdu'], ['validé à la main', 'repris ailleurs'], 'seulement si la clé a été entrée sur ce poste'),
    ('compte le boîtier comme réussi', ['validé à la main', 'repris ailleurs'], [], 'la clé n’a pas été entrée sur ce poste'),
    ('Le compte à rebours s’est arrêté', ['partie finie'], [], 'la partie est finie (dit par l’écran, ou par le code « La fin »)'),
    ('ton enseignant·e lance la suite', ['direct', 'avant bascule'], NR, 'relié : l’écran déclenche la bascule'),
    ('la suite arrive', NR, ['direct'], 'sans lien : le poste bascule seul'),
    ('a lancé ce TD en direct', ['direct'], ['sans'], 'partie en direct'),
    ('a retiré ton groupe', ['groupe retiré'], [], 'retiré par l’écran'),
    ('comme ouvert', ['validé à la main', 'repris ailleurs'], [], 'l’écran compte le verrou'),
    ('Ce code sert quand ton groupe a la clé', ['sans'], [], 'code « La fin » tapé trop tôt'),
]
ECRAN = {'commun/enseignant.js': 'enseignant·e', 'binaire/enseignant.html': 'enseignant·e', 'commun/poste.js': 'poste', 'binaire/eleve.js': 'poste'}


def annoter(v):
    for morceau, etats, interdite, pourquoi in REGLES:
        if morceau in v['texte']:
            return dict(v, ecran=ECRAN[v['fichier']], depend_de_l_etat=True, morceau=morceau, etats=etats, interdite=interdite, vraie=pourquoi)
    return dict(v, ecran=ECRAN[v['fichier']], depend_de_l_etat=False, etats=['tous ceux où son écran s’affiche'], interdite=[],
                vraie='texte de l’énigme, de la préparation ou du décor : ne dit rien de l’état de la partie')


def cle(t):
    return re.sub(r'\s+', ' ', t)[:70]


def main():
    vues = phrases()
    if '--lister' in sys.argv:
        for v in vues:
            print(f"{v['fichier']}:{v['ligne']}  {v['texte'][:150]}")
        print(len(vues), 'phrases')
        return 0
    if '--ecrire' in sys.argv:
        inv = {'etats': ETATS + ['démo'], 'regles': [{'morceau': m, 'etats': e, 'interdite': i, 'vraie': p} for m, e, i, p in REGLES],
               'phrases': [annoter(v) for v in vues]}
        json.dump(inv, open(INVENTAIRE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        d = sum(1 for p in inv['phrases'] if p['depend_de_l_etat'])
        print(f"{len(vues)} phrases inventoriées, dont {d} qui dépendent de l'état")
        return 0
    inv = json.load(open(INVENTAIRE, encoding='utf-8'))
    connues = {cle(p['texte']) for p in inv['phrases']}
    manquantes = [v for v in vues if cle(v['texte']) not in connues]
    for v in manquantes:
        print(f"non inventoriée : {v['fichier']}:{v['ligne']}  {v['texte'][:120]}")
    print(f"{len(vues)} phrases lues, {len(inv['phrases'])} inventoriées, {len(manquantes)} manquantes")
    return 1 if manquantes else 0


if __name__ == '__main__':
    sys.exit(main())
