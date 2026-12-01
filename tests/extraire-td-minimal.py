#!/usr/bin/env python3
"""Escape NSI : extrait de assets/td-en-ligne.css (le site) les règles qui servent au faux TD des jeux.

    python3 -I -B tests/extraire-td-minimal.py CHEMIN_DU_SITE [COMMIT]

CHEMIN_DU_SITE : une copie du dépôt babash/Babash-NSI-SNT (COMMIT : à donner si la copie n'est pas un dépôt Git). Le script ouvre binaire/ en mode démo, joue
quelques états du faux TD (entrée, erreur, coup de pouce, juste), garde les règles qui touchent un élément
de la page (et :root), et écrit commun/site/td-minimal.css. Code MIT, Babash - NSI Tani Malandi.
"""
import sys, subprocess, time, re, pathlib
from playwright.sync_api import sync_playwright
SITE = pathlib.Path(sys.argv[1])
RACINE = pathlib.Path(__file__).resolve().parent.parent
COMMIT = sys.argv[2] if len(sys.argv) > 2 else subprocess.run(['git', '-C', str(SITE), 'log', '-1', '--format=%h', '--', 'assets/td-en-ligne.css'], capture_output=True, text=True).stdout.strip()
import importlib.util
_spec = importlib.util.spec_from_file_location('calculer', RACINE / 'binaire' / 'source' / 'calculer.py')
CALC = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(CALC)
css = (SITE / 'assets/td-en-ligne.css').read_text()
css_sans_import = re.sub(r'@import url\("signal-commun.css"\);', '', css)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8767', '-d', str(RACINE)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
JS = r"""() => {
  const sheet = [...document.styleSheets].find(s => (s.href||'').endsWith('td-minimal.css'));
  const garde = (sel) => sel.split(',').some(p => {
    let q = p.replace(/::?(before|after|placeholder|selection|marker|-webkit-[a-z-]+)/g, '')
             .replace(/:(hover|focus-visible|focus-within|focus|active|visited|disabled|checked|not\(\[hidden\]\)|first-child|last-child|empty)/g, '').trim();
    if (!q) q = '*';
    try { return !!document.querySelector(q); } catch (e) { return false; }
  });
  const out = [];
  const parcourir = (regles, prefixe, suffixe) => {
    for (const r of regles) {
      if (r instanceof CSSStyleRule) { if (r.selectorText.startsWith(':root') || garde(r.selectorText)) out.push(prefixe + r.cssText + suffixe); }
      else if (r instanceof CSSMediaRule) { if (/print/.test(r.media.mediaText)) continue; const avant = out.length; parcourir(r.cssRules, '@media ' + r.media.mediaText + ' { ', ' }'); }
      else if (r instanceof CSSKeyframesRule) out.push(r.cssText);
      else if (r instanceof CSSSupportsRule) parcourir(r.cssRules, '@supports ' + r.conditionText + ' { ', ' }');
    }
  };
  parcourir(sheet.cssRules, '', '');
  return out;
}"""
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={'width':1280,'height':900})
        pg.route('**/commun/site/td-minimal.css', lambda r: r.fulfill(status=200, content_type='text/css', body=css_sans_import))
        pg.route('https://babash.github.io/**', lambda r: r.abort())
        erreurs = []; pg.on('pageerror', lambda e: erreurs.append(str(e))); pg.on('console', lambda m: erreurs.append(m.text) if m.type=='error' else None)
        pg.goto('http://localhost:8767/binaire/index.html?demo'); pg.wait_for_timeout(600)
        pg.fill('#champ-code', 'ABCD-2'); pg.fill('#champ-groupe', '1'); pg.click('#td-entree button[type=submit]'); pg.wait_for_timeout(400)
        pg.fill('#q1 input', '7'); pg.click('#q1 .td-principal'); pg.click('#q1 >> text=Un coup de pouce')
        val = CALC.valeurs_groupe('ABCD', 2, 1)['td2']['reponse']   # la page ne laisse rien dans window
        pg.fill('#q2 input', str(val)); pg.click('#q2 .td-principal')
        pg.wait_for_timeout(300)
        regles = pg.evaluate(JS)
        print('erreurs :', erreurs, file=sys.stderr)
        b.close()
finally: srv.terminate()
entete = ("/* Escape NSI : copie MINIMALE des styles des TD en ligne du site, pour le faux départ des jeux.\n"
          "   Extraite automatiquement de assets/td-en-ligne.css (dépôt babash/Babash-NSI-SNT, commit %s, Designer)\n"
          "   par tests/extraire-td-minimal.py : seules les règles qui touchent la page du faux TD sont gardées\n"
          "   (ni impression, ni moteur). Ne pas modifier à la main : relancer l'extraction. CC BY-SA 4.0 / MIT,\n"
          "   Babash - NSI Tani Malandi. */\n") % COMMIT
(RACINE / 'commun/site/td-minimal.css').write_text(entete + '\n'.join(regles) + '\n')
print(len(regles), 'règles gardées sur', css.count('{'))
