#!/usr/bin/env python3
"""Escape NSI : parties complètes, jouées dans Chromium (Playwright), sans aucune requête vers l'extérieur.

Chaque poste (et l'écran de l'enseignant·e) est un contexte de navigateur à part : sa propre mémoire,
comme un ordinateur de la salle. Le lien en direct passe par un faux client temps réel
(tests/faux-temps-reel-relais.js) : ce script joue le serveur et relaie diffusion et présence.

    python3 -I -B tests/test_parcours.py [--captures DOSSIER] [--site DOSSIER_DU_SITE] [--seul J|A|B|C] [--codes N]

--site : la copie du dépôt du site (babash/Babash-NSI-SNT) ; ses assets servent alors à la place de
https://babash.github.io/Babash-NSI-SNT/ (sinon ces adresses échouent, et la copie locale prend le relais).
Scénarios : J, le générateur de la page = calculer.py (jumeaux), et la règle R25 sur de nombreux codes ;
A, 3 groupes, erreurs typiques, indices (un par essai faux), console vide de secrets ; B, 8 groupes,
validations à la main et leurs messages (R26), rechargement, reprise sur un autre ordinateur, groupe retiré,
codes de passage en direct, projection, chrono à zéro, écran de l'enseignant·e à 320 px ; C, sans réseau.
Code MIT, Babash - NSI Tani Malandi.
"""
import argparse
import importlib.util
import json
import os
import re
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

ICI = os.path.dirname(os.path.abspath(__file__))
RACINE = os.path.dirname(ICI)
PORT = 8766
BASE = f'http://localhost:{PORT}/'
FAUX = open(os.path.join(ICI, 'faux-temps-reel-relais.js'), encoding='utf-8').read()

spec = importlib.util.spec_from_file_location('calculer', os.path.join(RACINE, 'binaire', 'source', 'calculer.py'))
CALC = importlib.util.module_from_spec(spec)
spec.loader.exec_module(CALC)

ERREURS = []
CONTROLES = []


def ok(cond, quoi):
    CONTROLES.append((bool(cond), quoi))
    print(('  ok   ' if cond else '  ÉCHEC ') + quoi, flush=True)


class Serveur:
    """Le faux serveur temps réel : il relaie la diffusion et tient la présence de chaque canal."""

    def __init__(self):
        self.file, self.abonnes, self.presence, self.pages = [], {}, {}, {}
        self.diffusions = []          # tout ce qui passe sur le canal (pour vérifier qu'aucun secret ne circule)

    def brancher(self, ctx, nom):
        ctx.expose_binding('__relaisSortie', lambda source, s: self.file.append((nom, json.loads(s))))

    def page(self, nom, page):
        self.pages[nom] = page

    def livrer(self, nom, m):
        p = self.pages.get(nom)
        if not p or p.is_closed():
            return
        try:
            p.evaluate('m => window.__relaisEntree && window.__relaisEntree(m)', m)
        except Exception:
            pass

    def pomper(self):
        while self.file:
            nom, m = self.file.pop(0)
            c = m['canal']
            ab = self.abonnes.setdefault(c, {})
            pr = self.presence.setdefault(c, {})
            if m['k'] == 'sub':
                for cle in [k for k, (n, _) in pr.items() if n == nom]:
                    del pr[cle]
                ab[nom] = m['cle']
                self.diffuser_presence(c)
            elif m['k'] == 'track':
                pr[m['cle']] = (nom, m['info'])
                self.diffuser_presence(c)
            elif m['k'] == 'send':
                self.diffusions.append((nom, m['payload']))
                for autre in list(ab):
                    if autre != nom:
                        self.livrer(autre, {'k': 'b', 'canal': c, 'event': m['event'], 'payload': m['payload']})
            elif m['k'] == 'unsub':
                ab.pop(nom, None)
                pr.pop(m['cle'], None)
                self.diffuser_presence(c)

    def deconnecter(self, nom):
        for c, ab in self.abonnes.items():
            if nom in ab:
                del ab[nom]
                pr = self.presence.get(c, {})
                for cle in [k for k, (n, _) in pr.items() if n == nom]:
                    del pr[cle]
                self.diffuser_presence(c)

    def diffuser_presence(self, c):
        etat = {cle: [info] for cle, (_, info) in self.presence.get(c, {}).items()}
        for nom in list(self.abonnes.get(c, {})):
            self.livrer(nom, {'k': 'presence', 'canal': c, 'etat': etat})


class Partie:
    def __init__(self, pw, srv_http, args, nom_scenario, mode='direct'):
        self.b = pw.chromium.launch()
        self.serveur = Serveur()
        self.args, self.scen, self.mode = args, nom_scenario, mode
        self.postes = {}
        self.contextes = []

    def contexte(self, nom, calme=True, largeur=1280, hauteur=720, theme='light'):
        ctx = self.b.new_context(viewport={'width': largeur, 'height': hauteur}, reduced_motion='reduce' if calme else 'no-preference', color_scheme=theme)
        self.contextes.append(ctx)
        self.serveur.brancher(ctx, nom)
        ctx.route('**/commun/vendor/temps-reel.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=FAUX))
        ctx.route(re.compile(r'.*supabase\.co.*'), lambda r: r.abort())
        site = self.args.site

        def babash(route):
            url = route.request.url
            if site and url.startswith('https://babash.github.io/Babash-NSI-SNT/'):
                chemin = os.path.join(site, url.split('/Babash-NSI-SNT/', 1)[1].split('?')[0])
                if os.path.isfile(chemin):
                    route.fulfill(status=200, path=chemin)
                    return
            route.abort()
        ctx.route('https://babash.github.io/**', babash)
        page = ctx.new_page()
        page.on('pageerror', lambda e: ERREURS.append(f'{self.scen}/{nom} : {e}'))
        page.on('console', lambda m: ERREURS.append(f'{self.scen}/{nom} console : {m.text}') if m.type == 'error' and 'ERR_FAILED' not in m.text and 'net::' not in m.text else None)
        self.serveur.page(nom, page)
        return page

    def attendre(self, page, js, delai=15, quoi=''):
        fin = time.time() + delai
        while time.time() < fin:
            self.serveur.pomper()
            try:
                if page.evaluate(js):
                    return True
            except Exception:
                pass
            page.wait_for_timeout(60)
        try:
            vu = page.evaluate("(document.getElementById('ex-scene') || document.body).innerText.slice(0, 400)")
        except Exception:
            vu = '?'
        ok(False, f'attente trop longue : {quoi or js}\n         la page montre : {vu!r}')
        return False

    def pause(self, page, ms):
        fin = time.time() + ms / 1000
        while time.time() < fin:
            self.serveur.pomper()
            page.wait_for_timeout(50)

    def capture(self, page, nom, plein=True):
        if self.args.captures:
            page.screenshot(path=os.path.join(self.args.captures, f'{self.scen}-{nom}.png'), full_page=plein)

    def fermer(self):
        self.b.close()


# ── Outils ───────────────────────────────────────────────────────────────────
def valeurs(lettres, G, g):
    """Les valeurs d'un groupe : celles de calculer.py (la page ne laisse rien dans window ; le scénario J
    vérifie que son générateur est le jumeau exact de celui-ci)."""
    return CALC.valeurs_groupe(lettres, G, g)


def jouer_td(pa, page, v):
    for k, rep in ((1, v['td1']['reponse']), (2, v['td2']['reponse']), (3, v['td3']['reponse'])):
        page.fill(f'#td-r{k}', f'{rep:,}'.replace(',', ' ') if k == 1 else str(rep))
        page.click(f'#q{k} .td-principal')
    pa.attendre(page, "document.getElementById('td-jauge-texte').textContent.includes('3 sur 3')", quoi='TD fini')


def ouvrir_dossier(pa, page):
    pa.attendre(page, "!!document.querySelector('.ex-bascule .ap-bt:not([hidden])')", 20, 'bascule')
    page.click('.ex-bascule .ap-bt')
    pa.attendre(page, "!!document.getElementById('ex-scene')", quoi='jeu affiché')


def soumettre(pa, page):
    page.click('.ex-reponse button[type=submit]')
    pa.pause(page, 150)
    noter(page)


# R29 : le contrôle R25 porte sur le texte RÉELLEMENT affiché (indices, retours, coups de pouce, légendes)
CORPUS = []
NOTER_JS = r"""() => [...document.querySelectorAll('.ex-indice, .ex-retour, .td-aide:not([hidden]), .td-retour-zone, .ex-legende')].map(e => ({
  ou: (document.querySelector('#ex-scene h1') || {}).textContent || 'TD', genre: e.className, texte: e.innerText,
  codes: [...e.querySelectorAll('code')].map(c => c.textContent) })).concat(
  // S8 : le décor des photos (caméra, heure) est lu aussi
  [...document.querySelectorAll('.ex-photo-main svg text')].map(t => ({ ou: (document.querySelector('#ex-scene h1') || {}).textContent || 'TD', genre: 'decor', texte: t.textContent, codes: [] })))"""


def noter(page):
    try:
        CORPUS.extend(page.evaluate(NOTER_JS))
    except Exception:
        pass


def r29(table, quoi):
    """Chaque octet, ligne, chiffre, couleur et nombre montré en exemple, comparé à tout ce que les groupes doivent trouver."""
    _, lignes = CALC.fresque()
    octets = {o for c in CALC.deluge() for o in c} | {f'{o:02X}' for o in CALC.octets_position()} | {'4D', '31'}
    octets_bin = {format(int(h, 16), '08b') for h in octets}
    chiffres = set(''.join(lignes))
    pos = {CALC.signe8(o) for o in CALC.octets_position()}
    D = table['groupes_detail']
    mains = {v['mains']['reponse'] for v in D}
    fautes = []
    vus = set()
    for n in CORPUS:
        cle = (n['ou'], n['texte'])
        if cle in vus:
            continue
        vus.add(cle)
        t = n['texte'].replace('\u202f', '').replace('\u00a0', ' ').replace('\u2212', '-')
        # la fresque assemblée (« 41 = A, 42 = B ») est l'indice du jeu, montré à toute la classe : pas un exemple
        t_sans = re.sub(r'41 = A, 42 = B\. Et 4A ?\?', '', t)
        for c in n['codes']:
            for tok in re.split(r'[\s,()]+', c.strip().upper()):
                if re.fullmatch(r'[0-9A-F]{2}', tok) and tok in octets and not (n['ou'] == 'La couleur'):
                    fautes.append(f'{n["ou"]} : l\u2019octet {tok} est celui d\u2019un morceau')
                if re.fullmatch(r'[01]{8}', tok) and tok in octets_bin:
                    fautes.append(f'{n["ou"]} : l\u2019octet {tok} est celui d\u2019un morceau')
                if re.fullmatch(r'[0-9A-F]{4}', tok) and not re.fullmatch(r'[01]{4}', tok) and n['ou'] == 'La fresque' and (tok in lignes or set(tok) & chiffres):
                    fautes.append(f'fresque : {tok} touche une ligne de la fresque')
                if re.fullmatch(r'[01]{4}', tok) and n['ou'] == 'La fresque' and format(int(tok, 2), 'X') in chiffres:
                    fautes.append(f'fresque : {tok} est un chiffre de la fresque')
                m = re.fullmatch(r'#([0-9A-F]{6})', tok)
                if m:
                    r_, v_, b_ = (int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4))
                    if r_ in CALC.ROUGES or v_ in CALC.VERTS or b_ in CALC.BLEUS:
                        fautes.append(f'couleur : {tok} a une composante possible')
        for tok in re.findall(r'\b([0-9A-F]{2}) donne', t):
            if tok in octets:
                fautes.append(f'{n["ou"]} : l\u2019octet {tok} (retour) est celui d\u2019un morceau')
        if n['ou'] == 'La couleur':
            for a, b in re.findall(r'(\d+) → (0\d)', t) + re.findall(r'(\d+) = [^→]*→ (\w\w)', t):
                if int(a) in set(CALC.ROUGES) | set(CALC.VERTS) | set(CALC.BLEUS):
                    fautes.append(f'couleur : la composante {a} est possible')
        if n['ou'] == 'Les mains':
            for x in re.findall(r'(?<![\d])(\d{1,2})(?![\d])', t_sans):
                if int(x) in mains:
                    fautes.append(f'mains : {x} est la réponse d\u2019un groupe')
        if n['ou'] == 'La position' and ('indice' in n['genre'] or 'legende' in n['genre']):
            for x in re.findall(r'-?\d+', t):
                if int(x) in pos and len(x.lstrip('-')) <= 3:
                    fautes.append(f'position : {x} est un octet de la position')
        if n['ou'] == 'Le boîtier' and 'indice' in n['genre']:
            hors_code = t_sans
            for c in n['codes']:
                hors_code = hors_code.replace(c, ' ')
            nums = {int(x) for x in re.findall(r'(?<![\w])(\d+)(?![\w])', hors_code)}   # « B7 » est un nom, pas le nombre 7
            if nums & (mains | {table['cle_finale']}):
                fautes.append(f'boîtier : {sorted(nums & (mains | {table["cle_finale"]}))}')
    # entre verrous (Gardien T243) : chaque nombre d'un indice, d'un retour, d'un coup de pouce ou d'une légende, comparé à
    # TOUTES les réponses numériques de la partie. Seules exceptions, écrites : les constantes de la règle (puissances de 2
    # jusqu'à 256, les bits 0 et 1, 1 000, 1 024, « n bits », « n doigts »), les chiffres d'une décomposition en base 16 (« q × 16 + r »,
    # « F vaut 15 »), « indice n sur 3 », et la fresque assemblée « 41 = A, 42 = B ».
    tous = CALC.nombres_partie(table['code'], table['groupes'])
    constantes = {0, 1, 2, 4, 8, 16, 32, 64, 128, 256, 1000, 1024}   # 0 et 1 : les valeurs d'un bit
    sans_code = {}
    for x in CORPUS:
        t0 = x['texte']
        for c in sorted(x['codes'], key=len, reverse=True):
            t0 = t0.replace(c, ' ')
        sans_code[(x['ou'], x['texte'])] = t0
    for n in sans_code:
        t = sans_code[n].replace('\u202f', '').replace('\u00a0', ' ').replace('\u2212', '-')
        t = re.sub(r'(\d) (\d{3})\b', r'\1\2', t)
        t = re.sub(r'41 = A, 42 = B\. Et 4A ?\?', '', t)
        t = re.sub(r'= \d+ × 16 \+ \d+', '=', t)
        t = re.sub(r'[A-F] vaut \d+', '', t)
        t = re.sub(r'indice \d+ sur \d+', '', t, flags=re.I)
        t = re.sub(r'\b[0-9A-F] →', '', t)          # un chiffre hexadécimal et son paquet de 4 bits (« 9 → 1001 »)
        t = re.sub(r'\b\d+ (bits?|doigts?)\b', '', t)
        # les comptes d'un retour sur l'essai du groupe lui-même (lignes, pixels, cases) et la plage « de 0 à 255 »
        t = re.sub(r'ligne \d+|\d+ pixels?|\d+ cases?|Parmi elles, \d+|de 0 à 255', '', t)
        # S6 : les constantes du format (« 6 chiffres », « (0 à 9, A à F) »)
        t = re.sub(r'\b\d+ chiffres?\b|0 à 9, A à F', '', t)
        t = re.sub(r'\b[0-9A-F]*[A-F][0-9A-F]*\b|\b[01]{4,}\b|#[0-9A-F]{6}|\b[0-9A-F]{2}(?= [0-9A-F]{2}\b)|(?<=[0-9A-F]{2} )[0-9A-F]{2}\b', '', t)
        for x in re.findall(r'-?\d+(?:,\d+)?', t):
            v = float(x.replace(',', '.'))
            v = int(v) if v == int(v) else v
            if v not in constantes and v in tous:
                fautes.append(f'{n[0]} : le nombre {x} est une réponse de la partie')
                print('     R29, texte :', repr(t[:300]))  # pour relire la phrase en cause
    # S9 : un octet hexadécimal d'exemple n'est jamais une composante de couleur d'un groupe, écrite en hexadécimal
    couleurs_hex = {f'{c:02X}' for v in table['groupes_detail'] for c in v['couleur']['rgb']}
    for x in CORPUS:
        if x['ou'] == 'La couleur':
            continue                    # l'exemple de couleur, lui, est choisi hors des composantes (calculer.py)
        for c in x['codes']:
            for tok in re.findall(r'\b[0-9A-F]{2}\b', c.upper()):
                if tok in couleurs_hex and len(c.split()) > 0 and not re.fullmatch(r'[01]+', c.strip()):
                    fautes.append(f'{x["ou"]} : l\u2019octet {tok} est une composante de couleur d\u2019un groupe')
        for tok in re.findall(r'\b([0-9A-F]{2}) donne', x['texte']):
            if tok in couleurs_hex:
                fautes.append(f'{x["ou"]} : l\u2019octet {tok} (retour) est une composante de couleur d\u2019un groupe')
    ok(any(x['genre'] == 'decor' for x in CORPUS), 'R29 : le décor des photos est lu (S8)')
    ok(not fautes, f'R29 ({quoi}) : {len(vus)} textes affichés lus octet par octet, composante par composante : aucun n\u2019est la réponse d\u2019un groupe {sorted(set(fautes))[:4] or ""}')


def suivant(pa, page, texte='Verrou suivant'):
    pa.attendre(page, f"[...document.querySelectorAll('#ex-scene button')].some(b => b.textContent === '{texte}')", quoi=texte)
    page.click(f'#ex-scene button:text-is("{texte}")')
    pa.pause(page, 120)


def jouer_couleur(pa, page, v):
    page.fill('#rep-couleur', v['couleur']['reponse'].lower())
    soumettre(pa, page)
    suivant(pa, page)


def jouer_mains(pa, page, v):
    page.fill('#rep-mains', str(v['mains']['reponse']))
    soumettre(pa, page)
    suivant(pa, page)


def jouer_fresque(pa, page, lignes):
    """lignes : [(k, hex)] ; on noircit les pixels à 1."""
    rangees = page.query_selector_all('.ex-rangee')
    for (k, hexa), rangee in zip(lignes, rangees):
        bits = format(int(hexa, 16), '016b')
        boutons = rangee.query_selector_all('.ex-pixel')
        for x, b in enumerate(bits):
            if (b == '1') != (boutons[x].get_attribute('aria-pressed') == 'true'):
                boutons[x].click()
    soumettre(pa, page)


def jouer_deluge(pa, page, caracteres):
    cases = page.query_selector_all('.ex-case')
    for c, inp in zip(caracteres, cases):
        inp.fill(c)
    soumettre(pa, page)


def jouer_position(pa, page, valeurs_oct):
    for k, val in valeurs_oct.items():
        page.fill(f'#oct-{k}', str(val))
    soumettre(pa, page)


def jouer_coffre(pa, page, lat, lon):
    page.fill('#rep-lat', lat.replace('.', ','))
    page.fill('#rep-lon', lon)
    soumettre(pa, page)
    pa.attendre(page, "!!document.querySelector('.ex-plan')", quoi='plan')


def jouer_cle(pa, page, cle):
    page.fill('#rep-cle', cle)
    soumettre(pa, page)


def morceaux_de(table, g):
    return table['groupes_detail'][g - 1]


def texte(page, sel='#ex-scene'):
    return page.inner_text(sel)


def indices_ouverts(pa, page):
    """Ouvre tous les indices DISPONIBLES (un par essai faux) ; rend leur nombre."""
    while page.is_visible('.ex-bt-indice'):
        page.click('.ex-bt-indice'); pa.pause(page, 60)
    noter(page)
    return page.locator('.ex-indice').count()


def sans_reponse_de_la_partie(page, table, quoi):
    """R25, sur le texte affiché : aucun indice ouvert ne montre la réponse d'un groupe de la partie."""
    aide = page.inner_text('.ex-aide') if page.query_selector('.ex-aide') else ''
    D = table['groupes_detail']
    fautes = [v['couleur']['reponse'] for v in D if v['couleur']['reponse'].lower() in aide.lower()]
    if quoi.startswith('verrou 2'):
        fautes += [v['mains']['reponse'] for v in D if re.search(rf'(?<![\d,]){v["mains"]["reponse"]}(?![\d,])', aide.split('Un exemple')[-1]) and 'Un exemple' in aide]
    fautes += [x for x in {-12, -93, -75, -76, 45, 14, 68, 53} if re.search(rf'(?<![\d,]){str(x).replace("-", "−")}(?![\d,])', aide)]
    cle = table['cle_finale']
    if str(cle) in re.findall(r'\d+', aide) or format(cle, 'b') in aide:
        fautes.append('clé finale')
    ok(not fautes, f'{quoi} : aucun indice ne montre la réponse d\u2019un groupe de la partie (R25) {fautes or ""}' + (f'\n         texte : {aide!r}' if fautes else ''))


# La console : rien d'utile. Les objets globaux qui ne sont pas ceux du navigateur (comparés à une page vide),
# et tout ce qu'on y atteint, ne contiennent aucune réponse, ni clé finale, ni code de passage.
CONSOLE_JS = r"""(cibles) => {
  const f = document.createElement('iframe'); document.body.append(f);
  const natifs = new Set(Object.getOwnPropertyNames(f.contentWindow)); f.remove();
  const propres = Object.getOwnPropertyNames(window).filter(k => !natifs.has(k));
  const vus = new Set(), trouves = [];
  const fouiller = (o, chemin, prof) => {
    if (o === null || o === undefined || prof > 6) return;
    const t = typeof o;
    if (t === 'string' || t === 'number') { const s = String(o).toUpperCase(); for (const c of cibles) if (s.includes(c.toUpperCase())) trouves.push(chemin + ' contient ' + c); return; }
    if (t !== 'object' && t !== 'function') return;
    if (vus.has(o) || o instanceof Node || o === window) return; vus.add(o);
    let cles = []; try { cles = Object.getOwnPropertyNames(o); } catch (e) { return; }
    for (const k of cles) { if (['caller', 'callee', 'arguments'].includes(k)) continue; let v; try { v = o[k]; } catch (e) { continue; } fouiller(v, chemin + '.' + k, prof + 1); }
  };
  for (const k of propres) { let v; try { v = window[k]; } catch (e) { continue; } fouiller(v, k, 0); }
  let stockage = ''; try { for (let i = 0; i < localStorage.length; i++) stockage += localStorage.getItem(localStorage.key(i)); } catch (e) { }
  for (const c of cibles) if (stockage.toUpperCase().includes(c.toUpperCase())) trouves.push('localStorage contient ' + c);
  return { propres, trouves };
}"""
GLOBAUX_PERMIS = {'Escape0', 'ESCAPE_CONFIG', 'TempsReel', '__fauxTempsReel', '__relaisEntree', '__relaisSortie', '__couper', '__retablir', 'qrcode'}


def console_vide(page, cibles, quoi, stockage=True):
    """stockage : chercher aussi dans la mémoire du poste (au départ ; en fin de partie, elle garde ce que le
    groupe a lui-même trouvé, et des suites de pixels où une clé binaire peut se lire par hasard)."""
    r = page.evaluate(CONSOLE_JS, [c for c in cibles if c])
    if not stockage:
        r['trouves'] = [t for t in r['trouves'] if not t.startswith('localStorage')]
    autres = sorted(set(r['propres']) - GLOBAUX_PERMIS)
    ok(not autres, f'{quoi} : aucun objet du jeu dans window {autres or ""}')
    ok(not r['trouves'], f'{quoi} : rien d\u2019utile dans la console ni dans le stockage {r["trouves"][:3] or ""}')


def codes_enseignant(ens):
    """Les codes de passage listés sur l'écran de l'enseignant·e : {nom de la porte: code}, et ceux « sans réseau »."""
    ens.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
    principaux, secours = {}, {}
    for li in ens.locator('details.ap-carte > ul.ex-codes > li').all_inner_texts():
        principaux[li.split(' ', 1)[1]] = li.split(' ', 1)[0]
    for li in ens.locator('details details ul.ex-codes > li').all_inner_texts():
        secours[li.split(' ', 1)[1]] = li.split(' ', 1)[0]
    return principaux, secours


# ── L'inventaire des phrases (tests/inventaire-messages.json) : dans chaque état, aucune phrase interdite ──
INVENTAIRE = json.load(open(os.path.join(ICI, 'inventaire-messages.json'), encoding='utf-8'))


def interdites(etats):
    return sorted({r['morceau'].strip() for r in INVENTAIRE['regles'] if set(r['interdite']) & set(etats)})


def sans_phrase_interdite(page, etats, quoi, sel='body', autres=()):
    t = page.inner_text(sel)
    vues = [m for m in interdites(etats) + list(autres) if m in t]
    ok(not vues, f'inventaire, {quoi} ({", ".join(etats)}) : aucune phrase interdite à l\u2019écran {vues or ""}')


def inventaire_complet():
    r = subprocess.run([sys.executable, '-I', '-B', os.path.join(ICI, 'inventaire_messages.py')], capture_output=True, text=True)
    ok(r.returncode == 0, 'inventaire des phrases : chaque phrase du code est inventoriée ' + r.stdout.strip().splitlines()[-1])


def scenario_E(pw, srv, args):
    """L'écran de l'enseignant·e et les postes quand ils ne sont pas reliés : partie réglée sans réseau, puis lien perdu."""
    print('Scénario E : écrans non reliés (sans réseau, lien perdu), phrase par phrase', flush=True)
    inventaire_complet()
    for cas in ('sans', 'lien perdu'):
        pa = Partie(pw, srv, args, 'E-' + cas.replace(' ', '-'))
        ens = pa.contexte('ens', largeur=1280, hauteur=900)
        ens.goto(BASE + 'binaire/enseignant.html')
        ens.select_option('#r-groupes', '2')
        if cas == 'sans':
            ens.check('input[value=sans]')
            ok(ens.is_disabled('#r-bascule') and 'ce délai ne se règle pas' in ens.inner_text('#r-bascule-note'), 'sans réseau : le délai de bascule ne se règle pas, et c\u2019est dit')
        else:
            ens.select_option('#r-bascule', '6')
            ens.evaluate('window.__relaisCoupe = true')
        ens.click('.ex-preparer button[type=submit]')
        pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
        if cas == 'lien perdu':
            pa.attendre(ens, "document.getElementById('ens').innerText.includes('Pas de lien en direct')", quoi='lien perdu : l\u2019écran le dit')
        code = ens.inner_text('.ap-code-seance').strip()
        lettres, G = code.split('-')[0], 2
        table = CALC.tableau(lettres, G)
        autres = ['6 min', 'en ligne', 'pas vu']
        sans_phrase_interdite(ens, [cas], 'écran de l\u2019enseignant·e avant le lancement', '#ens', autres)
        ens.click('text=Lancer la partie'); pa.pause(ens, 300)
        sans_phrase_interdite(ens, [cas, 'avant bascule'], 'écran de l\u2019enseignant·e, faux TD', '#ens', autres)
        ok('4 min après l\u2019entrée de son groupe' in ens.inner_text('#ens'), f'{cas} : l\u2019écran dit le vrai délai (4 min), pas le réglage')
        postes = {}
        for g in (1, 2):
            p = pa.contexte(f'p{g}', largeur=1280, hauteur=800)
            if cas == 'lien perdu':
                p.context.add_init_script('window.__relaisCoupe = true')
            p.goto(BASE + f'binaire/?s={code}&g={g}' + ('&sansreseau' if cas == 'sans' else ''))
            pa.attendre(p, "!!document.getElementById('q1')")
            postes[g] = p
        for g in (1, 2):
            jouer_td(pa, postes[g], valeurs(lettres, G, g))
            ouvrir_dossier(pa, postes[g])
            v = valeurs(lettres, G, g)
            jouer_couleur(pa, postes[g], v); jouer_mains(pa, postes[g], v)
            sans_phrase_interdite(postes[g], [cas], f'poste {g} à la fresque')
            jouer_fresque(pa, postes[g], sorted(morceaux_de(table, g)['fresque'].items()))
        sans_phrase_interdite(postes[1], [cas], 'poste 1, morceau rendu sans lien')
        ok('Temps : écran de l\u2019enseignant·e' in postes[1].inner_text('#ex-chrono'), f'{cas} : le poste renvoie au temps de l\u2019écran')
        pa.capture(postes[1], 'poste-attente')
        sans_phrase_interdite(ens, [cas, 'après bascule'], 'écran de l\u2019enseignant·e, postes à la fresque, aucun reçu', '#ens', autres)
        te = ens.inner_text('#ens')
        ok('Verrou 1 · La couleur : cet écran ne le voit pas.' in te and 'Où il en est' in te and te.count('cet écran ne le voit pas') >= 5, f'{cas} : l\u2019écran dit ce qu\u2019il ne voit pas (verrous 1 et 2, où en est chaque groupe)')
        recu = postes[1].inner_text('.ex-recu').split(':')[-1].strip()
        ens.locator('.ex-champ-recu').nth(0).fill(recu); ens.locator('.ex-recu-form button').nth(0).click(); pa.pause(ens, 300)
        te = ens.inner_text('#ens')
        ok('1 morceau compté par cet écran sur 2' in te and 'dernier morceau compté par cet écran : Verrou 3 · La fresque' in te, f'{cas} : l\u2019écran dit ce qu\u2019il a compté (P1)')
        sans_phrase_interdite(ens, [cas], 'écran de l\u2019enseignant·e après un reçu', '#ens', autres)
        pa.capture(ens, 'enseignant')
        pa.fermer()


def scenario_R(pw, srv, args):
    """Une partie commencée en direct, puis coupée : pour tous (R1), pour l'écran de l'enseignant·e seul (R2, avant et
    après les 30 secondes), pour un seul poste (R3) ; le lien revient chaque fois. Phrase par phrase, d'après l'inventaire."""
    print('Scénario R : coupures du lien en cours de partie (R1, R2, R3) et lien retrouvé', flush=True)
    pa = Partie(pw, srv, args, 'R')
    ens = pa.contexte('ens', largeur=1280, hauteur=1000)
    ens.goto(BASE + 'binaire/enseignant.html')
    ens.select_option('#r-groupes', '2')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    lettres, G = code.split('-')[0], 2
    table = CALC.tableau(lettres, G)
    postes = {}
    for g in (1, 2):
        p = pa.contexte(f'p{g}')
        p.goto(BASE + f'binaire/?s={code}&g={g}')
        pa.attendre(p, "!!document.getElementById('q1')")
        postes[g] = p
    ens.click('text=Lancer la partie')
    for g in (1, 2):
        jouer_td(pa, postes[g], valeurs(lettres, G, g))
    for g in (1, 2):
        ouvrir_dossier(pa, postes[g])
        v = valeurs(lettres, G, g)
        jouer_couleur(pa, postes[g], v); jouer_mains(pa, postes[g], v)
    jouer_fresque(pa, postes[1], sorted(morceaux_de(table, 1)['fresque'].items()))
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('a compté ton morceau')", quoi='en direct : morceau compté')
    sans_phrase_interdite(ens, ['direct'], 'R0, écran relié', '#ens')

    def couper(*noms):
        for n in noms:
            pa.serveur.pages[n].evaluate('window.__couper()')
        pa.pause(ens, 800)

    def retablir(*noms):
        for n in noms:
            pa.serveur.pages[n].evaluate('window.__retablir()')
        pa.pause(ens, 3500)

    # R1 : coupure pour tous, le morceau du groupe 1 déjà compté en direct
    couper('ens', 'p1', 'p2')
    t = postes[1].inner_text('#ex-scene')
    ok('compté ton morceau avant la coupure' in t and 'Ton reçu' not in t, 'R1 : le poste dit que son morceau a été compté avant la coupure (F2), sans reçu à dicter')
    sans_phrase_interdite(postes[1], ['coupure'], 'R1, poste 1 coupé')
    te = ens.inner_text('#ens')
    ok('dans les 30 secondes' in te, 'R1 : l\u2019écran coupé dit ce qui arrive aux postes dans les 30 secondes (F4)')
    ok('dernier morceau compté par cet écran : Verrou 3 · La fresque' in te and 'Verrou 1 · La couleur : cet écran ne le voit pas.' in te, 'R1 : l\u2019écran dit ce qu\u2019il a compté, sans dire d\u2019où (P1, F1)')
    sans_phrase_interdite(ens, ['coupure', 'écran coupé, moins de 30 s'], 'R1, écran coupé', '#ens')
    jouer_fresque(pa, postes[2], sorted(morceaux_de(table, 2)['fresque'].items()))
    recu = postes[2].inner_text('.ex-recu').split(':')[-1].strip()
    ens.locator('.ex-champ-recu').nth(1).fill(recu); ens.locator('.ex-recu-form button').nth(1).click(); pa.pause(ens, 400)
    te = ens.inner_text('#ens')
    ok('tous les morceaux sont comptés par cet écran : donne le code « Verrou 3 : la fresque assemblée »' in te and 'ouvert pour la classe' not in te, 'R1 : tous les morceaux comptés, l\u2019écran ne dit pas « ouvert » (P3, F6)')
    pa.capture(ens, 'R1-enseignant-coupe')
    pa.capture(postes[1], 'R1-poste-coupe', plein=False)
    retablir('ens', 'p1', 'p2')
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='lien retrouvé : la fresque s\u2019ouvre sur les postes')
    sans_phrase_interdite(ens, ['lien retrouvé'], 'R1, lien retrouvé, écran', '#ens')
    sans_phrase_interdite(postes[1], ['lien retrouvé'], 'R1, lien retrouvé, poste 1')
    for g in (1, 2):
        suivant(pa, postes[g])
    # R2 : seul l'écran de l'enseignant·e perd le lien
    couper('ens')
    sans_phrase_interdite(ens, ['écran coupé, moins de 30 s'], 'R2, écran seul coupé, moins de 30 s', '#ens')
    sans_phrase_interdite(postes[1], ['direct'], 'R2, poste encore relié, moins de 30 s')
    # le poste 2 est rechargé pendant la coupure : il n'a jamais reçu d'état depuis son arrivée (Gardien T243, P2)
    postes[2].reload()
    pa.attendre(postes[2], "!!document.getElementById('ex-scene')", quoi='R2 : poste 2 rechargé pendant la coupure')
    pa.pause(ens, 31500)
    ok('sans réseau' in postes[2].inner_text('#ex-mode').lower() and 'Temps : écran de l\u2019enseignant·e' in postes[2].inner_text('#ex-chrono'), 'R2 : un poste rechargé pendant la coupure passe aussi en « sans réseau » au bout de 30 s (silence compté depuis son arrivée)')
    sans_phrase_interdite(postes[2], ['coupure'], 'R2, poste rechargé pendant la coupure, plus de 30 s')
    ok('Temps : écran de l\u2019enseignant·e' in postes[1].inner_text('#ex-chrono') and 'sans réseau' in postes[1].inner_text('#ex-mode').lower(), 'R2 : sans nouvelles de l\u2019écran depuis 30 s, le poste passe en « sans réseau » (P2)')
    sans_phrase_interdite(postes[1], ['coupure'], 'R2, poste sans nouvelles depuis 30 s')
    ok('les postes sans nouvelles de cet écran ne l\u2019affichent pas' in ens.inner_text('#ens'), 'R2 : après 30 s, l\u2019écran le dit (F4)')
    sans_phrase_interdite(ens, ['coupure'], 'R2, écran seul coupé, plus de 30 s', '#ens')
    pa.capture(postes[1], 'R2-poste-sans-nouvelles', plein=False)
    retablir('ens')
    pa.attendre(postes[1], "document.getElementById('ex-mode').textContent.includes('En direct')", quoi='R2 : l\u2019état revient, le poste repasse en direct')
    pa.attendre(postes[2], "document.getElementById('ex-mode').textContent.includes('En direct')", quoi='R2 : le poste rechargé repasse en direct')
    sans_phrase_interdite(postes[1], ['lien retrouvé'], 'R2, lien retrouvé, poste 1')
    # R3 : un seul poste perd le lien
    couper('p2')
    sans_phrase_interdite(postes[2], ['coupure'], 'R3, poste 2 coupé')
    sans_phrase_interdite(postes[1], ['direct'], 'R3, poste 1 relié')
    sans_phrase_interdite(ens, ['direct'], 'R3, écran relié', '#ens')
    retablir('p2')
    pa.attendre(postes[2], "document.getElementById('ex-mode').textContent.includes('En direct')", quoi='R3 : le poste 2 repasse en direct')
    sans_phrase_interdite(postes[2], ['lien retrouvé'], 'R3, lien retrouvé, poste 2')
    pa.fermer()
    # R4 : l'écran de l'enseignant·e n'a jamais eu de lien ; un poste arrive (son propre lien tient) : 30 s, puis « sans réseau »
    pa = Partie(pw, srv, args, 'R4')
    ens = pa.contexte('ens')
    ens.goto(BASE + 'binaire/enseignant.html')
    ens.select_option('#r-groupes', '2')
    ens.evaluate('window.__relaisCoupe = true')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    p = pa.contexte('p1')
    p.goto(BASE + f'binaire/?s={code}&g=1')
    pa.attendre(p, "!!document.getElementById('q1')")
    pa.pause(p, 31500)
    jouer_td(pa, p, valeurs(code.split('-')[0], 2, 1))
    pa.attendre(p, "!!document.querySelector('.ex-bascule .ap-bt:not([hidden])')", 20, 'R4 : le poste bascule seul, son TD fini')
    ouvrir_dossier(pa, p)
    ok('sans réseau' in p.inner_text('#ex-mode').lower() and 'Temps : écran de l\u2019enseignant·e' in p.inner_text('#ex-chrono'), 'R4 : écran jamais relié : le poste arrivé passe en « sans réseau » au bout de 30 s')
    sans_phrase_interdite(p, ['lien perdu'], 'R4, poste, écran jamais relié')
    pa.fermer()


# ── Scénario J : le générateur de la page est le jumeau de calculer.py ; la règle R25 ───────────────
def scenario_J(pw, srv, args):
    print('Scénario J : jumeaux (page = calculer.py) et règle R25', flush=True)
    t0 = time.time()
    parties, fautes, porteurs = CALC.campagne_r25(args.codes)
    ok(not fautes, f'R25 et I5 : {parties} parties ({args.codes} codes × 3 à 16 groupes), aucun exemple n\u2019est la réponse d\u2019un groupe ; chaque groupe a un accent et un octet négatif ; chaque morceau a un groupe {fautes[:3] or ""}')
    p8 = porteurs[8]
    ok(min(p8) > 0 and max(p8) < 3 * min(p8), f'I1 : à 8 groupes, les degrés de la latitude tombent sur chaque numéro de groupe {p8}')
    print(f'     ({time.time() - t0:.0f} s)')
    b = pw.chromium.launch()
    ctx = b.new_context()
    ctx.route(BASE + '__jumeaux.html', lambda r: r.fulfill(status=200, content_type='text/html', body='<!doctype html><meta charset="utf-8"><script src="commun/socle.js"></script><script src="binaire/donnees.js"></script><script src="binaire/jeu.js"></script>'))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: ERREURS.append(f'J : {e}'))
    pg.goto(BASE + '__jumeaux.html')
    import random
    alea = random.Random(7)
    lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
    attendu = []
    for _ in range(60):
        code = ''.join(alea.choice(lettres) for _ in range(4))
        for G in range(3, 17):
            for g in range(1, G + 1):
                v = CALC.valeurs_groupe(code, G, g)
                attendu.append([code, G, g, v['td1']['reponse'], v['td2']['reponse'], v['td3']['reponse'], v['couleur']['reponse'], v['mains']['reponse'], v['mains']['exemples'], v['garde']['base'],
                                [CALC.repartition(s, code, G, g) for s in (3, 4, 5)]])
    ecarts = pg.evaluate("""(att) => { const J = window.Binaire, r = [];
      for (const [code, G, g, t1, t2, t3, c, m, ex, base, rep] of att) {
        const v = J.groupe(code, G, g), rp = [3, 4, 5].map(s => J.repartition(s, code, G, g));
        if (v.td1.reponse !== t1 || v.td2.reponse !== t2 || v.td3.reponse !== t3 || v.couleur.reponse !== c || v.mains.reponse !== m
          || JSON.stringify(v.mains.exemples) !== JSON.stringify(ex) || v.garde.base !== base || JSON.stringify(rp) !== JSON.stringify(rep)) r.push(code + '-' + G + ' g' + g);
      } return r; }""", attendu)
    ok(not ecarts, f'jumeaux : {len(attendu)} groupes, la page et calculer.py donnent les mêmes valeurs, exemples et morceaux {ecarts[:3] or ""}')
    # R28 (N1) : sur beaucoup de parties, le retour du boîtier n'affirme jamais une cause qui n'a pas eu lieu
    r28 = pg.evaluate("""(codes) => { const J = window.Binaire, fautes = [], compte = { essais: 0, salleDite: 0, salleVraie: 0 };
      for (const code of codes) for (let G = 3; G <= 16; G++) {
        const gardes = J.classe(code, G), gs = gardes.map((_, i) => J.ecrireGarde(J.groupe(code, G, i + 1).garde));
        const salle = 126, att = salle + gardes.reduce((a, b) => a + b, 0);
        const erreurs = [];
        for (const k of [1, 2, 4, 8, 16, 32, 64, 128, 256]) { erreurs.push(['retenue oubliée', att - k]); erreurs.push(['retenue en trop', att + k]); }
        gardes.forEach((x, i) => {
          erreurs.push(['nombre gardé oublié', att - x]);
          if (gs[i].base !== 'décimal' && /^\\d+$/.test(gs[i].texte) && Number(gs[i].texte) !== x) erreurs.push([gs[i].base + ' lu comme un décimal', att - x + Number(gs[i].texte)]);
        });
        erreurs.push(['salle oubliée', att - salle]);
        for (const [cause, v] of erreurs) {
          if (v <= 0) continue;
          compte.essais++;
          const r = J.retourCle(v, att, gardes, gs.map(x => x.texte), gs.map(x => x.base), salle);
          if (r === true) { fautes.push(code + '-' + G + ' ' + cause + ' : acceptée'); continue; }
          if (/Il manque|nombre gardé|nombres gardés/.test(r)) fautes.push(code + '-' + G + ' ' + cause + ' : ' + r);
          if (/il manque exactement la valeur des deux octets de la salle/.test(r)) { compte.salleDite++; if (cause !== 'salle oubliée') fautes.push(code + '-' + G + ' ' + cause + ' : dit la salle'); }
          if (cause === 'salle oubliée') compte.salleVraie++;
          if (/minuscules/.test(r) && v - att !== 32) fautes.push(code + '-' + G + ' ' + cause + ' : parle des minuscules');
        }
      } return { fautes, compte }; }""", [''.join(alea.choice(lettres) for _ in range(4)) for _ in range(300)])
    ok(not r28['fautes'], f'R28 (N1) : {r28["compte"]["essais"]} clés fausses de 4 200 parties (retenues ±1 à ±256, nombre oublié, base mal lue, salle oubliée) : aucun retour n\u2019affirme une cause qui n\u2019a pas eu lieu {r28["fautes"][:3] or ""}')
    print(f'     (« il manque la salle » dit {r28["compte"]["salleDite"]} fois sur {r28["compte"]["salleVraie"]} salles vraiment oubliées)')
    diag = pg.evaluate("[window.Binaire.diagnostic(3, [{val: 3, msg: 'a'}, {val: 3, msg: 'b'}]), window.Binaire.diagnostic(3, [{val: 3, msg: 'a'}, {val: 4, msg: 'b'}]), window.Binaire.diagnostic(5, [{val: 3, msg: 'a'}])]")
    ok(diag == [None, 'a', None], 'R28 : deux causes pour la même valeur → aucun retour qui tranche')
    # R28, verrou 2 : pour toutes les mains permises, chercher les réponses fausses que deux causes expliquent
    coll = pg.evaluate("""() => { const J = window.Binaire, r = [];
      for (let x = 6; x <= 31; x++) { if (!J.mainPermise(x) || x === J.MAIN_EXEMPLE) continue;
        const cs = J.causesMain(x), vals = [...new Set(cs.map(c => c.val))];
        for (const v of vals) { const m = new Set(cs.filter(c => c.val === v).map(c => c.msg)); if (m.size > 1) r.push({ x, v, tranche: J.diagnostic(v, cs) !== null }); } }
      return r; }""")
    print('     verrou 2, réponses fausses à deux causes :', ', '.join(f"{c['v']} pour {c['x']}" for c in coll) or 'aucune')
    ok(coll and not any(c['tranche'] for c in coll), f'R28, verrou 2 : {len(coll)} réponses fausses à deux causes (dont 19 pour 25), aucune ne reçoit un retour qui tranche')
    msg = pg.evaluate("window.Binaire.DON.deluge.map(o => new TextDecoder().decode(Uint8Array.from(o.map(h => parseInt(h, 16))))).join('')")
    ok(msg == CALC.MESSAGE, 'donnees.js : le message du déluge est celui de calculer.py')
    b.close()


# ── Scénario A : 3 groupes, les erreurs, les indices, la console ───────────────────────────────────
def scenario_A(pw, srv, args):
    print('Scénario A : 3 groupes, en direct', flush=True)
    pa = Partie(pw, srv, args, 'A')
    ens = pa.contexte('ens', largeur=1280, hauteur=900)
    ens.goto(BASE + 'binaire/enseignant.html')
    ok(ens.input_value('#r-duree') == '50', 'durée du jeu : 50 minutes par défaut')
    ens.select_option('#r-groupes', '3')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    lettres, G = code.split('-')[0], 3
    table = CALC.tableau(lettres, G)
    ok(pa.serveur.abonnes, 'l\u2019écran de l\u2019enseignant·e ouvre un canal')
    ok('chrono part tout de suite' in ens.inner_text('#ens'), 'sous « Lancer la partie » : ce que fait le bouton (I13)')
    pa.capture(ens, 'enseignant-pret')
    codes_direct, codes_secours = codes_enseignant(ens)
    ok(len(codes_direct) == len(codes_secours) == 9 and not set(codes_direct.values()) & set(codes_secours.values()), 'en direct : codes de passage tirés du secret de l\u2019écran, et codes « jamais relié » à part')
    postes = {}
    for g in (1, 2, 3):
        p = pa.contexte(f'p{g}', calme=(g != 1))
        p.goto(BASE + f'binaire/?s={code}')
        if g == 1:
            pa.capture(p, 'td-entree', plein=False)
        p.fill('#champ-groupe', str(g))
        p.click('#td-entree button[type=submit]')
        pa.attendre(p, "!!document.getElementById('q1')")
        postes[g] = p
    v1 = valeurs(lettres, G, 1)
    tous = [valeurs(lettres, G, g) for g in (1, 2, 3)]
    secrets = [v['couleur']['reponse'] for v in tous] + [format(table['cle_finale'], 'b'), table['position'][0], 'M1'] + list(codes_direct.values())
    console_vide(postes[1], secrets, 'console au départ')
    # le faux TD : « À retenir », erreurs typiques, un coup de pouce par essai faux
    p1 = postes[1]
    ok('À retenir' in p1.text_content('.td-encadre') and '1\u00a0024' in p1.text_content('.td-encadre'), 'faux TD : un encadré « À retenir » (kilo = 1 000, kibi = 1 024) (I10)')
    ok('et l\u2019inverse' not in p1.inner_text('.td-criteres') and "et l'inverse" not in p1.inner_text('.td-criteres'), 'faux TD : le « Je sais » ne promet que ce que les questions font travailler (I10)')
    ok(p1.is_hidden('#q1 >> text=Un coup de pouce'), 'faux TD : aucun coup de pouce avant un essai')
    a = v1['td1']['a']
    p1.fill('#td-r1', str(a * 1024)); p1.click('#q1 .td-principal')
    ok('kibi' in p1.inner_text('#q1'), 'faux TD : ×1024 → retour « kibi »')
    p1.click('#q1 >> text=Un coup de pouce')
    noter(p1)
    ok(p1.is_visible('#q1 .td-aide >> nth=0') and p1.is_hidden('#q1 >> text=Un autre coup de pouce'), 'faux TD : un coup de pouce par essai faux (I2)')
    ok(str(v1['td1']['reponse']) not in p1.inner_text('#q1').replace('\u202f', '').replace(' ', '').split('Coupdepouce')[-1], 'faux TD : le coup de pouce ne donne pas la réponse (B2)')
    pa.capture(p1, 'td-erreur', plein=False)
    ens.click('text=Lancer la partie')
    pa.pause(ens, 300)
    for g in (1, 2, 3):
        jouer_td(pa, postes[g], tous[g - 1])
    pa.capture(p1, 'td-fini', plein=False)
    pa.attendre(p1, "document.body.classList.contains('ex-deregle') || !!document.querySelector('.ex-bascule')", quoi='dérèglement')
    p1.wait_for_timeout(900)
    pa.capture(p1, 'bascule-deregle', plein=False)
    pa.attendre(p1, "!!document.querySelector('.ex-bascule .ap-bt:not([hidden])')", 20, 'message du Margouillat')
    pa.capture(p1, 'bascule-message', plein=False)
    ok('Ne dites rien au prof' in p1.inner_text('.ex-bascule'), 'bascule : le message du Margouillat')
    for g in (1, 2, 3):
        ouvrir_dossier(pa, postes[g])
    ok(re.search(r'\d\d:\d\d', p1.inner_text('#ex-chrono')) is not None, 'le compte à rebours apparaît à la bascule')

    # verrou 1 : la trace visible (I8), le second chemin (I9), les erreurs et les indices
    rgb = v1['couleur']['rgb']
    ok(p1.evaluate("document.querySelector('.ex-photo-marg .ex-marg-corps').getAttribute('style')").replace(' ', '') == f'fill:rgb({rgb[0]},{rgb[1]},{rgb[2]});', 'verrou 1 : la couleur est écrite en rgb() dans le style')
    ok(p1.is_visible('.ex-trace') and 'code de cette page' in p1.inner_text('.ex-trace'), 'verrou 1 : une trace visible mène au code de la page, et reste à l\u2019écran (I8)')
    ok(p1.evaluate("getComputedStyle(document.querySelector('.ex-invisible-marg')).color === getComputedStyle(document.querySelector('.ex-photo-marg')).backgroundColor"), 'verrou 1 : le texte caché a la couleur du cadre')
    sel = p1.evaluate("() => { const f = document.querySelector('.ex-photo-marg'); getSelection().selectAllChildren(f); const t = getSelection().toString(); getSelection().removeAllRanges(); return t; }")
    ok(f'rgb({rgb[0]}, {rgb[1]}, {rgb[2]})' in sel, 'verrou 1 : sans inspecteur, sélectionner le cadre montre le style (I9, essayé)')
    ok(v1['couleur']['reponse'].lower() not in p1.content().lower(), 'verrou 1 : le mot de passe n\u2019est pas dans la page')
    soumettre(pa, p1)
    ok('Écris d\u2019abord une réponse' in texte(p1) and 'indice' not in p1.inner_text('.ex-retour'), 'verrou 1 : un envoi vide ne compte pas, sans inviter à tricher')
    ok(p1.is_hidden('.ex-bt-indice'), 'verrou 1 : aucun indice avant un premier essai')
    p1.fill('#rep-couleur', f'{rgb[0]} {rgb[1]} {rgb[2]}'); soumettre(pa, p1)
    ok('en décimal' in texte(p1), 'verrou 1 : rgb décimal → retour « en décimal »')
    ok(indices_ouverts(pa, p1) == 1, 'verrou 1 : un essai faux, un indice (I2)')
    faux = v1['couleur']['reponse'][:3] + ('00' if v1['couleur']['reponse'][3:5] != '00' else '11') + v1['couleur']['reponse'][5:]
    p1.fill('#rep-couleur', faux); soumettre(pa, p1)
    ok('Rouge : juste' in texte(p1) and 'Vert : pas encore' in texte(p1), 'verrou 1 : retour composante par composante')
    sans_zero = v1['couleur']['reponse'][1:].lstrip('0') if v1['couleur']['reponse'][1] == '0' else v1['couleur']['reponse'][2:]
    p1.fill('#rep-couleur', '#' + sans_zero); soumettre(pa, p1)
    ok('zéro devant' in texte(p1), 'verrou 1 : cinq chiffres → « un zéro devant » (I6)')
    ok(indices_ouverts(pa, p1) == 3 and p1.is_hidden('.ex-bt-indice'), 'verrou 1 : trois essais faux, trois indices, puis plus rien')
    ok('Si l\u2019inspecteur ne s\u2019ouvre pas' in p1.inner_text('.ex-aide') and '#' + ''.join(f'{x:02X}' for x in CALC.exemples_partie(lettres, G)['couleur']) in p1.inner_text('.ex-aide'), 'verrou 1 : l\u2019indice 2 donne un second chemin ; l\u2019exemple est celui de calculer.py')
    sans_reponse_de_la_partie(p1, table, 'verrou 1')
    pa.capture(p1, 'verrou1-indices')
    jouer_couleur(pa, p1, v1)
    for g in (2, 3):
        jouer_couleur(pa, postes[g], tous[g - 1])

    # verrou 2 : les mains
    x = v1['mains']['reponse']
    legendes = [int(t) for t in p1.locator('.ex-legende').all_inner_texts() if t.strip().isdigit()]
    ok(not set(legendes[1:]) & {v['mains']['reponse'] for v in tous}, f'verrou 2 : la seconde légende n\u2019est la réponse d\u2019aucun groupe (I4) {legendes}')
    pa.capture(p1, 'verrou2-mains')
    p1.fill('#rep-mains', str(bin(x).count('1'))); soumettre(pa, p1)
    ok('compté les doigts' in texte(p1), 'verrou 2 : compter les doigts → retour')
    p1.fill('#rep-mains', format(x, 'b')); soumettre(pa, p1)
    ok('en binaire' in texte(p1), 'verrou 2 : la bonne réponse en binaire → « en binaire » (I6, R27)')
    p1.fill('#rep-mains', '40'); soumettre(pa, p1)
    ok(indices_ouverts(pa, p1) == 3, 'verrou 2 : trois essais faux, trois indices')
    ok('= 13.' in p1.inner_text('.ex-aide'), 'verrou 2 : l\u2019exemple est 13 (jamais une réponse : B1)')
    sans_reponse_de_la_partie(p1, table, 'verrou 2')
    pa.capture(p1, 'verrou2-indices')
    jouer_mains(pa, p1, v1)
    ok('Nombre gardé' in p1.inner_text('#ex-carnet'), 'verrou 2 : le nombre gardé est dans le carnet')
    for g in (2, 3):
        jouer_mains(pa, postes[g], tous[g - 1])

    # verrou 3 : la fresque
    t1 = morceaux_de(table, 1)
    ok('Aucun autre groupe' in p1.inner_text('#ex-classe') and 'ouvert pour' not in p1.inner_text('#ex-classe'), 'verrou 3 : « La classe » ne dit pas le verrou ouvert (B3)')
    soumettre(pa, p1)
    ok('toute blanche' in texte(p1) and p1.is_hidden('.ex-bt-indice'), 'verrou 3 : bande vide → retour, sans compter comme un essai (suite 9)')
    p1.locator('.ex-pixel').first.click(); soumettre(pa, p1)
    ok('pixel' in texte(p1), 'verrou 3 : pixels faux → nombre de pixels à revoir par ligne')
    p1.locator('.ex-pixel').nth(1).click(); soumettre(pa, p1)
    p1.locator('.ex-pixel').nth(2).click(); soumettre(pa, p1)
    ok(indices_ouverts(pa, p1) == 3, 'verrou 3 : trois essais faux, trois indices')
    ok('9D3B' in p1.inner_text('.ex-aide') and 'D = 13' in p1.inner_text('.ex-aide'), 'verrou 3 : exemples hors de la fresque (D, 9D3B)')
    jouer_fresque(pa, postes[2], sorted(morceaux_de(table, 2)['fresque'].items()))
    pa.attendre(p1, "document.getElementById('ex-classe').innerText.includes('A déjà rendu son morceau')", quoi='B3 : « a déjà rendu son morceau »')
    ok('ouvert' not in p1.inner_text('#ex-classe'), 'verrou 3 : un morceau rendu n\u2019est pas dit « ouvert » (B3, R26)')
    jouer_fresque(pa, p1, sorted(t1['fresque'].items()))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Ton morceau est juste')", quoi='fresque rendue (attente)')
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('a compté ton morceau')", quoi='R26 : « compté » quand l\u2019écran l\u2019a compté')
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('N\u2019ont pas encore rendu leur morceau')", quoi='liste des groupes qui n\u2019ont pas encore rendu')
    ok('reçu' not in texte(p1).lower(), 'en direct : pas de reçu à dicter')
    pa.capture(p1, 'verrou3-attente')
    pa.capture(ens, 'enseignant-fresque')
    sans_phrase_interdite(p1, ['direct'], 'poste en direct, morceau rendu')
    sans_phrase_interdite(ens, ['direct'], 'écran de l\u2019enseignant·e en direct', '#ens')
    jouer_fresque(pa, postes[3], sorted(morceaux_de(table, 3)['fresque'].items()))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='fresque ouverte')
    pa.capture(p1, 'verrou3-fresque')
    for g in (1, 2, 3):
        suivant(pa, postes[g])

    # verrou 4 : le déluge (chaque groupe a un caractère accentué) ; la casse compte (B4, R27)
    car1 = [c for _, c in sorted(t1['deluge'].items())]
    ok(any(len(c.encode()) > 1 for c in car1), 'verrou 4 : le groupe 1 a un caractère accentué (I5)')
    jouer_deluge(pa, p1, ['E' if c == 'É' else c for c in car1])
    ok('un seul caractère' in texte(p1), 'verrou 4 : « E » pour « É » → deux octets, un seul caractère')
    indices_ouverts(pa, p1)
    i1 = p1.locator('.ex-indice').first.inner_text()
    ok('plus d\u2019octets que de cases' in i1 and 'accent' not in i1, 'verrou 4 : l\u2019indice 1 parle de ce qu\u2019on voit, pas d\u2019un accent invisible (I11)')
    jouer_deluge(pa, p1, [c.lower() for c in car1])
    ok('majuscule près' in texte(p1) and 'La fresque' not in texte(p1) and 'Ton morceau' not in texte(p1), 'verrou 4 : en minuscules → refusé, retour « à la majuscule près » (B4, R27)')
    p1.query_selector_all('.ex-case')[0].fill('?'); soumettre(pa, p1)
    ok(indices_ouverts(pa, p1) == 3, 'verrou 4 : trois indices')
    ok('6F 6B 21' in p1.inner_text('.ex-aide') and 'C5 93' in p1.inner_text('.ex-aide') and '4F 4B' not in p1.inner_text('.ex-aide'), 'verrou 4 : exemples hors du message (ok!, œ), plus de « 4F 4B » (N2)')
    pa.capture(p1, 'verrou4-deluge')
    jouer_deluge(pa, p1, car1)
    for g in (2, 3):
        jouer_deluge(pa, postes[g], [c for _, c in sorted(morceaux_de(table, g)['deluge'].items())])
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Le message est complet')", quoi='déluge ouvert')
    ok(CALC.MESSAGE in p1.inner_text('.ex-message-final'), 'verrou 4 : le message assemblé')
    pa.capture(p1, 'verrou4-message')
    for g in (1, 2, 3):
        suivant(pa, postes[g])

    # verrou 5 : chaque groupe a un octet négatif (I5)
    pos1 = t1['position']
    k_neg = min(k for k, v in pos1.items() if v < 0)
    p1.fill(f'#oct-{k_neg}', str(pos1[k_neg] + 256))
    for k, val in pos1.items():
        if k != k_neg:
            p1.fill(f'#oct-{k}', str(val))
    soumettre(pa, p1)
    ok('sans signe' in texte(p1), 'verrou 5 : lecture sans signe → retour')
    p1.fill(f'#oct-{k_neg}', str(-pos1[k_neg])); soumettre(pa, p1)
    ok('négatif' in texte(p1), 'verrou 5 : le bon nombre sans son signe → « négatif »')
    indices_ouverts(pa, p1)
    sans_reponse_de_la_partie(p1, table, 'verrou 5 (octets)')
    pa.capture(p1, 'verrou5-octets')
    jouer_position(pa, p1, {k: str(v).replace('-', '\u2212') for k, v in pos1.items()})
    for g in (2, 3):
        jouer_position(pa, postes[g], morceaux_de(table, g)['position'])
    pa.attendre(p1, "!!document.getElementById('rep-lat')", quoi='position ouverte')
    lat, lon = table['position']
    p1.fill('#rep-lat', lat.lstrip('-')); p1.fill('#rep-lon', lon); soumettre(pa, p1); pa.pause(p1, 400)
    ok('signe' in texte(p1), 'verrou 5 : latitude positive → retour sur le signe')
    p1.fill('#rep-lat', lon); p1.fill('#rep-lon', lat); soumettre(pa, p1); pa.pause(p1, 400)
    ok('inversées' in texte(p1), 'verrou 5 : latitude et longitude inversées → retour')
    indices_ouverts(pa, p1)
    sans_reponse_de_la_partie(p1, table, 'verrou 5 (position)')
    jouer_coffre(pa, p1, lat, lon)
    p1.wait_for_timeout(4200)
    pa.capture(p1, 'verrou5-plan')
    ok('M1' in texte(p1), 'verrou 5 : le coffre ouvert montre la salle')
    for g in (2, 3):
        jouer_coffre(pa, postes[g], lat, lon)
    for g in (1, 2, 3):
        suivant(pa, postes[g], 'Aller au boîtier')

    # verrou 6 : la clé
    cle = table['cle_finale']
    gardes = CALC.valeurs_classe(lettres, G)
    for essai, attendu_txt, quoi in (
            (str(cle), 'en décimal', 'la bonne somme en décimal'),
            (format(cle, 'X'), 'en hexadécimal', 'la bonne somme en hexadécimal (R27)'),
            (format(cle - 126, 'b'), 'la valeur des deux octets de la salle', 'sans la salle'),
            (format(cle - gardes[0] - gardes[2], 'b'), 'trop petite. Vérifie le nombre de chaque groupe', 'deux nombres gardés oubliés : ne tranche pas'),
            (format(cle - 32, 'b'), 'trop petite. Vérifie le nombre de chaque groupe', 'une retenue oubliée (−32) : ne tranche pas (N1)'),
            (format(cle - 64, 'b'), 'trop petite. Vérifie le nombre de chaque groupe', 'une retenue oubliée (−64) (N1)'),
            (format(cle - 128, 'b'), 'trop petite. Vérifie le nombre de chaque groupe', 'une retenue oubliée (−128) (N1)'),
            (format(cle + 32, 'b'), 'minuscules', 'trop grande de 32 : minuscules OU retenue, les deux dits (N1)'),
            (format(cle + 64, 'b'), 'trop grande. Vérifie les deux octets', 'une retenue en trop (+64) (N1)'),
            (format(cle + 1, 'b'), 'trop grande. Vérifie les deux octets', 'une erreur non reconnue : le retour n\u2019affirme rien')):
        p1.fill('#rep-cle', essai); soumettre(pa, p1)
        r = p1.inner_text('.ex-retour')
        ok(attendu_txt in r and 'Il manque' not in r and 'colonne par colonne' not in r, f'verrou 6 : {quoi} → « {attendu_txt} »')
    # un nombre hexadécimal lu comme un décimal (si un groupe a un nombre gardé en hexadécimal fait de chiffres)
    for g in range(1, G + 1):
        gv = valeurs(lettres, G, g)['garde']
        texte_h = format(gv['nombre'], '02X')
        if gv['base'] == 'hexadécimal' and texte_h.isdigit() and int(texte_h) != gv['nombre']:
            p1.fill('#rep-cle', format(cle - gv['nombre'] + int(texte_h), 'b')); soumettre(pa, p1)
            r = p1.inner_text('.ex-retour')
            ok('Il manque' not in r and 'trop' in r, f'verrou 6 : le nombre {texte_h} (hexadécimal) lu comme un décimal → « {r[:60]}… »')
            break
    indices_ouverts(pa, p1)
    ok('= 124 =' in p1.inner_text('.ex-aide'), 'verrou 6 : l\u2019exemple (124) n\u2019est jamais une clé')
    sans_reponse_de_la_partie(p1, table, 'verrou 6')
    pa.capture(p1, 'verrou6-indices')
    jouer_cle(pa, p1, format(cle, 'b'))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Ta clé est la bonne')", quoi='clé juste, attente')
    jouer_cle(pa, postes[2], '0b' + format(cle, 'b'))
    jouer_cle(pa, postes[3], ' '.join(re.findall('.{1,4}', format(cle, '012b'))))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='finale (0b… accepté)')
    ok('jamais eu de bombe' in texte(p1), 'finale : « C\u2019était un jeu »')
    pa.capture(p1, 'finale')
    pa.attendre(ens, "document.getElementById('ens').innerText.includes('Partie finie')", quoi='chrono : « Partie finie »')
    pa.capture(ens, 'enseignant-fin')
    ok('désamorcé par toute la classe' in ens.inner_text('#ens'), 'l\u2019écran de l\u2019enseignant·e voit la fin')
    # ce qui est passé sur le canal : des numéros et de l'avancement, des empreintes ; jamais une réponse ni un code
    envois = []
    for g in (1, 2, 3):
        envois += postes[g].evaluate('window.__fauxTempsReel.envois')
    ok(all(m.get('t') in ('rendu', 'bonjour') for m in envois), 'les postes n\u2019envoient que « rendu » et « bonjour »')
    tout = json.dumps([m for _, m in pa.serveur.diffusions])
    # la clé binaire peut se lire par hasard dans les suites de bits de l'état (cov, m) : on la cherche comme valeur entière
    ok(lat not in tout and v1['couleur']['reponse'] not in tout and f'"{format(cle, "b")}"' not in tout and f':{cle},' not in tout, 'aucune réponse ne passe sur le canal')
    ok(not any(c in tout for c in codes_direct.values()) and '"pc"' in tout, 'les codes de passage ne passent pas sur le canal : seulement leurs empreintes')
    cli = p1.evaluate('window.__fauxTempsReel.clients')
    ok(cli and cli[0]['apikey'].startswith('sb_publishable_'), 'la clé envoyée est la clé « publishable »')
    r29(table, 'partie à 3 groupes')
    console_vide(postes[2], [v['couleur']['reponse'] for v in (tous[0], tous[2])] + [format(table['cle_finale'], 'b')] + list(codes_direct.values()), 'console en fin de partie (groupe 2)', stockage=False)
    pa.fermer()


# ── Scénario B : 8 groupes, les pannes ─────────────────────────────────────
def scenario_B(pw, srv, args):
    print('Scénario B : 8 groupes, en direct, avec pannes', flush=True)
    pa = Partie(pw, srv, args, 'B')
    ens = pa.contexte('ens', largeur=1920, hauteur=1080)
    ens.goto(BASE + 'binaire/enseignant.html')
    ens.select_option('#r-groupes', '8')
    ens.select_option('#r-duree', '20')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    lettres, G = code.split('-')[0], 8
    table = CALC.tableau(lettres, G)
    postes = {}
    for g in range(1, 9):
        p = pa.contexte(f'p{g}', largeur=1920 if g == 1 else 1280, hauteur=1080 if g == 1 else 720, theme='dark' if g == 2 else 'light')
        p.goto(BASE + f'binaire/?s={code}&g={g}')
        pa.attendre(p, "!!document.getElementById('q1')")
        postes[g] = p
    pa.attendre(ens, "document.querySelectorAll('.ex-table-groupes tbody tr').length === 8 && ![...document.querySelectorAll('.ex-table-groupes tbody td:nth-child(2)')].some(t => t.textContent === 'pas vu')", quoi='8 postes en ligne')
    ok(ens.locator('.ex-champ-recu').count() == 0, 'en direct : pas de champ « Reçu » pour un poste relié (suite 10)')
    pa.capture(ens, 'enseignant-8-postes')
    ens.click('text=Lancer la partie')
    for g in range(1, 8):
        jouer_td(pa, postes[g], valeurs(lettres, G, g))
    pa.pause(ens, 400)
    ens.click('text=Déclencher la bascule maintenant')
    for g in range(1, 9):
        ouvrir_dossier(pa, postes[g])
    ok(postes[8].is_visible('#ex-scene'), 'groupe 8 : bascule forcée sans avoir fini le TD')
    # R26 : l'enseignant·e valide le verrou 1 du groupe 8 : le message dit lequel, et le verrou affiché est le suivant
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(7).locator('text=Valider l\u2019étape à la main').click()
    pa.attendre(postes[8], "document.getElementById('ex-scene').innerText.includes('compte le verrou 1 comme ouvert')", quoi='R26 : validation à la main dite')
    ok('Les mains' in texte(postes[8]) and 'Ce verrou a été ouvert' not in texte(postes[8]), 'validation à la main : « le verrou 1 », en tête du verrou 2 (B3)')
    pa.capture(postes[8], 'valide-a-la-main', plein=False)
    for g in range(1, 8):
        jouer_couleur(pa, postes[g], valeurs(lettres, G, g))
    postes[3].reload()
    pa.attendre(postes[3], "!!document.getElementById('rep-mains')", quoi='groupe 3 rechargé : reprend au verrou 2')
    ok('verrou 2' in postes[3].inner_text('#ex-scene').lower(), 'rechargement : même verrou, mêmes valeurs')
    pa.serveur.deconnecter('p4'); postes[4].close()
    pa.pause(ens, 300)
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(3).locator('text=Valider l\u2019étape à la main').click()
    for g in (1, 2, 3, 5, 6, 7, 8):
        jouer_mains(pa, postes[g], valeurs(lettres, G, g))
    p4 = pa.contexte('p4b')
    p4.goto(BASE + f'binaire/?s={code}')
    p4.fill('#champ-groupe', '4'); p4.click('#td-entree button[type=submit]')
    pa.attendre(p4, "!!document.querySelector('.ex-bascule .ap-bt:not([hidden])') || !!document.getElementById('ex-scene')", quoi='p4 rejoint')
    if p4.query_selector('.ex-bascule'):
        p4.click('.ex-bascule .ap-bt')
    pa.attendre(p4, "document.getElementById('ex-scene') && document.getElementById('ex-scene').innerText.toLowerCase().includes('verrou 3')", quoi='p4 repris au verrou 3')
    ok('verrou 3' in p4.inner_text('#ex-scene').lower(), 'reprise sur un autre ordinateur : au verrou 3, par l\u2019état de la classe')
    postes[4] = p4
    pa.capture(p4, 'reprise-autre-poste', plein=False)
    # R26 : le morceau du groupe 8 validé à la main
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(7).locator('text=Valider l\u2019étape à la main').click()
    pa.attendre(postes[8], "document.getElementById('ex-scene').innerText.includes('compté par l\u2019écran de ton enseignant')", quoi='R26 : morceau validé à la main, dit')  # le message du verrou le dit (plus de note en double)
    t8 = texte(postes[8])
    ok('Ton morceau est juste' not in t8 and 'compté par l\u2019écran de ton enseignant' in t8 and 'montre comment tu as fait' not in t8, 'fresque validée à la main : ni « juste » ni « montre comment tu as fait », mais « compté par l\u2019écran » (R26)')
    pa.attendre(postes[5], "document.getElementById('ex-classe').innerText.includes('A déjà rendu son morceau : le groupe 8')", quoi='B3 : les autres lisent « a rendu son morceau »')
    for g in (1, 2, 3, 4, 5, 7):
        jouer_fresque(pa, postes[g], sorted(morceaux_de(table, g)['fresque'].items()))
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(5).locator('button:text-is("Retirer")').click()
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Décoder le morceau du groupe 6')", quoi='morceau orphelin proposé')
    pa.capture(postes[1], 'orphelin-propose', plein=False)
    postes[1].click('text=Décoder le morceau du groupe 6')
    jouer_fresque(pa, postes[1], sorted(morceaux_de(table, 6)['fresque'].items()))
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='fresque ouverte après l\u2019orphelin')
    ok(True, 'groupe retiré : son morceau pris par un autre, la fresque s\u2019ouvre')
    pa.capture(postes[1], 'fresque-1920', plein=False)
    pa.capture(postes[2], 'fresque-obscur')
    actifs = [1, 2, 3, 4, 5, 7, 8]
    for g in actifs:
        suivant(pa, postes[g])
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(7).locator('text=Valider l\u2019étape à la main').click()
    pa.attendre(postes[8], "document.getElementById('ex-scene').innerText.includes('compté par l\u2019écran de ton enseignant')", quoi='R26 : déluge validé à la main')
    ok('Ton morceau est juste' not in texte(postes[8]), 'déluge validé à la main : le groupe lit « compté par l\u2019écran », pas « juste » (R26)')
    for g in actifs[:-1]:
        jouer_deluge(pa, postes[g], [c for _, c in sorted(morceaux_de(table, g)['deluge'].items())])
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Décoder le morceau du groupe 6')", quoi='orphelin déluge')
    postes[1].click('text=Décoder le morceau du groupe 6')
    jouer_deluge(pa, postes[1], [c for _, c in sorted(morceaux_de(table, 6)['deluge'].items())])
    for g in actifs:
        suivant(pa, postes[g])
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(7).locator('text=Valider l\u2019étape à la main').click()
    pa.attendre(postes[8], "document.getElementById('ex-scene').innerText.includes('compté par l\u2019écran de ton enseignant')", quoi='R26 : position validé à la main')
    ok('Ton morceau est juste' not in texte(postes[8]), 'position validé à la main : le groupe lit « compté par l\u2019écran », pas « juste » (R26)')
    for g in actifs[:-1]:
        jouer_position(pa, postes[g], morceaux_de(table, g)['position'])
    # à 8 groupes, chaque paire d'octets a deux groupes (une sécurité) : le morceau du groupe 6 n'est orphelin
    # que si son autre tenant est retiré aussi
    tenus = set().union(*(CALC.repartition(5, lettres, G, g) for g in actifs))
    if not set(CALC.repartition(5, lettres, G, 6)) <= tenus:
        pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Décoder le morceau du groupe 6')", quoi='orphelin position')
        postes[1].click('text=Décoder le morceau du groupe 6')
        jouer_position(pa, postes[1], morceaux_de(table, 6)['position'])
    else:
        ok(True, 'position : le morceau du groupe 6 a un autre tenant, rien n\u2019est orphelin')
    lat, lon = table['position']
    for g in actifs:
        jouer_coffre(pa, postes[g], lat, lon)
    postes[2].wait_for_timeout(4200)
    pa.capture(postes[2], 'plan-obscur')
    for g in actifs:
        suivant(pa, postes[g], 'Aller au boîtier')
    # codes de passage en direct : un code « jamais relié » ne marche pas sur un poste relié ; un vrai code, si
    p3 = postes[3]
    direct, secours = codes_enseignant(ens)
    p3.fill('#ex-passage', secours['Verrou 1, la couleur (après le faux TD)']); p3.click('.ex-passage button')
    pa.attendre(p3, "document.querySelector('.ex-passage').innerText.includes('n\u2019ouvre rien')", quoi='code « sans réseau » refusé sur un poste relié')
    p3.fill('#ex-passage', direct['Verrou 1, la couleur (après le faux TD)']); p3.click('.ex-passage button')
    pa.attendre(p3, "document.querySelector('.ex-passage').innerText.includes('déjà passé cette porte')", quoi='R26 : vrai code, porte déjà passée')
    ok('Le boîtier' in texte(p3), 'un code de passage ne fait jamais reculer')
    # le chrono arrive à zéro : prolongation, rien n'explose
    for _ in range(21):
        ens.click('button:text-is("\u2212 1 min")')
    pa.pause(ens, 2500)
    ok('Prolongation' in postes[1].inner_text('#ex-chrono'), 'chrono à zéro : les postes passent en prolongation')
    ok('Prolongation' in ens.inner_text('#ens'), 'chrono à zéro : l\u2019écran de l\u2019enseignant·e aussi')
    pa.capture(postes[1], 'prolongation', plein=False)
    pa.capture(ens, 'enseignant-prolongation')
    garde6 = ens.locator('.ex-table-groupes tbody tr').nth(5).inner_text()
    g6 = CALC.valeurs_groupe(lettres, G, 6)['garde']
    t6 = {'hexadécimal': format(g6['nombre'], '02X'), 'binaire': format(g6['nombre'], '05b'), 'décimal': str(g6['nombre'])}[g6['base']]
    ok('retiré' in garde6 and t6 in garde6, 'groupe retiré : son nombre gardé est montré à l\u2019enseignant·e')
    # projection : ni idée à trouver, ni retard par groupe (I7)
    ens.click('text=Projeter (sans codes ni réglages)')
    pa.pause(ens, 300)
    proj = ens.inner_text('body')
    ok('Codes de passage' not in proj and 'Groupe ' not in proj and 'manquent' not in proj, 'projection : ni codes, ni actions, ni ligne par groupe (I7)')
    ok(not re.search(r'ASCII|complément|binaire sur les doigts|UTF', proj), 'projection : aucune idée à trouver n\u2019est écrite (I7)')
    pa.capture(ens, 'enseignant-projection', plein=False)
    ens.click('text=Quitter la projection')
    # à 8 groupes, les erreurs de retenue au boîtier (N1) : jamais « il manque », jamais « majuscule » affirmé seul
    cv = table['cle_finale']
    for ecart, attendu_txt in ((-32, 'trop petite. Vérifie le nombre de chaque groupe'), (-64, 'trop petite. Vérifie le nombre de chaque groupe'),
                               (-128, 'trop petite. Vérifie le nombre de chaque groupe'), (32, 'Sinon, vérifie tes retenues'), (64, 'trop grande. Vérifie les deux octets')):
        jouer_cle(pa, postes[5], format(cv + ecart, 'b'))
        r = postes[5].inner_text('.ex-retour')
        ok(attendu_txt in r and 'Il manque' not in r, f'8 groupes, boîtier : retenue {ecart:+d} → « {r[:70]}… »')
    pa.capture(postes[5], 'boitier-retenue-8', plein=False)
    ens.once('dialog', lambda d: d.accept())
    ens.locator('.ex-table-groupes tbody tr').nth(7).locator('text=Valider l\u2019étape à la main').click()
    pa.attendre(postes[8], "document.getElementById('ex-scene').innerText.includes('compte le boîtier comme réussi pour ton groupe')", quoi='R26 : boîtier validé à la main')
    t8 = texte(postes[8]) + postes[8].inner_text('#ex-classe')
    ok('Ta clé est la bonne' not in t8 and 'montre comment' not in t8 and 'la clé n\u2019a pas été entrée sur ce poste' in t8, 'boîtier validé à la main : le groupe lit l\u2019état vrai (R26)')
    pa.capture(postes[8], 'boitier-valide-a-la-main', plein=False)
    cle = format(table['cle_finale'], 'b')
    for g in actifs[:-1]:
        jouer_cle(pa, postes[g], cle)
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='finale à 8 (7 actifs)')
    pa.attendre(postes[6], "!!document.getElementById('ex-scene') && document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='le groupe retiré voit aussi la fin (suite 3)')
    pa.capture(postes[1], 'finale-1920', plein=False)
    ok('Partie finie' in ens.inner_text('#ens') and 'Prolongation :' not in ens.inner_text('#ens-chrono-lib'), 'fin : « Partie finie », plus « Prolongation » (suite 9)')
    ok('7 groupes sur 7 ont la clé' not in ens.inner_text('#ens') and 'désamorcé par toute la classe' in ens.inner_text('#ens'), 'fin : l\u2019écran le dit')
    # l'écran de l'enseignant·e sur un téléphone : rien ne défile de côté (I13)
    ens.set_viewport_size({'width': 320, 'height': 900})
    pa.pause(ens, 300)
    ok(ens.evaluate('document.documentElement.scrollWidth') <= 320, f'écran de l\u2019enseignant·e à 320 px : pas de défilement de côté ({ens.evaluate("document.documentElement.scrollWidth")} px)')
    pa.capture(ens, 'enseignant-320')
    pa.fermer()


# ── Scénario C : sans réseau entre les postes ─────────────────────────────
def scenario_C(pw, srv, args):
    print('Scénario C : sans réseau', flush=True)
    pa = Partie(pw, srv, args, 'C')
    ens = pa.contexte('ens', largeur=1280, hauteur=900)
    ens.goto(BASE + 'binaire/enseignant.html')
    ens.select_option('#r-groupes', '2')
    ens.check('input[value=sans]')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    lettres, G = code.split('-')[0], 2
    table = CALC.tableau(lettres, G)
    ok('sansreseau' in ens.inner_text('.ex-ens-tete'), 'sans réseau : le lien des postes le dit')
    codes, secours = codes_enseignant(ens)
    ok(len(codes) == 9 and not secours and 'se calculent à partir du code' in ens.inner_text('details'), 'sans réseau : une seule liste de codes, et sa limite dite')
    ens.click('text=Lancer la partie')
    pa.pause(ens, 300)
    te = ens.inner_text('#ens')
    ok('Déclencher la bascule' not in te and 'bascule faite' not in te and 'chaque poste bascule seul' in te, 'sans réseau : l\u2019écran ne promet pas une bascule qu\u2019il ne peut pas faire (R26)')
    postes = {}
    for g in (1, 2):
        p = pa.contexte(f'p{g}', largeur=768, hauteur=1024)
        p.goto(BASE + f'binaire/?s={code}&sansreseau&g={g}')
        pa.attendre(p, "!!document.getElementById('q1')")
        postes[g] = p
    ok(not pa.serveur.abonnes, 'sans réseau : aucun canal ouvert')
    pa.capture(postes[1], 'td-768', plein=False)
    for g in (1, 2):
        jouer_td(pa, postes[g], valeurs(lettres, G, g))
        ouvrir_dossier(pa, postes[g])
    ok('sans réseau' in postes[1].inner_text('#ex-mode').lower(), 'sans réseau : l\u2019écran le dit')
    ok('écran de l\u2019enseignant' in postes[1].inner_text('#ex-chrono'), 'sans réseau : le temps est sur l\u2019écran de l\u2019enseignant·e')
    for g in (1, 2):
        v = valeurs(lettres, G, g)
        jouer_couleur(pa, postes[g], v); jouer_mains(pa, postes[g], v)
        jouer_fresque(pa, postes[g], sorted(morceaux_de(table, g)['fresque'].items()))
    ok('n\u2019est compté qu\u2019une fois ton reçu tapé' in texte(postes[1]), 'sans réseau : le morceau n\u2019est pas dit « compté » (R26)')
    recu = postes[1].inner_text('.ex-recu').split(':')[-1].strip()
    pa.capture(postes[1], 'attente-768')
    ens.locator('.ex-champ-recu').nth(0).fill(recu)
    ens.locator('.ex-recu-form button').nth(0).click()
    pa.pause(ens, 200)
    ok('dernier morceau compté par cet écran : Verrou 3' in ens.locator('.ex-table-groupes tbody tr').nth(0).inner_text(), 'sans réseau : le reçu dicté valide le morceau')
    porte = codes['Verrou 3 : la fresque assemblée']
    for g in (1, 2):
        postes[g].fill('#ex-passage', porte.lower()); postes[g].click('.ex-passage button')
        pa.attendre(postes[g], "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='code de passage → fresque')
    postes[1].fill('#ex-passage', 'ZZZZ'); postes[1].click('.ex-passage button')
    pa.attendre(postes[1], "document.querySelector('.ex-passage').innerText.includes('n\u2019ouvre rien')", quoi='code de passage faux → refusé')
    porte5 = codes['Verrou 5 : les huit octets assemblés (pour le verrou 6, la classe retape la position)']
    postes[2].fill('#ex-passage', porte5); postes[2].click('.ex-passage button')
    pa.attendre(postes[2], "!!document.getElementById('rep-lat')", quoi='code de passage → position assemblée')
    lat, lon = table['position']
    jouer_coffre(pa, postes[2], lat, lon)
    suivant(pa, postes[2], 'Aller au boîtier')
    jouer_cle(pa, postes[2], format(table['cle_finale'], 'b'))
    pa.attendre(postes[2], "document.getElementById('ex-scene').innerText.includes('Ta clé est la bonne')", quoi='clé juste, sans réseau')
    ok('Désamorcée' not in texte(postes[2]) and 'Ton reçu' in texte(postes[2]), 'sans réseau : la clé d\u2019un groupe n\u2019annonce pas la fin de la classe (R26) ; reçu à dicter')
    recu6 = postes[2].inner_text('.ex-recu').split(':')[-1].strip()
    ens.locator('.ex-champ-recu').nth(1).fill(recu6); ens.locator('.ex-recu-form button').nth(1).click()
    pa.pause(ens, 200)
    ok('clé comptée par cet écran' in ens.locator('.ex-table-groupes tbody tr').nth(1).inner_text(), 'sans réseau : le reçu de la clé est compté')
    postes[2].fill('#ex-passage', codes['La fin, quand toute la classe a la clé (sans réseau)']); postes[2].click('.ex-passage button')
    pa.attendre(postes[2], "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='code « La fin » → finale sans réseau')
    pa.capture(postes[2], 'finale-768')
    pa.fermer()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--captures')
    ap.add_argument('--site')
    ap.add_argument('--seul')
    ap.add_argument('--codes', type=int, default=1500, help='codes de partie pour la règle R25 (scénario J)')
    args = ap.parse_args()
    if args.captures:
        os.makedirs(args.captures, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', RACINE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        with sync_playwright() as pw:
            for nom, f in (('J', scenario_J), ('A', scenario_A), ('B', scenario_B), ('C', scenario_C), ('E', scenario_E), ('R', scenario_R)):
                if args.seul and args.seul != nom:
                    continue
                f(pw, srv, args)
    finally:
        srv.terminate()
    fautes = [q for c, q in CONTROLES if not c]
    print(f'\n{len(CONTROLES) - len(fautes)} contrôles sur {len(CONTROLES)} ; erreurs JavaScript : {len(ERREURS)}')
    for e in ERREURS:
        print('  JS :', e)
    sys.exit(1 if fautes or ERREURS else 0)


if __name__ == '__main__':
    main()
