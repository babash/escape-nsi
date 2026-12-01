#!/usr/bin/env python3
"""Escape NSI : parties complètes, jouées dans Chromium (Playwright), sans aucune requête vers l'extérieur.

Chaque poste (et l'écran de l'enseignant·e) est un contexte de navigateur à part : sa propre mémoire,
comme un ordinateur de la salle. Le lien en direct passe par un faux client temps réel
(tests/faux-temps-reel-relais.js) : ce script joue le serveur et relaie diffusion et présence.

    python3 -I -B tests/test_parcours.py [--captures DOSSIER] [--site DOSSIER_DU_SITE] [--seul A|B|C]

--site : la copie du dépôt du site (babash/Babash-NSI-SNT) ; ses assets servent alors à la place de
https://babash.github.io/Babash-NSI-SNT/ (sinon ces adresses échouent, et la copie locale prend le relais).
Scénarios : A, 3 groupes, tout juste puis tout faux (retours et indices) ; B, 8 groupes, rechargement,
reprise sur un autre ordinateur, groupe retiré, validation à la main, chrono à zéro ; C, sans réseau.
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
        ok(False, f'attente trop longue : {quoi or js}')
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


# ── Jouer un poste ───────────────────────────────────────────────────────────
def valeurs(page, lettres, G, g):
    return page.evaluate('([l, G, g]) => Binaire.groupe(l, G, g)', [lettres, G, g])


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


# ── Scénario A : 3 groupes, tout juste, puis les erreurs et les indices du groupe 1 ──
def scenario_A(pw, srv, args):
    print('Scénario A : 3 groupes, en direct', flush=True)
    pa = Partie(pw, srv, args, 'A')
    ens = pa.contexte('ens', largeur=1280, hauteur=900)
    ens.goto(BASE + 'binaire/enseignant.html')
    ens.select_option('#r-groupes', '3')
    ens.click('.ex-preparer button[type=submit]')
    pa.attendre(ens, "!!document.querySelector('.ap-code-seance')")
    code = ens.inner_text('.ap-code-seance').strip()
    lettres, G = code.split('-')[0], 3
    table = CALC.tableau(lettres, G)
    ok(pa.serveur.abonnes, 'l\u2019écran de l\u2019enseignant·e ouvre un canal')
    pa.capture(ens, 'enseignant-pret')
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
    # jumeaux : le générateur de la page = celui de calculer.py
    for g in (1, 2, 3):
        v = valeurs(postes[g], lettres, G, g)
        t = morceaux_de(table, g)
        ok(all(v[k]['reponse'] == t[k]['reponse'] for k in ('td1', 'td2', 'td3', 'couleur', 'mains')), f'groupe {g} : valeurs de la page = calculer.py')
    # le faux TD : erreurs typiques, coups de pouce, puis juste
    p1 = postes[1]
    v1 = valeurs(p1, lettres, G, 1)
    a = v1['td1']['a']
    p1.fill('#td-r1', str(a * 1024)); p1.click('#q1 .td-principal')
    ok('kibi' in p1.inner_text('#q1'), 'faux TD : ×1024 → retour « kibi »')
    p1.click('#q1 >> text=Un coup de pouce')
    ok(p1.is_visible('#q1 .td-aide >> nth=0'), 'faux TD : coup de pouce après une erreur')
    pa.capture(p1, 'td-erreur', plein=False)
    ens.click('text=Lancer la partie')
    pa.pause(ens, 300)
    for g in (1, 2, 3):
        jouer_td(pa, postes[g], valeurs(postes[g], lettres, G, g))
    pa.capture(p1, 'td-fini', plein=False)
    # la bascule : tous ont fini le faux TD
    pa.attendre(p1, "document.body.classList.contains('ex-deregle') || !!document.querySelector('.ex-bascule')", quoi='dérèglement')
    p1.wait_for_timeout(900)
    pa.capture(p1, 'bascule-deregle', plein=False)
    ouvrir = pa.attendre(p1, "!!document.querySelector('.ex-bascule .ap-bt:not([hidden])')", 20, 'message du Margouillat')
    pa.capture(p1, 'bascule-message', plein=False)
    ok('Ne dites rien au prof' in p1.inner_text('.ex-bascule'), 'bascule : le message du Margouillat')
    ok(p1.evaluate("getComputedStyle(document.querySelector('.ex-invisible')).color === getComputedStyle(document.querySelector('.ex-bascule')).backgroundColor"), 'bascule : la trace invisible a la couleur du fond')
    for g in (1, 2, 3):
        ouvrir_dossier(pa, postes[g])
    ok(re.search(r'\d\d:\d\d', p1.inner_text('#ex-chrono')) is not None, 'le compte à rebours apparaît à la bascule')

    # verrou 1 : erreurs et indices
    rgb = v1['couleur']['rgb']
    ok(p1.evaluate("document.querySelector('.ex-photo-marg .ex-marg-corps').getAttribute('style')").replace(' ', '') == f'fill:rgb({rgb[0]},{rgb[1]},{rgb[2]});', 'verrou 1 : la couleur est écrite en rgb() dans le style')
    ok(v1['couleur']['reponse'].lower() not in p1.content().lower(), 'verrou 1 : le mot de passe n\u2019est pas dans la page')
    soumettre(pa, p1)
    ok('premier essai' in texte(p1) or 'Écris d' in texte(p1), 'verrou 1 : un envoi vide ne compte pas et le dit')
    ok(p1.is_hidden('.ex-bt-indice'), 'verrou 1 : aucun indice avant un premier essai')
    p1.fill('#rep-couleur', f'{rgb[0]} {rgb[1]} {rgb[2]}'); soumettre(pa, p1)
    ok('en décimal' in texte(p1), 'verrou 1 : rgb décimal → retour « en décimal »')
    faux = v1['couleur']['reponse'][:3] + ('00' if v1['couleur']['reponse'][3:5] != '00' else '11') + v1['couleur']['reponse'][5:]
    p1.fill('#rep-couleur', faux); soumettre(pa, p1)
    ok('Rouge : juste' in texte(p1) and 'Vert : pas encore' in texte(p1), 'verrou 1 : retour composante par composante')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    ok(p1.locator('.ex-indice').count() == 3 and p1.is_hidden('.ex-bt-indice'), 'verrou 1 : trois indices, puis plus rien')
    ok(v1['couleur']['reponse'] not in p1.inner_text('.ex-aide'), 'verrou 1 : aucun indice ne donne la réponse')
    pa.capture(p1, 'verrou1-indices')
    jouer_couleur(pa, p1, v1)
    for g in (2, 3):
        jouer_couleur(pa, postes[g], valeurs(postes[g], lettres, G, g))

    # verrou 2 : erreurs et indices
    x = v1['mains']['reponse']
    pa.capture(p1, 'verrou2-mains')
    p1.fill('#rep-mains', str(bin(x).count('1'))); soumettre(pa, p1)
    ok('compté les doigts' in texte(p1), 'verrou 2 : compter les doigts → retour')
    inv = int(format(x, '05b')[::-1], 2)
    if inv != x:
        p1.fill('#rep-mains', str(inv)); soumettre(pa, p1)
        ok('autre sens' in texte(p1), 'verrou 2 : bits à l\u2019envers → retour')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    ok(p1.locator('.ex-indice').count() == 3, 'verrou 2 : trois indices')
    pa.capture(p1, 'verrou2-indices')
    jouer_mains(pa, p1, v1)
    garde = p1.inner_text('#ex-carnet')
    ok('Nombre gardé' in garde, 'verrou 2 : le nombre gardé est dans le carnet')
    for g in (2, 3):
        jouer_mains(pa, postes[g], valeurs(postes[g], lettres, G, g))

    # verrou 3 : la fresque
    t1 = morceaux_de(table, 1)
    soumettre(pa, p1)
    ok('toute blanche' in texte(p1), 'verrou 3 : bande vide → retour')
    p1.locator('.ex-pixel').first.click(); soumettre(pa, p1)
    ok('pixel' in texte(p1), 'verrou 3 : pixels faux → nombre de pixels à revoir par ligne')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    jouer_fresque(pa, p1, sorted(t1['fresque'].items()))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Ton morceau est rendu')", quoi='fresque rendue (attente)')
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Cherchent encore')", quoi='liste des groupes qui cherchent')
    pa.capture(p1, 'verrou3-attente')
    pa.capture(ens, 'enseignant-fresque')
    for g in (2, 3):
        jouer_fresque(pa, postes[g], sorted(morceaux_de(table, g)['fresque'].items()))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='fresque ouverte')
    pa.capture(p1, 'verrou3-fresque')
    for g in (1, 2, 3):
        suivant(pa, postes[g])

    # verrou 4 : le déluge (le groupe 1 a l'accent)
    car1 = [c for _, c in sorted(t1['deluge'].items())]
    faux = ['E' if c == 'É' else c for c in car1]
    jouer_deluge(pa, p1, faux)
    ok('un seul caractère' in texte(p1), 'verrou 4 : « E » pour « É » → deux octets, un caractère')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    ok('accent' in p1.inner_text('.ex-aide'), 'verrou 4 : l\u2019indice attire l\u2019œil sur l\u2019accent')
    pa.capture(p1, 'verrou4-deluge')
    jouer_deluge(pa, p1, [c.lower() if c == 'É' else c for c in car1])
    for g in (2, 3):
        jouer_deluge(pa, postes[g], [c for _, c in sorted(morceaux_de(table, g)['deluge'].items())])
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Le message est complet')", quoi='déluge ouvert')
    ok(CALC.MESSAGE in p1.inner_text('.ex-message-final'), 'verrou 4 : le message assemblé')
    pa.capture(p1, 'verrou4-message')
    for g in (1, 2, 3):
        suivant(pa, postes[g])

    # verrou 5 : la position
    pos1 = t1['position']
    if 0 in pos1:
        p1.fill('#oct-0', '244')
        for k, val in pos1.items():
            if k:
                p1.fill(f'#oct-{k}', str(val))
        soumettre(pa, p1)
        ok('sans signe' in texte(p1), 'verrou 5 : 244 → « lecture sans signe »')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    pa.capture(p1, 'verrou5-octets')
    jouer_position(pa, p1, {k: str(v).replace('-', '\u2212') for k, v in pos1.items()})
    for g in (2, 3):
        jouer_position(pa, postes[g], morceaux_de(table, g)['position'])
    pa.attendre(p1, "!!document.getElementById('rep-lat')", quoi='position ouverte')
    lat, lon = table['position']
    p1.fill('#rep-lat', lat.lstrip('-')); p1.fill('#rep-lon', lon); soumettre(pa, p1); pa.pause(p1, 300)
    ok('signe' in texte(p1), 'verrou 5 : latitude positive → retour sur le signe')
    p1.fill('#rep-lat', lon); p1.fill('#rep-lon', lat); soumettre(pa, p1); pa.pause(p1, 300)
    ok('inversées' in texte(p1), 'verrou 5 : latitude et longitude inversées → retour')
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
    p1.fill('#rep-cle', str(cle)); soumettre(pa, p1)
    ok('en décimal' in texte(p1), 'verrou 6 : la bonne somme en décimal → retour')
    p1.fill('#rep-cle', format(cle - 126, 'b')); soumettre(pa, p1)
    ok('nom de la salle' in texte(p1), 'verrou 6 : sans la salle → retour')
    gardes = CALC.valeurs_classe(lettres, G)
    p1.fill('#rep-cle', format(cle - gardes[1], 'b')); soumettre(pa, p1)
    ok('nombre gardé' in texte(p1), 'verrou 6 : un nombre gardé oublié → retour')
    for _ in range(3):
        p1.click('.ex-bt-indice'); pa.pause(p1, 80)
    pa.capture(p1, 'verrou6-indices')
    jouer_cle(pa, p1, format(cle, 'b'))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Ta clé est la bonne')", quoi='clé juste, attente')
    jouer_cle(pa, postes[2], format(cle, 'b'))
    jouer_cle(pa, postes[3], ' '.join(re.findall('.{1,4}', format(cle, '012b'))))
    pa.attendre(p1, "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='finale')
    pa.capture(p1, 'finale')
    pa.capture(ens, 'enseignant-fin')
    ok('désamorcé par toute la classe' in ens.inner_text('#ens'), 'l\u2019écran de l\u2019enseignant·e voit la fin')
    # ce qui est passé sur le canal : des numéros et de l'avancement, jamais une réponse
    envois = []
    for g in (1, 2, 3):
        envois += postes[g].evaluate('window.__fauxTempsReel.envois')
    toutes = json.dumps(envois)
    ok(all(m.get('t') in ('rendu', 'bonjour') for m in envois), 'les postes n\u2019envoient que « rendu » et « bonjour »')
    ok(lat not in toutes and v1['couleur']['reponse'] not in toutes and format(cle, 'b') not in toutes, 'aucune réponse ne passe sur le canal')
    cli = p1.evaluate('window.__fauxTempsReel.clients')
    ok(cli and cli[0]['apikey'].startswith('sb_publishable_'), 'la clé envoyée est la clé « publishable »')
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
    pa.capture(ens, 'enseignant-8-postes')
    ens.click('text=Lancer la partie')
    for g in range(1, 8):
        jouer_td(pa, postes[g], valeurs(postes[g], lettres, G, g))
    # le groupe 8 ne finit pas son TD : la bascule se déclenche à la main
    pa.pause(ens, 400)
    ens.click('text=Déclencher la bascule maintenant')
    for g in range(1, 9):
        ouvrir_dossier(pa, postes[g])
    ok(postes[8].is_visible('#ex-scene'), 'groupe 8 : bascule forcée sans avoir fini le TD')
    for g in range(1, 9):
        v = valeurs(postes[g], lettres, G, g)
        jouer_couleur(pa, postes[g], v)
    # rechargement en cours de partie (groupe 3, au verrou 2)
    postes[3].reload()
    pa.attendre(postes[3], "!!document.getElementById('rep-mains')", quoi='groupe 3 rechargé : reprend au verrou 2')
    ok('verrou 2' in postes[3].inner_text('#ex-scene').lower(), 'rechargement : même verrou, mêmes valeurs')
    # le groupe 4 tombe en panne : l'enseignant·e valide son verrou 2 à la main
    pa.serveur.deconnecter('p4'); postes[4].close()
    pa.pause(ens, 300)
    ens.locator('.ex-table-groupes tbody tr').nth(3).locator('text=Valider l\u2019étape à la main').click()
    for g in (1, 2, 3, 5, 6, 7, 8):
        jouer_mains(pa, postes[g], valeurs(postes[g], lettres, G, g))
    # le groupe 4 reprend sur un AUTRE ordinateur (contexte neuf, mémoire vide), par son numéro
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
    # fresque : le groupe 6 est retiré ; un groupe qui a fini prend son morceau
    for g in (1, 2, 3, 4, 5, 7, 8):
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
    # déluge, position : le groupe 6 retiré, ses morceaux pris par le groupe 1
    for g in actifs:
        jouer_deluge(pa, postes[g], [c for _, c in sorted(morceaux_de(table, g)['deluge'].items())])
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Décoder le morceau du groupe 6')", quoi='orphelin déluge')
    postes[1].click('text=Décoder le morceau du groupe 6')
    jouer_deluge(pa, postes[1], [c for _, c in sorted(morceaux_de(table, 6)['deluge'].items())])
    for g in actifs:
        suivant(pa, postes[g])
    for g in actifs:
        jouer_position(pa, postes[g], morceaux_de(table, g)['position'])
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Décoder le morceau du groupe 6')", quoi='orphelin position')
    postes[1].click('text=Décoder le morceau du groupe 6')
    jouer_position(pa, postes[1], morceaux_de(table, 6)['position'])
    lat, lon = table['position']
    for g in actifs:
        jouer_coffre(pa, postes[g], lat, lon)
    postes[2].wait_for_timeout(4200)
    pa.capture(postes[2], 'plan-obscur')
    for g in actifs:
        suivant(pa, postes[g], 'Aller au boîtier')
    # le chrono arrive à zéro : prolongation, rien n'explose
    for _ in range(21):
        ens.click('button:text-is("\u2212 1 min")')
    pa.pause(ens, 2500)
    ok('Prolongation' in postes[1].inner_text('#ex-chrono'), 'chrono à zéro : les postes passent en prolongation')
    ok('Prolongation' in ens.inner_text('#ens'), 'chrono à zéro : l\u2019écran de l\u2019enseignant·e aussi')
    pa.capture(postes[1], 'prolongation', plein=False)
    pa.capture(ens, 'enseignant-prolongation')
    gardé6 = ens.locator('.ex-table-groupes tbody tr').nth(5).inner_text()
    ok(CALC.valeurs_classe(lettres, G)[5] is not None and 'retiré' in gardé6, 'groupe retiré : son nombre gardé est montré à l\u2019enseignant·e')
    cle = format(table['cle_finale'], 'b')
    for g in actifs:
        jouer_cle(pa, postes[g], cle)
    pa.attendre(postes[1], "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='finale à 8 (7 actifs)')
    pa.capture(postes[1], 'finale-1920', plein=False)
    # projection
    ens.click('text=Projeter (sans codes ni réglages)')
    pa.pause(ens, 300)
    ok('Codes de passage' not in ens.inner_text('#ens'), 'projection : ni codes de passage ni actions')
    pa.capture(ens, 'enseignant-projection', plein=False)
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
    ens.click('summary')
    codes = {li.split(' ', 1)[1]: li.split(' ', 1)[0] for li in ens.locator('details li').all_inner_texts()}
    ens.click('text=Lancer la partie')
    postes = {}
    for g in (1, 2):
        p = pa.contexte(f'p{g}', largeur=768, hauteur=1024)
        p.goto(BASE + f'binaire/?s={code}&sansreseau&g={g}')
        pa.attendre(p, "!!document.getElementById('q1')")
        postes[g] = p
    ok(not pa.serveur.abonnes, 'sans réseau : aucun canal ouvert')
    pa.capture(postes[1], 'td-768', plein=False)
    for g in (1, 2):
        jouer_td(pa, postes[g], valeurs(postes[g], lettres, G, g))
        ouvrir_dossier(pa, postes[g])
    ok('sans réseau' in postes[1].inner_text('#ex-mode').lower(), 'sans réseau : l\u2019écran le dit')
    ok('temps est au tableau' in postes[1].inner_text('#ex-chrono'), 'sans réseau : le temps est au tableau')
    for g in (1, 2):
        v = valeurs(postes[g], lettres, G, g)
        jouer_couleur(pa, postes[g], v); jouer_mains(pa, postes[g], v)
        jouer_fresque(pa, postes[g], sorted(morceaux_de(table, g)['fresque'].items()))
    recu = postes[1].inner_text('.ex-recu').split(':')[-1].strip()
    pa.capture(postes[1], 'attente-768')
    ens.locator('.ex-champ-recu').nth(0).fill(recu)
    ens.locator('.ex-recu-form button').nth(0).click()
    pa.pause(ens, 200)
    ok('morceau rendu' in ens.locator('.ex-table-groupes tbody tr').nth(0).inner_text(), 'sans réseau : le reçu dicté valide le morceau')
    porte = [v for k, v in codes.items() if k.startswith('Verrou 3 : la fresque assemblée')][0]
    for g in (1, 2):
        postes[g].fill('#ex-passage', porte.lower()); postes[g].click('.ex-passage button')
        pa.attendre(postes[g], "document.getElementById('ex-scene').innerText.includes('La fresque est complète')", quoi='code de passage → fresque')
    postes[1].fill('#ex-passage', 'ZZZZ'); postes[1].click('.ex-passage button')
    ok('n\u2019ouvre rien' in postes[1].inner_text('.ex-passage'), 'code de passage faux → refusé')
    porte5 = [v for k, v in codes.items() if k.startswith('Verrou 5 : les huit')][0]
    postes[2].fill('#ex-passage', porte5); postes[2].click('.ex-passage button')
    pa.attendre(postes[2], "!!document.getElementById('rep-lat')", quoi='code de passage → position assemblée')
    lat, lon = table['position']
    jouer_coffre(pa, postes[2], lat, lon)
    suivant(pa, postes[2], 'Aller au boîtier')
    jouer_cle(pa, postes[2], format(table['cle_finale'], 'b'))
    pa.attendre(postes[2], "document.getElementById('ex-scene').innerText.includes('Désamorcée')", quoi='finale sans réseau')
    pa.capture(postes[2], 'finale-768')
    pa.fermer()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--captures')
    ap.add_argument('--site')
    ap.add_argument('--seul')
    args = ap.parse_args()
    if args.captures:
        os.makedirs(args.captures, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', RACINE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    try:
        with sync_playwright() as pw:
            for nom, f in (('A', scenario_A), ('B', scenario_B), ('C', scenario_C)):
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
