#!/usr/bin/env python3
"""Escape game « Le Margouillat a parlé » : calcule TOUTES les valeurs du jeu.

Aucune valeur du jeu n'est écrite de tête : ce script les calcule, les vérifie
et écrit `../donnees.js` (données fixes et coffre chiffré). Il reproduit aussi,
à l'identique, le générateur des valeurs par groupe de `../jeu.js` : avec
`--code KTRB --groupes 8`, il imprime les réponses attendues de chaque groupe
(les tests comparent ce tableau à celui que calcule la page).

    python3 -I calculer.py                       # écrit ../donnees.js et vérifie tout
    python3 -I calculer.py --code KTRB --groupes 8 [--json]
    python3 -I calculer.py --r25 2000            # règle R25 sur 2 000 codes et 3 à 16 groupes

Dépendance : écrire donnees.js chiffre le coffre (AES-GCM), ce que la bibliothèque standard ne sait pas
faire : il faut la bibliothèque « cryptography » (pip install cryptography). Les autres usages
(--code, --r25, les tests) n'en ont pas besoin.

Auteur : Babash - NSI Tani Malandi. Code sous licence MIT.
Le dépôt est public : ce fichier contient les réponses fixes du jeu en clair
(la salle, la position). C'est voulu (rien n'est calculé de tête) et dit dans
le LISEZMOI : la page, elle, ne les contient pas en clair.
"""
import argparse
import base64
import hashlib
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, '..', 'donnees.js')
M32 = 0xFFFFFFFF

# ── 1. La salle et sa position (données par l'enseignant, 1/12) ──────────────
SALLE = 'M1'
LAT_BRUTE = -12.937576405523924
LON_BRUTE = 45.14685301606776
DECIMALES = 6


def position_arrondie():
    lat = round(LAT_BRUTE, DECIMALES)
    lon = round(LON_BRUTE, DECIMALES)
    return f'{lat:.{DECIMALES}f}', f'{lon:.{DECIMALES}f}'


def octets_position():
    """Huit octets signés (complément à deux sur 8 bits) : pour chaque nombre, les degrés, puis les six
    décimales, deux chiffres par octet. Toutes les parties d'un nombre négatif sont négatives :
    −12,937576 = −12 − 0,93 − 0,0075 − 0,000076 → −12, −93, −75, −76."""
    octets = []
    for texte in position_arrondie():
        signe = -1 if texte.startswith('-') else 1
        entier, decim = texte.lstrip('-').split('.')
        assert len(decim) == 6
        parts = [int(entier)] + [int(decim[k:k + 2]) for k in range(0, 6, 2)]
        for v in parts:
            v *= signe
            assert -128 <= v <= 127
            octets.append(v & 0xFF)                      # complément à deux sur 8 bits
    return octets


def signe8(o):
    return o - 256 if o >= 128 else o


def lire_position(octets):
    """L'inverse : ce que la classe doit reconstituer."""
    res = []
    for k in (0, 4):
        v = [signe8(o) for o in octets[k:k + 4]]
        negatif = v[0] < 0
        assert all((x < 0) == negatif or x == 0 for x in v)
        decim = ''.join(f'{abs(x):02d}' for x in v[1:])
        res.append(('-' if negatif else '') + f'{abs(v[0])}.{decim}')
    return res


# ── 2. La fresque : 16 × 16 pixels, une ligne = 16 bits = 4 chiffres hexadécimaux ─
GLYPHES = {
    '4': ['1.1', '1.1', '111', '..1', '..1'],
    '1': ['.1', '11', '.1', '.1', '.1'],
    '2': ['11.', '..1', '.1.', '1..', '111'],
    '=': ['...', '111', '...', '111', '...'],
    'A': ['.1.', '1.1', '111', '1.1', '1.1'],
    'B': ['11.', '1.1', '11.', '1.1', '11.'],
}


def texte_pixels(texte, gauche, grille, haut):
    x = gauche
    for c in texte:
        g = GLYPHES[c]
        for dy, ligne in enumerate(g):
            for dx, p in enumerate(ligne):
                if p == '1':
                    grille[haut + dy][x + dx] = 1
        x += len(g[0]) + 1


def fresque():
    grille = [[0] * 16 for _ in range(16)]
    grille[0] = [1] * 16                                   # cadre haut
    grille[15] = [1] * 16                                  # cadre bas
    for y in (1, 14):
        grille[y][0] = grille[y][15] = 1                   # coins du cadre
    texte_pixels('41=A', 1, grille, 2)                     # largeur 3+1+2+1+3+1+3 = 14
    texte_pixels('42=B', 0, grille, 9)                     # largeur 15
    lignes = []
    for ligne in grille:
        bits = ''.join(str(b) for b in ligne)
        lignes.append(f'{int(bits, 2):04X}')
    return grille, lignes


# ── 3. Le déluge : le message, un caractère par case (UTF-8) ─────────────────
MESSAGE = 'SIGNÉS : DEGRÉS, PUIS 2 DÉCIMALES PAR OCTET'


def deluge():
    return [[f'{o:02X}' for o in c.encode('utf-8')] for c in MESSAGE]


# ── 4. Le coffre : ce que seule la bonne position ouvre ─────────────────────
def cle_position(lat, lon):
    return hashlib.sha256(f'escape-nsi|binaire|position|{lat}|{lon}'.encode()).digest()


def coffre():
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM   # pip install cryptography
    lat, lon = position_arrondie()
    contenu = json.dumps({'salle': SALLE, 'lat': lat, 'lon': lon}, ensure_ascii=False, separators=(',', ':')).encode()
    cle = cle_position(lat, lon)
    iv = hashlib.sha256(b'iv|' + cle).digest()[:12]
    chiffre = AESGCM(cle).encrypt(iv, contenu, None)
    # vérification : on rouvre le coffre
    assert json.loads(AESGCM(cle).decrypt(iv, chiffre, None))['salle'] == SALLE
    return {'iv': base64.b64encode(iv).decode(), 'donnees': base64.b64encode(chiffre).decode()}


# ── 5. Le générateur par groupe (jumeau exact de jeu.js) ─────────────────────
def graine(texte):
    h = 0x811c9dc5
    for c in texte:
        h ^= ord(c)
        h = (h * 0x01000193) & M32
    return h


def imul(a, b):
    return (a * b) & M32


def hasard(g):
    etat = [g & M32]

    def suivant():
        etat[0] = (etat[0] + 0x6D2B79F5) & M32
        t = etat[0]
        t = imul(t ^ (t >> 15), t | 1)
        t = t ^ ((t + imul(t ^ (t >> 7), t | 61)) & M32)
        return ((t ^ (t >> 14)) & M32) / 4294967296
    return suivant


def ent(r, lo, hi):
    return lo + int(r() * (hi - lo + 1))


PREFIXES = [('Go', 'Mo'), ('Mo', 'ko'), ('To', 'Go')]
DEBITS = [8, 16, 24, 32, 40]
BASES_GARDE = ['hexadécimal', 'binaire', 'décimal']
MAIN_EXEMPLE = 13            # l'exemple de l'indice 3 des mains (et le D de la fresque) : jamais une réponse (R25)


# Les mains : jamais UN SEUL des quatre doigts longs levé (avec ou sans le pouce), ni le majeur levé entre
# l'index et l'annulaire baissés (décisions du 1/12). Bits : pouce 1, index 2, majeur 4, annulaire 8, auriculaire 16.
def main_permise(v):
    majeur_seul = (v >> 2) & 1 and not (v >> 1) & 1 and not (v >> 3) & 1
    return bin(v >> 1).count('1') != 1 and not majeur_seul


PERMIS = [v for v in range(32) if main_permise(v)]


# R25 entre verrous (jumeau de jeu.js) : voir J.NOMBRES_EXEMPLES, J.NOMBRES_FIXES, la main réservée
NOMBRES_EXEMPLES = [1, 2, 13, 16, 20, 42, 55, 66, 124]
MAINS = [k for k in range(6, 32) if main_permise(k)]


OCTETS_EXEMPLES = [0x6F, 0x6B, 0x21, 0x4B, 0x4A, 0x3B]    # S9 : les octets hexadécimaux des exemples


def plage(a, b):
    return [k for k in range(a, b + 1) if k not in MAINS and k not in NOMBRES_EXEMPLES and k not in OCTETS_EXEMPLES]


ROUGES, VERTS, BLEUS = plage(0, 60), plage(90, 140), plage(20, 90)
NOMBRES_FIXES = [-12, -93, -75, -76, 45, 14, 68, 53, 244, 163, 181, 180, 77, 49, 126]


def melange_mains(code):
    r = hasard(graine(f'binaire|{code}|classe'))
    c = [k for k in MAINS if k != MAIN_EXEMPLE]
    for i in range(len(c) - 1, 0, -1):                     # mélange de Fisher-Yates
        j = int(r() * (i + 1))
        c[i], c[j] = c[j], c[i]
    reserve = next(k for k in c if 15 <= k <= 30 and k != 24)
    return reserve, [k for k in c if k != reserve]


def valeurs_classe(code, groupes):
    """Les nombres des mains : tous différents dans la classe, ni l'exemple ni la main réservée."""
    return melange_mains(code)[1][:groupes]


def base(code, groupes, g):
    r = hasard(graine(f'binaire|{code}|{groupes}|{g}'))
    v = {}
    i = ent(r, 0, 2)
    gros, petit = PREFIXES[i]
    a = ent(r, 2, 64)
    v['td1'] = {'de': gros, 'vers': petit, 'a': a, 'reponse': a * 1000}
    b = ent(r, 3, 15)
    v['td2'] = {'b': b, 'reponse': b * 8}
    d = DEBITS[ent(r, 0, len(DEBITS) - 1)]
    t = ent(r, 3, 12)
    v['td3'] = {'debit': d, 'taille': d // 8 * t, 'reponse': t}
    rouge, vert, bleu = ROUGES[ent(r, 0, len(ROUGES) - 1)], VERTS[ent(r, 0, len(VERTS) - 1)], BLEUS[ent(r, 0, len(BLEUS) - 1)]
    v['couleur'] = {'rgb': [rouge, vert, bleu], 'reponse': f'#{rouge:02X}{vert:02X}{bleu:02X}'}
    return r, v


def nombres_partie(code, groupes):
    """Toutes les réponses numériques de la partie, à tous les verrous."""
    gardes = valeurs_classe(code, groupes)
    n = set(NOMBRES_FIXES) | set(gardes) | {126 + sum(gardes)}
    for g in range(1, groupes + 1):
        _, v = base(code, groupes, g)
        n |= {v['td1']['reponse'], v['td2']['reponse'], v['td3']['reponse'], *v['couleur']['rgb']}
    return n


COULEURS_EXEMPLE = [(250, 160, 13), (245, 170, 13), (235, 165, 13)]
NEGATIFS_EXEMPLE = [-5, -3, -6]


def exemples_partie(code, groupes):
    n = nombres_partie(code, groupes)
    return {'couleur': next(c for c in COULEURS_EXEMPLE if not any(x in n for x in c)),
            'negatif': next(x for x in NEGATIFS_EXEMPLE if x not in n and x + 256 not in n)}


def valeurs_groupe(code, groupes, g):
    r, v = base(code, groupes, g)
    nombres = nombres_partie(code, groupes)
    reponses = valeurs_classe(code, groupes)
    nombre = reponses[g - 1]
    e1 = 1                                                 # la première photo : le pouce seul, légendé 1
    libres = [k for k in MAINS if k <= 30 and k != MAIN_EXEMPLE and k not in nombres]
    e2 = libres[int(r() * len(libres))]
    v['mains'] = {'exemples': [e1, e2], 'reponse': nombre, 'manche': ent(r, 0, 2), 'angle': ent(r, -8, 8)}
    v['garde'] = {'nombre': nombre, 'base': BASES_GARDE[(g - 1) % 3]}
    return v


def repartir(n, groupes, g):
    """Les morceaux du groupe g : des paquets qui se suivent ; s'il y a plus de groupes
    que de morceaux, des groupes ont le même morceau (une sécurité)."""
    if groupes >= n:
        return [(g - 1) % n]
    debut = (g - 1) * n // groupes
    fin = g * n // groupes
    return list(range(debut, fin))


def tour(code, groupes, s):
    return int(hasard(graine(f'binaire|{code}|{groupes}|tour|{s}'))() * groupes)


ACCENTS = [k for k, c in enumerate(MESSAGE) if len(c.encode('utf-8')) > 1]
MORCEAUX = {3: 16, 4: len(MESSAGE), 5: 4}


def repartition(s, code, groupes, g):
    """Jumeau de J.repartition : paquets qui se suivent, tournés d'un cran tiré du code de partie ;
    au déluge, le caractère accentué le plus proche s'ajoute à un paquet qui n'en a pas."""
    v = (g - 1 + tour(code, groupes, s)) % groupes + 1
    base = repartir(MORCEAUX[s], groupes, v)
    if s != 4 or any(k in ACCENTS for k in base):
        return base
    lo, hi = base[0], base[-1]
    mieux, dist = ACCENTS[0], None
    for k in ACCENTS:
        d = lo - k if k < lo else k - hi
        if dist is None or d < dist:
            mieux, dist = k, d
    return sorted(base + [mieux])


def cle_finale(code, groupes):
    return sum(SALLE.encode('ascii')) + sum(valeurs_classe(code, groupes))


def tableau(code, groupes):
    _, lignes = fresque()
    car = deluge()
    pos = octets_position()
    res = {'code': code, 'groupes': groupes, 'groupes_detail': []}
    for g in range(1, groupes + 1):
        v = valeurs_groupe(code, groupes, g)
        v['fresque'] = {k: lignes[k] for k in repartition(3, code, groupes, g)}
        v['deluge'] = {k: MESSAGE[k] for k in repartition(4, code, groupes, g)}
        v['deluge_base'] = 'hexadécimal' if g % 2 else 'binaire'
        v['position'] = {k: signe8(pos[k]) for p in repartition(5, code, groupes, g) for k in (p, p + 4)}
        res['groupes_detail'].append(v)
    lat, lon = position_arrondie()
    res['position'] = [lat, lon]
    res['cle_finale'] = cle_finale(code, groupes)
    res['cle_finale_binaire'] = format(res['cle_finale'], 'b')
    return res


# ── 6. Les exemples des indices, et la règle R25 ─────────────────────────────
# Chaque valeur montrée en exemple (indice, coup de pouce, retour, légende) est écrite ici, telle que les
# pages la montrent (eleve.js ; les tests vérifient que les indices affichés la contiennent). Règle R25 :
# aucune n'est la réponse d'un groupe de la partie, ni une étape de son calcul.
EXEMPLES = {
    'td1': {'a': 1.5, 'reponse': 1500},                 # 1,5 To = 1 500 Go
    'td2': {'b': 2, 'reponse': 16},                     # 2 Mo = 16 Mbit
    'td3': {'taille': 2.5, 'debit': 20, 'mbit': 20, 'reponse': 1},   # 2,5 Mo à 20 Mbit/s : 20 Mbit, 1 s
    'couleur': {'rgb': (250, 160, 13), 'reponse': '#FAA00D'},
    'mains': MAIN_EXEMPLE,                              # 01101 = 8 + 4 + 1 = 13
    'fresque_chiffre': 'D',                             # D = 13 = 8 + 4 + 1 → 1101
    'fresque_ligne': '9D3B',
    'deluge_ascii': 'ok!',                              # 6F 6B 21
    'deluge_utf8': 'œ',                                 # C5 93 (pas C3 : c'est l'octet de tête de « É »)
    'casse': 'Kk',                                      # 4B donne K, 6B donne k
    'position_octets': (-5, 42),                        # 11111011 → −5 ; 00101010 → 42
    'position_assemblage': ((-17, -21, -36, -99), '-17.213699'),
    'boitier': {'salle': 'B7', 'gardes': (2, 1), 'cle': 66 + 55 + 2 + 1},
}
# tous les nombres que les exemples montrent (les constantes de la règle à part : 8 bits, 1 000, 1 024, 256, les poids)
NOMBRES_MONTRES = {1.5, 1500, 2, 16, 2.5, 20, 1, 13, 42, -17, -21, -36, -99, 66, 55, 124}   # + les deux exemples choisis par partie


def verifier_r25(code, groupes):
    """Les fautes à la règle R25 pour une partie (liste vide : rien à redire)."""
    t = tableau(code, groupes)
    # entre verrous : aucun nombre d'exemple ni aucune légende n'est une réponse numérique de la partie, à aucun verrou
    tous = nombres_partie(code, groupes)
    ex = exemples_partie(code, groupes)
    montres = NOMBRES_MONTRES | set(ex['couleur']) | {ex['negatif'], ex['negatif'] + 256}
    entre = [f'exemple {x}' for x in montres if x in tous]
    entre += [f'couleur {c} = octet d\'exemple' for v in t['groupes_detail'] for c in v['couleur']['rgb'] if c in OCTETS_EXEMPLES]
    entre += [f'légende {v["mains"]["exemples"][1]} (groupe {g})' for g, v in enumerate(t['groupes_detail'], 1) if v['mains']['exemples'][1] in tous or v['mains']['exemples'][0] in tous]
    X, fautes = EXEMPLES, []
    D = t['groupes_detail']
    rep = {
        'td1': {v['td1']['reponse'] for v in D}, 'td2': {v['td2']['reponse'] for v in D},
        'td3': {v['td3']['reponse'] for v in D}, 'td3mbit': {v['td3']['taille'] * 8 for v in D},
        'td2b': {v['td2']['b'] for v in D}, 'td3taille': {v['td3']['taille'] for v in D}, 'td1a': {v['td1']['a'] for v in D},
        'couleur': {v['couleur']['reponse'] for v in D},
        'mains': {v['mains']['reponse'] for v in D},
    }
    composantes = [set(), set(), set()]
    for v in D:
        for i in range(3):
            composantes[i].add(v['couleur']['rgb'][i])
    toutes_td = rep['td1'] | rep['td2'] | rep['td3']
    if X['td1']['reponse'] in toutes_td or X['td1']['a'] in rep['td1a']:
        fautes.append('td1')
    if X['td2']['reponse'] in toutes_td or X['td2']['b'] in rep['td2b']:
        fautes.append('td2')
    if X['td3']['reponse'] in toutes_td or X['td3']['mbit'] in rep['td3mbit'] | rep['td2'] or X['td3']['taille'] in rep['td3taille']:
        fautes.append('td3')
    if X['couleur']['reponse'] in rep['couleur'] or any(X['couleur']['rgb'][i] in composantes[i] for i in range(3)):
        fautes.append('couleur')
    if X['mains'] in rep['mains']:
        fautes.append('mains (indice 3)')
    for g, v in enumerate(D, 1):
        e1, e2 = v['mains']['exemples']
        if e1 in rep['mains'] or e2 in rep['mains'] or not main_permise(e2) or not main_permise(v['mains']['reponse']):
            fautes.append(f'mains (légendes, groupe {g})')
    _, lignes = fresque()
    if X['fresque_ligne'] in lignes or any(c in ''.join(lignes) for c in X['fresque_chiffre'] + X['fresque_ligne']):
        fautes.append('fresque')
    for c in X['deluge_ascii'] + X['deluge_utf8'] + X['casse'] + X['boitier']['salle']:
        if c in MESSAGE or c in SALLE:
            fautes.append(f'déluge ou boîtier : « {c} » est dans le message ou la salle')
    octets = {signe8(o) for o in octets_position()}
    if octets & set(X['position_octets']) or octets & set(X['position_assemblage'][0]) or X['position_assemblage'][1] in t['position']:
        fautes.append('position')
    if set(X['boitier']['gardes']) & rep['mains'] or X['boitier']['cle'] == t['cle_finale']:
        fautes.append('boîtier')
    # I5 : chaque groupe décode au moins un caractère accentué et un octet négatif ; tout morceau a un groupe
    for g, v in enumerate(D, 1):
        if not any(len(c.encode('utf-8')) > 1 for c in v['deluge'].values()):
            fautes.append(f'I5 UTF-8, groupe {g}')
        if not any(x < 0 for x in v['position'].values()):
            fautes.append(f'I5 complément à deux, groupe {g}')
    for s, n in MORCEAUX.items():
        tenus = set()
        for g in range(1, groupes + 1):
            tenus |= set(repartition(s, code, groupes, g))
        if tenus != set(range(n)):
            fautes.append(f'morceaux sans groupe, étape {s}')
    return fautes + entre


def campagne_r25(n, graine_essai=0):
    import random
    alea = random.Random(graine_essai)
    lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
    fautes, parties = [], 0
    porteur_degres = {G: [0] * G for G in range(3, 17)}
    for _ in range(n):
        code = ''.join(alea.choice(lettres) for _ in range(4))
        for G in range(3, 17):
            parties += 1
            f = verifier_r25(code, G)
            if f:
                fautes.append((code, G, f))
            for g in range(1, G + 1):
                if 0 in repartition(5, code, G, g):
                    porteur_degres[G][g - 1] += 1
    return parties, fautes, porteur_degres


# ── 7. Écrire donnees.js et tout vérifier ──────────────────────────────────
def ecrire():
    grille, lignes = fresque()
    pos = octets_position()
    lat, lon = position_arrondie()
    # vérifications (ce que dit la note de conception, recalculé)
    assert (lat, lon) == ('-12.937576', '45.146853'), (lat, lon)
    assert [f'{o:02X}' for o in pos] == ['F4', 'A3', 'B5', 'B4', '2D', '0E', '44', '35'], pos
    assert [signe8(o) for o in pos] == [-12, -93, -75, -76, 45, 14, 68, 53]
    assert lire_position(pos) == [lat, lon]
    assert all(abs(signe8(o)) >= 10 for k, o in enumerate(pos) if k not in (0, 4))   # deux chiffres, sans zéro de tête
    assert [f'{o:02X}' for o in SALLE.encode('ascii')] == ['4D', '31']
    assert sum(SALLE.encode('ascii')) == 126
    car = deluge()
    assert ''.join(bytes(int(x, 16) for x in c).decode('utf-8') for c in car) == MESSAGE
    assert sum(len(c) for c in car) == len(MESSAGE.encode('utf-8')) == len(MESSAGE) + len(ACCENTS)
    assert len(ACCENTS) == 3
    assert all(len(ligne) == 16 for ligne in grille) and len(lignes) == 16
    donnees = {
        'version': 1,
        'fresque': lignes,
        'deluge': car,
        'position': [f'{o:02X}' for o in pos],
        'coffre': coffre(),
    }
    texte = ('/* Escape game « Le Margouillat a parlé » : données fixes, ÉCRITES PAR source/calculer.py\n'
             '   (ne pas modifier à la main). Code MIT, Babash - NSI Tani Malandi. */\n'
             'window.ESCAPE_BINAIRE_DONNEES = ' + json.dumps(donnees, ensure_ascii=True, indent=1) + ';\n')
    with open(SORTIE, 'w', encoding='utf-8') as f:
        f.write(texte)
    print('donnees.js écrit :', os.path.relpath(SORTIE))
    print('Position :', lat, lon, '; octets :', ' '.join(donnees['position']))
    print('Salle :', SALLE, '=', ' '.join(f'{o:02X}' for o in SALLE.encode('ascii')), '; somme 126')
    print('Fresque :', ' '.join(lignes))
    print('Déluge :', len(car), 'caractères,', sum(len(c) for c in car), 'octets')
    for ligne in grille:
        print('   ' + ''.join('#' if b else '.' for b in ligne))


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--code')
    p.add_argument('--groupes', type=int)
    p.add_argument('--json', action='store_true')
    p.add_argument('--r25', type=int, metavar='N')
    a = p.parse_args()
    if a.r25:
        parties, fautes, porteurs = campagne_r25(a.r25)
        print(f'Règle R25 (et I5) : {parties} parties ({a.r25} codes, 3 à 16 groupes) ; fautes : {len(fautes)}')
        for f in fautes[:20]:
            print('  ', f)
        p8 = porteurs[8]
        print('Qui a les degrés de la latitude (−12), à 8 groupes, groupe 1 à 8 :', p8)
        return 1 if fautes else 0
    if a.code:
        t = tableau(a.code, a.groupes)
        if a.json:
            print(json.dumps(t, ensure_ascii=False))
        else:
            for g, v in enumerate(t['groupes_detail'], 1):
                print(f"Groupe {g} : TD {v['td1']['reponse']} · {v['td2']['reponse']} · {v['td3']['reponse']} ; "
                      f"couleur {v['couleur']['reponse']} ; mains {v['mains']['reponse']} (gardé en {v['garde']['base']}) ; "
                      f"fresque {v['fresque']} ; déluge {v['deluge']} ; position {v['position']}")
            print('Position :', *t['position'], '; clé finale :', t['cle_finale'], '=', t['cle_finale_binaire'])
        return
    ecrire()


if __name__ == '__main__':
    sys.exit(main())
