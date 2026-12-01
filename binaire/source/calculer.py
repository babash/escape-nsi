#!/usr/bin/env python3
"""Escape game « Le Margouillat a parlé » : calcule TOUTES les valeurs du jeu.

Aucune valeur du jeu n'est écrite de tête : ce script les calcule, les vérifie
et écrit `../donnees.js` (données fixes et coffre chiffré). Il reproduit aussi,
à l'identique, le générateur des valeurs par groupe de `../jeu.js` : avec
`--code KTRB --groupes 8`, il imprime les réponses attendues de chaque groupe
(les tests comparent ce tableau à celui que calcule la page).

    python3 -I calculer.py                       # écrit ../donnees.js et vérifie tout
    python3 -I calculer.py --code KTRB --groupes 8 [--json]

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

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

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
    """Huit octets : pour chaque nombre, la partie entière (signée, complément à deux
    sur 8 bits), puis les six décimales, deux chiffres par octet."""
    octets = []
    for texte in position_arrondie():
        signe = -1 if texte.startswith('-') else 1
        entier, decim = texte.lstrip('-').split('.')
        entier = signe * int(entier)
        assert -128 <= entier <= 127
        octets.append(entier & 0xFF)                     # complément à deux sur 8 bits
        assert len(decim) == 6
        for k in range(0, 6, 2):
            paire = int(decim[k:k + 2])
            # une paire < 10 s'écrirait avec un zéro de tête : la règle « 2 chiffres par octet »
            # reste vraie, mais on le vérifie pour les essais à blanc
            octets.append(paire)
    return octets


def lire_position(octets):
    """L'inverse : ce que la classe doit reconstituer."""
    res = []
    for k in (0, 4):
        e = octets[k] - 256 if octets[k] >= 128 else octets[k]
        decim = ''.join(f'{o:02d}' for o in octets[k + 1:k + 4])
        res.append(f'{e}.{decim}')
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
MESSAGE = 'SIGNÉ, PUIS 2 CHIFFRES PAR OCTET'


def deluge():
    return [[f'{o:02X}' for o in c.encode('utf-8')] for c in MESSAGE]


# ── 4. Le coffre : ce que seule la bonne position ouvre ─────────────────────
def cle_position(lat, lon):
    return hashlib.sha256(f'escape-nsi|binaire|position|{lat}|{lon}'.encode()).digest()


def coffre():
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
# Les mains : jamais UN SEUL des quatre doigts longs levé (avec ou sans le pouce) : un doigt seul,
# quel qu'il soit, se lit comme un geste grossier (décision du 1/12). Le pouce seul est permis.
def main_permise(v):
    return bin(v >> 1).count('1') != 1


PERMIS = [v for v in range(32) if main_permise(v)]


def valeurs_classe(code, groupes):
    """Les valeurs qui dépendent de toute la classe : les nombres des mains (tous différents)."""
    r = hasard(graine(f'binaire|{code}|classe'))
    candidats = [v for v in PERMIS if v >= 6]              # au moins deux doigts longs, ou trois, ou quatre
    for i in range(len(candidats) - 1, 0, -1):             # mélange de Fisher-Yates
        j = int(r() * (i + 1))
        candidats[i], candidats[j] = candidats[j], candidats[i]
    return candidats[:groupes]


def valeurs_groupe(code, groupes, g):
    r = hasard(graine(f'binaire|{code}|{groupes}|{g}'))
    v = {}
    # le faux TD
    i = ent(r, 0, 2)
    gros, petit = PREFIXES[i]
    a = ent(r, 2, 64)
    v['td1'] = {'de': gros, 'vers': petit, 'a': a, 'reponse': a * 1000}
    b = ent(r, 3, 15)
    v['td2'] = {'b': b, 'reponse': b * 8}
    d = DEBITS[ent(r, 0, len(DEBITS) - 1)]
    t = ent(r, 3, 12)
    v['td3'] = {'debit': d, 'taille': d // 8 * t, 'reponse': t}
    # la couleur (des verts assez foncés : 3:1 au moins sur fond blanc)
    rouge, vert, bleu = ent(r, 0, 60), ent(r, 90, 140), ent(r, 20, 90)
    v['couleur'] = {'rgb': [rouge, vert, bleu], 'reponse': f'#{rouge:02X}{vert:02X}{bleu:02X}'}
    # les mains
    nombre = valeurs_classe(code, groupes)[g - 1]
    e1 = 1                                                 # la première photo : le pouce seul, légendé 1
    while True:
        e2 = ent(r, 3, 30)
        if e2 != nombre and e2 != e1 and main_permise(e2):
            break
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


def cle_finale(code, groupes):
    return sum(SALLE.encode('ascii')) + sum(valeurs_classe(code, groupes))


def tableau(code, groupes):
    _, lignes = fresque()
    car = deluge()
    pos = octets_position()
    res = {'code': code, 'groupes': groupes, 'groupes_detail': []}
    for g in range(1, groupes + 1):
        v = valeurs_groupe(code, groupes, g)
        v['fresque'] = {k: lignes[k] for k in repartir(16, groupes, g)}
        v['deluge'] = {k: MESSAGE[k] for k in repartir(len(car), groupes, g)}
        v['deluge_base'] = 'hexadécimal' if g % 2 else 'binaire'
        v['position'] = {k: (pos[k] - 256 if k in (0, 4) and pos[k] >= 128 else pos[k]) for k in repartir(8, groupes, g)}
        res['groupes_detail'].append(v)
    lat, lon = position_arrondie()
    res['position'] = [lat, lon]
    res['cle_finale'] = cle_finale(code, groupes)
    res['cle_finale_binaire'] = format(res['cle_finale'], 'b')
    return res


# ── 6. Écrire donnees.js et tout vérifier ──────────────────────────────────
def ecrire():
    grille, lignes = fresque()
    pos = octets_position()
    lat, lon = position_arrondie()
    # vérifications (ce que dit la note de conception, recalculé)
    assert (lat, lon) == ('-12.937576', '45.146853'), (lat, lon)
    assert [f'{o:02X}' for o in pos] == ['F4', '5D', '4B', '4C', '2D', '0E', '44', '35'], pos
    assert lire_position(pos) == [lat, lon]
    assert all(o >= 10 for k, o in enumerate(pos) if k not in (0, 4))
    assert [f'{o:02X}' for o in SALLE.encode('ascii')] == ['4D', '31']
    assert sum(SALLE.encode('ascii')) == 126
    car = deluge()
    assert ''.join(bytes(int(x, 16) for x in c).decode('utf-8') for c in car) == MESSAGE
    assert sum(len(c) for c in car) == len(MESSAGE.encode('utf-8')) == len(MESSAGE) + 1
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
    a = p.parse_args()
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
