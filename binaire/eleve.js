/* « Le Margouillat a parlé » : la page des postes (MIT, Babash - NSI Tani Malandi).
   Un faux TD (« Bits, octets et préfixes »), puis la bascule, puis six verrous.
   Aucune réponse n'est écrite en clair : les valeurs de chaque groupe sont calculées à partir du code
   de la séance (jeu.js), la salle et la position sont dans un coffre chiffré (donnees.js).
   Rien d'utile dans la console : ce fichier prend le socle, le jeu et ses données, puis les retire de
   window ; ils ne vivent plus qu'ici, en portée fermée (règle I3, limites dans binaire/LISEZMOI.md). */
(function (R) {
  'use strict';
  const E = R.Escape, J = R.Binaire, D = R.BinaireDessins, DEF = J.DEF, DON = J.DON;
  for (const k of ['Escape', 'Binaire', 'BinaireDessins', 'ESCAPE_BINAIRE_DONNEES']) { try { delete R[k]; } catch (e) { R[k] = undefined; } }
  const el = E.el, $ = E.$;
  const bit = (s, k) => !!s && s.charAt(k) === '1';
  const ESP = String.fromCharCode(0x2423);       // « ␣ » : une espace rendue visible dans une case
  const NB = String.fromCharCode(0x202F);        // espace fine insécable, avant ? ! :
  const NBSP = String.fromCharCode(0xA0);        // espace insécable, entre un nombre et son unité
  let P, V, M, coffre = null, sceneCle = '', etapeVue = -1, rendusVus = '', action = false, aideOrph = null, basculeEnCours = false;
  const L = () => P.local, J_ = () => P.local.jeu;

  /* ── Le thème clair ou obscur (le même réglage que les TD du site) ── */
  function themeBouton(b) {
    const maj = () => { const sombre = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && R.matchMedia('(prefers-color-scheme: dark)').matches); b.setAttribute('aria-pressed', String(sombre)); };
    b.addEventListener('click', () => {
      const sombre = b.getAttribute('aria-pressed') === 'true', t = sombre ? 'light' : 'dark';
      document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* rien */ }
      maj();
    });
    maj();
  }

  /* ── Le message du Margouillat ── */
  function signe() { return D.margouillat('#2FA84F', 'Signé : un petit margouillat vert', { signature: true }); }
  function msg(...lignes) {
    return el('div', { class: 'ex-msg' }, el('span', { class: 'ex-msg-sig' }, signe()), el('div', { class: 'ex-msg-texte' }, ...lignes.map(l => typeof l === 'string' ? el('p', { html: l }) : l)));
  }
  function retour(zone, texte, genre) { zone.className = 'ex-retour ' + (genre || ''); zone.replaceChildren(el('p', { html: texte })); }
  const normaliser = (t) => String(t || '').replace(/\s/g, '');

  /* ══════════════ 1. Le faux TD ══════════════ */
  function entree(codeUrl) {
    const zone = $('td-entree'), msgZone = el('p', { class: 'td-retour-zone', role: 'status', 'aria-live': 'polite' });
    const champCode = el('input', { type: 'text', id: 'champ-code', class: 'td-champ', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters', maxlength: '9', value: codeUrl || '' });
    const champG = el('input', { type: 'text', id: 'champ-groupe', class: 'td-champ td-champ-court', inputmode: 'numeric', autocomplete: 'off', maxlength: '2' });
    const ok = el('button', { type: 'submit', class: 'td-bouton td-principal' }, 'Commencer');
    const form = el('form', { class: 'td-q td-q-prete', novalidate: true },
      el('h3', { class: 'td-q-titre' }, el('span', { class: 'td-q-num' }, P.mode === 'sans' ? 'TD' : 'TD en direct')),
      el('p', { class: 'td-consigne' }, P.mode === 'sans' ? 'Ton enseignant·e a lancé ce TD. Entre le code de la séance et le numéro de ton groupe.' : 'Ton enseignant·e a lancé ce TD en direct. Entre le code de la séance et le numéro de ton groupe.'),
      el('div', { class: 'td-reponse' },
        el('div', { class: 'td-ligne-champ' }, el('label', { for: 'champ-code' }, 'Code de la séance (au tableau) :'), champCode),
        el('div', { class: 'td-ligne-champ' }, el('label', { for: 'champ-groupe' }, 'Numéro de ton groupe :'), champG),
        el('div', { class: 'td-actions' }, ok), msgZone),
      el('p', { class: 'td-petit-texte' }, (P.mode === 'sans' ? 'Rien n’est envoyé ni enregistré en ligne : partie sans réseau.' : 'Rien n’est enregistré en ligne : seuls ton numéro de groupe et ton avancement passent, en direct, vers l’écran de ton enseignant·e.') + ' Ton avancement reste sur cet ordinateur jusqu’à la fin de la journée.'));
    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const c = E.lireCode(champCode.value), g = Number(champG.value);
      if (!c) { msgZone.className = 'td-retour-zone encore'; msgZone.textContent = 'Ce code ne va pas : 4 lettres, un tiret, puis un nombre (exemple : KTRB-8).'; champCode.focus(); return; }
      if (!(Number.isInteger(g) && g >= 1 && g <= c.groupes)) { msgZone.className = 'td-retour-zone encore'; msgZone.textContent = 'Le numéro de ton groupe : de 1 à ' + c.groupes + '.'; champG.focus(); return; }
      demarrer(c.code, g);
    });
    zone.replaceChildren(form);
    zone.hidden = false;
    $('td-questions').hidden = true;
    (codeUrl ? champG : champCode).focus();
  }

  function demarrer(code, g) {
    const c = E.lireCode(code);
    // Les valeurs du groupe ne sont jamais gardées : V() les recalcule au moment de s'en servir, puis elles sont
    // oubliées. Dans l'inspecteur (écouteurs d'événements → [[Scopes]]), on ne lit ni réponse ni empreinte en clair.
    V = () => J.groupe(c.lettres, c.groupes, g);
    M = J.morceaux(c.lettres, c.groupes, g);
    sceneCle = '';
    P.rejoindre(code, g);
    etapeVue = L().etape; rendusVus = L().rendus;
    if (J_().position) ouvrirCoffre(J_().position.lat, J_().position.lon).then(ok => { if (ok) afficher(); });
    afficher();
  }

  const PREFIXE_NOM = { ko: 'kilo-octets (ko)', Mo: 'mégaoctets (Mo)', Go: 'gigaoctets (Go)', To: 'téraoctets (To)' };
  const CONTEXTE = { Go: (a) => 'La mémoire d’un téléphone fait ' + a + NBSP + 'Go.', Mo: (a) => 'La vidéo du match de foot du quartier pèse ' + a + NBSP + 'Mo.', To: (a) => 'Le disque du serveur du lycée fait ' + a + NBSP + 'To.' };
  function lireNombre(t) {
    let s = normaliser(t).replace(/[a-zA-Z/]+$/, '');
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }
  // R28 : un retour reconnu ne tranche que s'il n'a qu'une cause possible (valeurs comparées au millième)
  const arrondi = (x) => Math.round(x * 1000) / 1000;
  function diag(x, causes, siPlusieurs) {
    const r = J.diagnostic(arrondi(x), causes.map(c => ({ val: arrondi(c.val), msg: c.msg })));
    return r === null ? (siPlusieurs || null) : r === undefined ? null : r;
  }
  function questionsTD() {
    const v = V();      // les données des questions seulement (a, b, débit, taille) : les réponses ne sont pas gardées
    const q = [
      { n: 1, consigne: CONTEXTE[v.td1.de](v.td1.a) + ' Convertis cette taille en ' + PREFIXE_NOM[v.td1.vers] + '.', etiquette: 'En ' + v.td1.vers + ' :',
        juge(x) { const a = V().td1.a; if (x === a * 1000) return true;
          return diag(x, [{ val: a * 1024, msg: 'Tu as multiplié par 1' + NB + '024 : c’est le préfixe kibi (Kio, Mio, Gio). Kilo, méga, giga, téra multiplient par 1' + NB + '000.' },
            { val: a, msg: 'On passe à une unité 1' + NB + '000 fois plus petite : le nombre devient 1' + NB + '000 fois plus grand.' }, { val: a / 1000, msg: 'On passe à une unité 1' + NB + '000 fois plus petite : le nombre devient 1' + NB + '000 fois plus grand.' }]); },
        // l'exemple (1,5 To) n'est jamais une donnée tirée (2 à 64, entières) : règle R25
        aides: ['On passe à une unité plus petite : le nombre devient plus grand. Combien de ' + v.td1.vers + ' dans 1' + NBSP + v.td1.de + NB + '? Relis l’encadré «' + NBSP + 'À retenir' + NBSP + '».', 'Exemple, sur une autre taille : 1,5' + NBSP + 'To = 1,5 × 1' + NB + '000' + NBSP + 'Go = 1' + NB + '500' + NBSP + 'Go.'] },
      { n: 2, consigne: 'Un fichier de musique pèse ' + v.td2.b + NBSP + 'Mo. Combien de mégabits (Mbit) cela fait-il' + NB + '?', etiquette: 'En Mbit :',
        juge(x) { const b = V().td2.b; if (x === b * 8) return true;
          return diag(x, [{ val: b / 8, msg: 'Un octet contient 8 bits : il y a plus de bits que d’octets.' }, { val: b, msg: 'Mo et Mbit ne sont pas la même unité : 1 octet = 8 bits.' }, { val: b * 8000, msg: 'On reste en méga : seuls les octets deviennent des bits.' }]); },
        aides: ['Un octet (o) contient 8 bits : il y a 8 fois plus de bits que d’octets.', 'Exemple, sur une autre taille : 2' + NBSP + 'Mo = 2 × 8' + NBSP + 'Mbit = 16' + NBSP + 'Mbit.'] },
      { n: 3, consigne: 'La connexion du CDI débite ' + v.td3.debit + NBSP + 'Mbit/s. En combien de secondes télécharge-t-on un fichier de ' + v.td3.taille + NBSP + 'Mo' + NB + '?', etiquette: 'En secondes :',
        juge(x) { const t = V().td3; if (x === t.taille * 8 / t.debit) return true;
          return diag(x, [{ val: t.taille / t.debit, msg: 'Le débit compte des bits, la taille des octets : écris d’abord la taille en Mbit.' }, { val: t.taille * 8, msg: 'C’est la taille en mégabits. Combien de secondes, à ' + t.debit + ' Mbit par seconde' + NB + '?' }]); },
        aides: ['Le débit dit combien de mégabits passent en une seconde. Écris d’abord la taille du fichier en mégabits.', 'Exemple, sur un autre fichier : 2,5' + NBSP + 'Mo à 20' + NBSP + 'Mbit/s. 2,5' + NBSP + 'Mo = 20' + NBSP + 'Mbit ; 20 ÷ 20 = 1 seconde.'] },
    ];
    const zone = $('td-questions'); zone.replaceChildren();
    for (const d of q) zone.append(questionTD(d));
    zone.append(el('div', { id: 'td-fin', class: 'td-memo-fin', hidden: true }, el('p', {}, el('b', {}, 'Feuille terminée. '), 'Garde la page ouverte : la suite arrive.')));
    zone.hidden = false;
    majTD();
  }
  function questionTD(d) {
    // etat.essais : les essais faux (un envoi vide ne compte pas) ; un coup de pouce de plus par essai faux
    const etat = (J_().td = J_().td || {})[d.n] = (J_().td || {})[d.n] || { essais: 0, aides: 0, ok: 0, val: '' };
    const id = 'td-r' + d.n;
    const champ = el('input', { type: 'text', id, class: 'td-champ', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off', value: etat.val });
    const zoneRetour = el('div', { class: 'td-retour-zone', role: 'status', 'aria-live': 'polite' });
    const bVerif = el('button', { type: 'button', class: 'td-bouton td-principal' }, 'Vérifier');
    const bAide = el('button', { type: 'button', class: 'td-bouton', hidden: true }, 'Un coup de pouce');
    const aides = d.aides.map((t, i) => el('p', { class: 'td-aide', hidden: i >= etat.aides }, el('b', { class: 'td-aide-num' }, 'Coup de pouce ' + (i + 1) + ' : '), t));
    const etatTitre = el('span', { class: 'td-q-etat', 'aria-hidden': 'true' });
    const sec = el('section', { class: 'td-q td-q-prete td-courte-ligne', id: 'q' + d.n, 'aria-labelledby': 'titre-' + d.n },
      el('h3', { class: 'td-q-titre', id: 'titre-' + d.n }, el('span', { class: 'td-q-num' }, el('span', { class: 'td-q-mot' }, 'Question '), String(d.n)), etatTitre),
      el('p', { class: 'td-consigne', html: d.consigne }),
      el('div', { class: 'td-reponse' }, el('div', { class: 'td-ligne-champ' }, el('label', { for: id }, d.etiquette), champ), el('div', { class: 'td-actions' }, bVerif, bAide), zoneRetour),
      ...aides);
    function maj() {
      sec.classList.toggle('td-est-juste', !!etat.ok); sec.classList.toggle('td-est-encore', !etat.ok && etat.essais > 0);
      etatTitre.textContent = etat.ok ? '✓ réussie' : etat.essais ? 'à reprendre' : '';
      bAide.hidden = etat.ok || etat.aides >= Math.min(etat.essais, d.aides.length);
      bAide.textContent = etat.aides ? 'Un autre coup de pouce' : 'Un coup de pouce';
      champ.readOnly = !!etat.ok;
    }
    bVerif.addEventListener('click', () => {
      etat.val = champ.value;
      if (!normaliser(champ.value)) { zoneRetour.className = 'td-retour-zone encore'; zoneRetour.replaceChildren(el('p', {}, el('b', {}, 'Écris d’abord une réponse.'))); return; }
      const x = lireNombre(champ.value), j = Number.isNaN(x) ? 'Écris seulement un nombre (l’unité est déjà donnée).' : d.juge(x);
      if (j !== true) etat.essais++;
      if (j === true) { etat.ok = 1; zoneRetour.className = 'td-retour-zone juste'; zoneRetour.replaceChildren(el('p', {}, el('b', {}, '✓ Juste' + NB + '!'))); }
      else { zoneRetour.className = 'td-retour-zone encore'; zoneRetour.replaceChildren(el('p', {}, el('b', { class: 'td-msg-encore' }, 'Pas encore. Réessaie.')), j ? el('p', { html: j }) : ''); }
      maj(); P.sauver(); majTD();
    });
    champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); bVerif.click(); } });
    bAide.addEventListener('click', () => { const a = aides[etat.aides]; if (!a || etat.aides >= etat.essais) return; a.hidden = false; etat.aides++; a.setAttribute('tabindex', '-1'); a.focus(); maj(); P.sauver(); });
    if (etat.ok) { zoneRetour.className = 'td-retour-zone juste'; zoneRetour.replaceChildren(el('p', {}, el('b', {}, '✓ Juste' + NB + '!'))); }
    maj();
    return sec;
  }
  function majTD() {
    const td = J_().td || {}, faites = [1, 2, 3].filter(k => td[k] && td[k].ok).length;
    $('td-jauge-texte').textContent = 'Avancement : ' + faites + ' sur 3';
    $('td-jauge-plein').style.width = Math.round(faites / 3 * 100) + '%';
    $('td-jauge').setAttribute('aria-valuenow', String(faites));
    if (faites === 3) { $('td-fin').hidden = false; if (!bit(L().rendus, 0)) P.rendre(0); }
    const groupe = $('td-groupe');
    groupe.replaceChildren('Groupe ' + P.g + ' · séance ' + P.code + ' · ', el('button', { type: 'button', class: 'td-lien-bouton', onclick: changerGroupe }, 'changer'));
    groupe.hidden = false;
  }
  function changerGroupe() {
    if (!R.confirm('Changer de groupe ou de séance sur cet ordinateur ? L’avancement de ce groupe reste gardé ici.')) return;
    P.quitter(); location.href = location.pathname + (location.search.includes('demo') ? '?demo' : '');
  }

  /* ══════════════ 2. La bascule ══════════════ */
  function bascule() {
    if (basculeEnCours) return;
    basculeEnCours = true;
    const calme = E.calme();
    const titre = document.querySelector('.td-bandeau h1');
    const fin = () => {
      document.body.classList.remove('ex-deregle');
      const lignes = [
        '<b>Ne dites rien au prof. Ce n’est pas un exercice.</b>',
        'J’ai volé un dossier à des saboteurs. Il est chiffré : six verrous.',
        'Au bout, une position. Et une bombe, réglée sur un compte à rebours.',
        'Seul, personne n’y arrive. Toute la classe, oui : certains verrous demandent les morceaux de tous les groupes.',
        'Je laisse des traces dans cette page. Même là où on ne regarde pas.',
      ];
      const texte = el('div', { class: 'ex-msg-texte' });
      const bouton = el('button', { type: 'button', class: 'ap-bt ap-bt-principal ap-bt-grand', hidden: !calme }, 'Ouvrir le dossier');
      const carte = el('section', { class: 'ex-bascule', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'bascule-titre' },
        el('h2', { id: 'bascule-titre', class: 'ap-signal' }, 'Message entrant'),
        el('div', { class: 'ex-msg ex-msg-grand' }, el('span', { class: 'ex-msg-sig' }, signe()), texte),
        // une trace : un texte de la couleur du fond. Il se lit en le sélectionnant, ou dans l'inspecteur.
        el('p', { class: 'ex-invisible' }, 'Le code de cette page parle. Clic droit, «' + NBSP + 'Inspecter' + NBSP + '».'),
        bouton);
      bouton.addEventListener('click', () => { J_().basculeVue = 1; action = true; if (L().etape < 1) P.avancer(1); else P.sauver(); afficher(); });
      document.body.append(el('div', { class: 'ex-voile ap', id: 'ex-voile' }, carte));
      // F5 : sous la carte, la feuille ne se lit plus (ni à l'œil, ni au lecteur d'écran)
      const feuille = $('td-page'); if (feuille) { feuille.inert = true; feuille.setAttribute('aria-hidden', 'true'); feuille.style.visibility = 'hidden'; }
      if (calme) { texte.append(...lignes.map(l => el('p', { html: l }))); bouton.focus(); return; }
      let i = 0;
      const suivante = () => {
        if (i >= lignes.length) { bouton.hidden = false; bouton.focus(); return; }
        texte.append(el('p', { html: lignes[i++] })); setTimeout(suivante, 900);
      };
      suivante();
    };
    try { console.log('%cTu fouilles' + NB + '? Bien. Garde les yeux ouverts : je laisse des traces partout. Le Margouillat', 'font: 16px monospace; color: #2FA84F'); } catch (e) { /* rien */ }
    if (calme) { fin(); return; }
    // la page se dérègle : des caractères changent, l'écran tremble (on remonte voir le titre)
    R.scrollTo(0, 0);
    document.body.classList.add('ex-deregle');
    const original = titre ? titre.textContent : '';
    const signes = '01#@%&$?!<>/\\=+*ABCDEF';
    let n = 0;
    const brouille = setInterval(() => {
      n++;
      if (titre) titre.textContent = original.split('').map(c => c === ' ' || Math.random() < 0.5 - n / 40 ? c : signes[Math.floor(Math.random() * signes.length)]).join('');
      if (n === 14 && titre) titre.textContent = 'Ce n’est pas un exercice';
      if (n >= 22) { clearInterval(brouille); fin(); }
    }, 110);
  }

  /* ══════════════ 3. Le jeu ══════════════ */
  function cadreJeu() {
    if ($('ex-jeu')) return;
    document.title = 'Le Margouillat a parlé';
    document.body.className = 'ap ex-page';
    document.documentElement.dataset.appli = 'escape-nsi';
    $('td-page').hidden = true;
    const voile = $('ex-voile'); if (voile) voile.remove();
    const theme = el('button', { type: 'button', class: 'ap-bt ap-bt-mini', 'aria-pressed': 'false' }, 'Affichage obscur');
    themeBouton(theme);
    document.body.prepend(el('div', { id: 'ex-jeu' },
      el('a', { class: 'ap-vh ex-evitement', href: '#ex-scene' }, 'Aller au verrou'),
      el('header', { class: 'ap-barre' },
        el('span', { class: 'ap-logo' }, 'Le Margouillat ', el('b', {}, 'a parlé')),
        el('span', { class: 'ap-lieu', id: 'ex-lieu' }),
        el('span', { class: 'ap-espace' }),
        el('span', { class: 'ap-puce', id: 'ex-mode' }),
        el('span', { class: 'ex-chrono', id: 'ex-chrono', role: 'timer', 'aria-live': 'off' }),
        theme),
      el('div', { class: 'ap-touche', 'aria-hidden': 'true' }),
      el('ol', { class: 'ex-verrous', id: 'ex-verrous', 'aria-label': 'Les six verrous' }),
      el('div', { class: 'ap-page ex-grille' },
        el('main', { class: 'ex-scene', id: 'ex-scene', tabindex: '-1' }),
        el('aside', { class: 'ex-cote', 'aria-label': 'Ton carnet et la classe' },
          el('section', { class: 'ap-carte ex-carnet' }, el('h2', { class: 'ap-sous' }, 'Ton carnet'), el('ul', { id: 'ex-carnet' })),
          el('section', { class: 'ap-carte ex-classe', id: 'ex-classe-carte' }, el('h2', { class: 'ap-sous' }, 'La classe'), el('div', { id: 'ex-classe' })),
          passageForm(),
          el('p', { class: 'ap-petit', id: 'ex-groupe' }))),
      piedJeu()));
  }
  function piedJeu() {
    return el('footer', { class: 'ex-pied' },
      el('p', {}, 'Babash - NSI Tani Malandi · contenus sous licence ', el('a', { href: 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr' }, 'CC BY-SA 4.0'), ', code sous licence MIT · ', el('span', {}, 'conçu avec l’aide de l’IA'), ' · ', el('a', { href: 'https://github.com/babash/escape-nsi' }, 'Code source sur GitHub')),
      el('p', {}, 'Une fiction : ni bombe, ni saboteurs, ni informateur réels. Rien n’est enregistré en ligne.'));
  }
  function passageForm() {
    const champ = el('input', { type: 'text', id: 'ex-passage', class: 'ap-champ ap-champ-code', autocomplete: 'off', spellcheck: 'false', maxlength: '6' });
    const z = el('p', { class: 'ap-petit', role: 'status', 'aria-live': 'polite' });
    const f = el('form', { class: 'ap-carte ap-carte-douce ex-passage', novalidate: true },
      el('label', { class: 'ap-label', for: 'ex-passage' }, 'Code de passage'),
      el('p', { class: 'ap-petit' }, 'Sans réseau, ou sur un autre ordinateur, ton enseignant·e peut te donner un code de passage.'),
      el('div', { class: 'ex-ligne' }, champ, el('button', { type: 'submit', class: 'ap-bt' }, 'Ouvrir')), z);
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!normaliser(champ.value)) { z.textContent = 'Écris d’abord le code (4 lettres).'; return; }
      z.textContent = 'Vérification…';
      action = true;
      const r = await P.passage(champ.value);
      action = false;
      // R26 : le message dit ce qui a réellement changé sur ce poste
      z.textContent = !r ? 'Ce code n’ouvre rien sur ce poste. Vérifie les lettres.' : r.change ? 'Porte ouverte : ' + r.porte.nom + '.'
        : r.porte.fin && !bit(L().rendus, 6) ? 'Ce code sert quand ton groupe a la clé : entre-la d’abord.' : 'Ce poste avait déjà passé cette porte : rien ne change.';
      if (r) { champ.value = ''; J_().basculeVue = 1; P.sauver(); action = true; afficher(); }
    });
    return f;
  }

  function phase() {
    const s = L().etape, et = DEF.etapes[s];
    if (s === 0) return 'debut';
    if (P.finClasse()) return 'fin';       // la classe a fini : tout poste le voit, même un groupe retiré
    if (et.type === 'poste') return J_().ok && J_().ok[s] ? 'reussi' : 'jeu';
    if (et.type === 'classe') {
      if (!bit(L().rendus, s)) return 'morceau';
      if (!P.ouvert(s)) return 'attente';
      return s === 5 && coffre ? 'revele' : 'ouvert';
    }
    if (!coffre) return 'sanscoffre';
    return bit(L().rendus, s) ? 'reussi' : 'jeu';
  }

  function afficher(quoi) {
    if (!P || !P.local) return;
    if (!L().bascule) { if (quoi !== 'tic') vueTD(); return; }
    if (!J_().basculeVue) { vueTD(); bascule(); return; }
    if (L().etape < 1) { action = true; P.avancer(1); return; }
    cadreJeu();
    majBarre(); majCote();
    const ph = phase(), s = L().etape;
    // en attente, la scène suit aussi les groupes qui cherchent et les morceaux sans groupe
    const suivi = ph === 'attente' || ph === 'reussi' ? JSON.stringify([P.enDirect() && P.orphelins(s), P.enDirect() && P.cherchent(s), P.sansReseau(), P.compte(s)]) : '';
    const cle = s + ':' + ph + ':' + (aideOrph ? aideOrph.g : '') + ':' + suivi;
    if (cle !== sceneCle) {
      // R26 : un changement venu de l'écran de l'enseignant·e (validation à la main, reprise sur un autre
      // ordinateur) est dit tel qu'il est, avec le verrou qu'il concerne, jamais comme l'état du verrou affiché
      let exterieur = null;
      if (!action && etapeVue >= 1 && L().etape > etapeVue) exterieur = { de: etapeVue, a: L().etape };
      else if (!action && etapeVue >= 1 && L().etape === etapeVue && DEF.etapes[s].type !== 'poste' && bit(L().rendus, s) && !bit(rendusVus, s)) exterieur = { morceau: s };
      sceneCle = cle; etapeVue = L().etape; rendusVus = L().rendus; action = false;
      scene(ph, exterieur);
    } else rendusVus = L().rendus;
  }
  function vueTD() {
    if (!$('td-q1') && !$('q1')) questionsTD();
    $('td-entree').hidden = true;
    majTD();
  }

  function majBarre() {
    $('ex-lieu').textContent = 'Groupe ' + P.g + ' · séance ' + P.code;
    const mode = $('ex-mode');
    mode.textContent = P.mode === 'demo' ? 'Démo' : P.sansReseau() ? 'Sans réseau' : P.enDirect() && P.hoteVu ? 'En direct' : 'Connexion…';
    // sans lien, le temps du poste n'est plus sûr (pause, minutes ajoutées) : il renvoie à l'écran de l'enseignant·e
    const ch = $('ex-chrono'), r = P.sansReseau() ? null : P.reste();
    if (r === null) { ch.textContent = P.sansReseau() ? 'Temps : écran de l’enseignant·e' : '--:--'; ch.classList.remove('ex-prolongation'); }
    else if (r >= 0) { ch.textContent = 'Compte à rebours : ' + E.formatTemps(r); ch.classList.remove('ex-prolongation'); }
    else { ch.textContent = 'Prolongation : +' + E.formatTemps(-r); ch.classList.add('ex-prolongation'); }
    const v = $('ex-verrous'); v.replaceChildren();
    for (let s = 1; s <= 6; s++) {
      const fait = L().etape > s || (s === 6 && bit(L().rendus, 6));
      v.append(el('li', { class: 'ex-verrou' + (fait ? ' ex-ouvert' : '') + (L().etape === s && !fait ? ' ex-actuel' : ''), 'aria-current': L().etape === s ? 'step' : null },
        el('span', { class: 'ex-cadenas', 'aria-hidden': 'true' }, fait ? cadenas(true) : cadenas(false)),
        el('span', {}, 'Verrou ' + s), el('span', { class: 'ex-verrou-etat' }, fait ? 'ouvert' : L().etape === s ? 'en cours' : 'fermé')));
    }
  }
  function cadenas(ouvert) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 20 22');
    s.innerHTML = '<rect x="3" y="10" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/>' + (ouvert ? '<path d="M6 10V6a4 4 0 0 1 8 0" fill="none" stroke="currentColor" stroke-width="1.8" transform="translate(5 -2)"/>' : '<path d="M6 10V6a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="1.8"/>');
    return s;
  }

  function majCote() {
    // le carnet : ce que le groupe garde d'un verrou à l'autre
    const c = $('ex-carnet'), items = [];
    if (L().etape > 2 || (J_().ok && J_().ok[2])) {
      const g = J.ecrireGarde(V().garde);
      items.push(el('li', {}, el('b', {}, 'Nombre gardé : '), el('code', { class: 'ex-gros-code' }, g.texte), ' (en ' + g.base + ')'));
    }
    if (L().etape > 3 || (L().etape === 3 && P.ouvert(3))) items.push(el('li', {}, el('b', {}, 'La fresque : '), D.grille(DON.fresque, { taille: 6, grille: false, titre: 'La fresque assemblée : 41 = A, 42 = B' })));
    if (L().etape > 4 || (L().etape === 4 && P.ouvert(4))) items.push(el('li', {}, el('b', {}, 'Le message : '), el('code', {}, DON.deluge.map(J.caractere).join(''))));
    const lisible = (t) => String(t).replace('-', '−').replace('.', ',');
    if (coffre) items.push(el('li', {}, el('b', {}, 'La position : '), el('code', {}, lisible(coffre.lat) + ' ; ' + lisible(coffre.lon))));
    if (!items.length) items.push(el('li', { class: 'ap-petit' }, 'Vide pour l’instant. Ce que tu gagnes à un verrou s’y range.'));
    c.replaceChildren(...items);
    // la classe : qui cherche encore (en direct seulement), pour aller aider
    const z = $('ex-classe'), s = L().etape, lignes = [];
    if (P.retire()) lignes.push(el('p', { class: 'ap-message ap-message-encore' }, 'Ton enseignant·e a retiré ton groupe de la partie : les autres groupes peuvent prendre tes morceaux non rendus. Tu peux continuer, et aider.'));
    if (P.enDirect() && P.classe) {
      const ph = phase(), cherchent = P.cherchent(s) || [];
      if (ph === 'jeu' || ph === 'morceau') {
        // R26 : à un verrou de classe, les autres groupes ont RENDU leur morceau, le verrou n'est pas ouvert
        const fini = P.ontFini(s), type = DEF.etapes[s].type;
        const fait = type === 'classe' ? ['Ont déjà rendu leur morceau : ', 'A déjà rendu son morceau : ', 'Aucun autre groupe n’a encore rendu son morceau.']
          : type === 'final' ? ['Ont déjà trouvé la clé : ', 'A déjà trouvé la clé : ', 'Aucun autre groupe n’a encore trouvé la clé.']
          : ['Ont déjà ouvert ce verrou : ', 'A déjà ouvert ce verrou : ', 'Aucun autre groupe n’a encore ouvert ce verrou.'];
        lignes.push(el('p', {}, fini.length ? (fini.length > 1 ? fait[0] : fait[1]) + liste(fini, 'le groupe', 'les groupes') + '. Bloqué·e' + NB + '? Demande-leur la méthode, pas la réponse.' : fait[2]));
      } else if (cherchent.length) {
        lignes.push(el('p', {}, (DEF.etapes[s].type === 'classe' ? 'N’ont pas encore rendu leur morceau : ' : DEF.etapes[s].type === 'final' ? 'N’ont pas encore la clé : ' : 'N’ont pas encore ouvert ce verrou : ') + liste(cherchent, 'le groupe', 'les groupes') + (DEF.etapes[s].type === 'poste' || (J_().trouve && J_().trouve[s]) ? '. Va les aider : sans donner la réponse, montre comment tu as fait.' : '. Tu peux aller les aider.')));
      } else {
        const orph = DEF.etapes[s].type === 'classe' ? P.orphelins(s) : [];
        lignes.push(el('p', {}, orph.length ? 'Il reste des morceaux sans groupe (' + liste(orph, 'groupe', 'groupes') + ' retiré' + (orph.length > 1 ? 's' : '') + ') : un groupe qui a fini peut les prendre.'
          : DEF.etapes[s].type === 'classe' && !P.ouvert(s) ? 'Tous les groupes ont rendu leur morceau.' : 'Tous les groupes ont passé ce verrou.'));
      }
    } else if (P.sansReseau()) {
      lignes.push(el('p', {}, P.mode === 'sans' ? 'Partie sans réseau entre les postes : ton enseignant·e valide les morceaux à la main et donne les codes de passage.' : 'Pas de lien avec l’écran de ton enseignant·e : on continue sans réseau. Ton enseignant·e valide à la main et donne des codes de passage.'));
    } else lignes.push(el('p', {}, P.hoteVu ? 'En direct avec l’écran de ton enseignant·e.' : 'Connexion à l’écran de ton enseignant·e…'));
    if (P.mode === 'demo') lignes.push(el('p', { class: 'ap-petit' }, 'Mode démo : la partie passe entre les onglets de ce navigateur.'));
    z.replaceChildren(...lignes);
    $('ex-groupe').replaceChildren('Groupe ' + P.g + ' · séance ' + P.code + ' · ', el('button', { type: 'button', class: 'ap-discret', onclick: changerGroupe }, 'Changer de groupe'));
  }
  const liste = (l, un, plusieurs) => (l.length > 1 ? plusieurs + ' ' + l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : un + ' ' + l[0]);

  /* ── Une scène = un verrou dans une phase ── */
  function scene(ph, exterieur) {
    const z = $('ex-scene'), s = L().etape, et = DEF.etapes[ph === 'fin' ? 6 : s];
    const tete = el('div', { class: 'ex-scene-tete' }, el('p', { class: 'ap-signal' }, 'Verrou ' + et.verrou + ' sur 6'), el('h1', { class: 'ap-titre ap-titre-neon' }, et.nom));
    const corps = el('div', { class: 'ex-scene-corps' });
    let note = '';
    if (exterieur && exterieur.a) {
      const v = []; for (let k = exterieur.de; k < exterieur.a; k++) v.push(k);
      note = 'L’écran de ton enseignant·e compte ' + (v.length > 1 ? 'les verrous ' + v.slice(0, -1).join(', ') + ' et ' + v[v.length - 1] + ' comme ouverts' : 'le verrou ' + v[0] + ' comme ouvert') + ' pour ton groupe (validé' + (v.length > 1 ? 's' : '') + ' à la main, ou ouvert' + (v.length > 1 ? 's' : '') + ' sur un autre ordinateur). Voici le verrou ' + exterieur.a + '.';
    }     // un morceau ou un boîtier compté par l'écran : le message du verrou le dit déjà (pas de note en double)
    z.replaceChildren(tete, note ? el('p', { class: 'ap-message', role: 'status' }, note) : '', corps);
    if (aideOrph && (et.type !== 'classe' || ph !== 'attente')) aideOrph = null;
    if (aideOrph) { morceau(corps, s, aideOrph.g); }
    else if (ph === 'reussi' && et.type === 'poste') reussiPoste(corps, s);
    else if (s === 1) couleur(corps);
    else if (s === 2) mains(corps);
    else if (ph === 'morceau') morceau(corps, s, P.g);
    else if (ph === 'attente') attente(corps, s);
    else if (ph === 'ouvert' && s === 3) fresqueOuverte(corps);
    else if (ph === 'ouvert' && s === 4) delugeOuvert(corps);
    else if (ph === 'ouvert' && s === 5) positionOuverte(corps);
    else if (ph === 'revele') revele(corps);
    else if (ph === 'sanscoffre') positionOuverte(corps, true);
    else if (ph === 'jeu') boitier(corps);
    else if (ph === 'reussi') boitierReussi(corps);
    else if (ph === 'fin') finale(corps);
    z.focus({ preventScroll: true });
    R.scrollTo({ top: 0, behavior: E.calme() ? 'auto' : 'smooth' });
  }

  // un bloc « réponse » : champ(s), bouton, retour, échelle d'aide
  function blocReponse(options) {
    const A = J_().aides = J_().aides || {};
    const etat = A[options.cle] = A[options.cle] || { lus: 0, essais: 0 };
    const zoneRetour = el('div', { class: 'ex-retour', role: 'status', 'aria-live': 'polite' });
    const zoneAide = el('div', { class: 'ex-aide' });
    const bouton = el('button', { type: 'submit', class: 'ap-bt ap-bt-principal' }, options.bouton || 'Essayer');
    const form = el('form', { class: 'ex-reponse', novalidate: true }, ...options.champs, el('div', { class: 'ex-ligne' }, bouton), zoneRetour);
    const echelle = E.Echelle(zoneAide, options.aides, etat, () => P.sauver());
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      bouton.disabled = true;
      let r;
      try { r = await options.juger(); } finally { bouton.disabled = false; }
      if (r === 'vide') { retour(zoneRetour, 'Écris d’abord une réponse.', 'encore'); return; }
      if (r && r.vide) { retour(zoneRetour, r.vide, 'encore'); return; }
      if (r === true) { action = true; options.reussi(); return; }
      retour(zoneRetour, '<b>Pas encore.</b> ' + (r || 'Réessaie.'), 'encore');
      echelle.essai();
    });
    return el('div', { class: 'ex-bloc' }, form, el('section', { class: 'ex-aide-cadre', 'aria-label': 'Indices' }, el('h2', { class: 'ap-sous' }, 'Indices'), zoneAide));
  }
  function champ(id, etiquette, attrs) {
    return el('div', { class: 'ex-champ' }, el('label', { class: 'ap-label', for: id }, etiquette), el('input', Object.assign({ type: 'text', id, class: 'ap-champ', autocomplete: 'off', spellcheck: 'false' }, attrs || {})));
  }

  function reussiPoste(z, s) {
    const textes = {
      1: ['<b>Verrou 1 ouvert.</b> Tu as lu la couleur là où le navigateur la range. Retiens le chemin : l’inspecteur servira encore.'],
      2: ['<b>Verrou 2 ouvert.</b> Garde ce nombre : il servira à la fin. Je le range dans ton carnet, à ma façon. Recopie-le aussi sur une feuille.'],
    };
    const b = el('button', { type: 'button', class: 'ap-bt ap-bt-principal ap-bt-grand' }, 'Verrou suivant');
    b.addEventListener('click', () => { action = true; P.rendre(s); P.avancer(s + 1); afficher(); });
    z.append(msg(...textes[s]));
    if (s === 2) { const g = J.ecrireGarde(V().garde); z.append(el('p', { class: 'ex-garde' }, 'Nombre gardé : ', el('code', { class: 'ex-gros-code' }, g.texte), ' (écrit en ' + g.base + ')')); }
    z.append(b); b.focus();
  }

  /* ── Verrou 1 : la couleur ── */
  function exempleCouleur() {
    const c = E.lireCode(P.code), rgb = J.exemples(c.lettres, c.groupes).couleur;
    const hx = (x) => x.toString(16).toUpperCase().padStart(2, '0');
    const lettre = (h) => /[A-F]/.test(h) ? ' (' + h + ' vaut ' + parseInt(h, 16) + ')' : '';
    const etapes = rgb.map(x => x + ' = ' + Math.floor(x / 16) + ' × 16 + ' + (x % 16) + ' → <code>' + hx(x) + '</code>' + [...new Set(hx(x).split(''))].map(lettre).join(''));
    return 'Un exemple, sur une autre couleur : <code>rgb(' + rgb.join(', ') + ')</code>. ' + etapes.join('. ') + ' : deux chiffres, avec un zéro devant. Le mot de passe serait <code>#' + rgb.map(hx).join('') + '</code>.';
  }
  function couleur(z) {
    const [r, g, b] = V().couleur.rgb;    // la donnée du verrou (elle est dans le style du dessin, c'est l'énigme)
    const photo = el('figure', { class: 'ex-photo ex-photo-marg' });
    photo.append(document.createComment(' Ma couleur exacte est écrite juste en dessous, dans mon style. Pas dans tes yeux. '));
    photo.append(D.margouillat('rgb(' + r + ', ' + g + ', ' + b + ')', 'Le margouillat du verrou 1'));
    // I8 : une trace VISIBLE, qui reste à l'écran ; I9 : un second chemin si l'inspecteur est bloqué,
    // un texte de la couleur du fond, qui se lit en le sélectionnant (indice 2)
    photo.append(el('figcaption', { class: 'ap-petit' }, 'Le margouillat du verrou. ', el('span', { class: 'ex-trace' }, 'Le code de cette page parle.')),
      el('p', { class: 'ex-invisible ex-invisible-marg' }, 'Mon style, en clair : fill: rgb(' + r + ', ' + g + ', ' + b + ');'));
    z.append(msg('Premier verrou. Le mot de passe, c’est la couleur du margouillat de ce cadre.', 'Pas «' + NBSP + 'vert' + NBSP + '» : sa couleur exacte, comme l’écrit le navigateur, en hexadécimal.'), photo);
    z.append(blocReponse({
      cle: 'couleur', champs: [champ('rep-couleur', 'Mot de passe (# et 6 chiffres hexadécimaux)', { placeholder: '#', maxlength: '20' })],
      aides: [
        'À l’œil, on ne lit pas une couleur exacte : il existe des milliers de verts. Le navigateur, lui, connaît le sien. Sous le margouillat, une phrase dit où chercher.',
        'Clic droit sur le margouillat, puis «' + NBSP + 'Inspecter' + NBSP + '» (ou la touche F12). Dans le panneau qui s’ouvre, les styles montrent <code>fill: rgb(…)</code> : rouge, vert, bleu, chacun de 0 à 255, en décimal. Si l’inspecteur ne s’ouvre pas sur ton ordinateur : sélectionne tout le cadre du margouillat à la souris (ou Ctrl + A), un texte caché apparaît.',
        // l'exemple : chaque composante est hors des plages tirées (rouge 0 à 60, vert 90 à 140, bleu 20 à 90) : R25
        // l'exemple est choisi pour la partie (J.exemples) : aucun de ses nombres n'est une réponse numérique de la partie (R25)
        () => exempleCouleur(),
      ],
      juger() {
        const brut = $('rep-couleur').value; if (!normaliser(brut)) return 'vide';
        const [r, g, b] = V().couleur.rgb, attendu = [r, g, b].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join('');
        const s = brut.toUpperCase().replace(/[\s#]/g, '').replace(/^0X/, '');
        if (s === attendu) return true;
        if (s === '2FA84F') return 'Ça, c’est ma signature. Le verrou, c’est le margouillat du cadre.';
        const nb = brut.match(/\d+/g);
        if (nb && nb.length === 3 && nb.map(Number).join() === [r, g, b].join()) return 'Ce sont les bons nombres, mais en décimal. Le verrou attend l’hexadécimal : deux chiffres par couleur.';
        if (/^[0-9A-F]{6}$/.test(s)) {
          const noms = ['rouge', 'vert', 'bleu'];
          return noms.map((n, i) => n.charAt(0).toUpperCase() + n.slice(1) + ' : ' + (s.slice(2 * i, 2 * i + 2) === attendu.slice(2 * i, 2 * i + 2) ? 'juste' : 'pas encore')).join(' · ') + '.';
        }
        if (/^[0-9A-F]{3,5}$/.test(s)) return 'Il faut six chiffres : deux pour le rouge, deux pour le vert, deux pour le bleu. Une couleur plus petite que 16 s’écrit avec un zéro devant (13 → 0D).';
        return 'Le mot de passe : # suivi de 6 chiffres hexadécimaux (0 à 9, A à F).';
      },
      reussi() { (J_().ok = J_().ok || {})[1] = 1; P.sauver(); afficher(); },
    }));
  }

  /* ── Verrou 2 : les mains ── */
  function mains(z) {
    // la main à lire n'est passée qu'au dessin : aucune fonction de ce verrou ne la garde (juger la recalcule)
    // S8 (R25) : le décor des photos ne porte aucun nombre (ni numéro de caméra, ni heure) : il ne peut pas montrer une réponse
    const vm = V().mains, [e1, e2] = vm.exemples, manche = vm.manche, angle = vm.angle;
    const heure = () => 'REC';
    const photo = (valeur, legende, k) => el('figure', { class: 'ex-photo ex-photo-main' },
      D.main(valeur, { id: 'm' + k, manche, angle: k === 2 ? angle : -angle / 2, cam: 'ABC'.charAt(k), heure: heure(k) }),
      el('figcaption', {}, el('span', { class: 'ap-vh' }, D.decrireMain(valeur) + ' '), el('b', {}, 'Légende : '), el('span', { class: 'ex-legende' }, legende)));
    z.append(msg('Mes caméras ont pris trois photos. Sur deux, le nombre est noté. La troisième, c’est ton verrou.', 'Un doigt levé compte. Un doigt baissé aussi.'));
    const galerie = el('div', { class: 'ex-galerie' }, photo(e1, String(e1), 0), photo(e2, String(e2), 1), photo(vm.reponse, '? (effacée)', 2));
    galerie.prepend(document.createComment(' Les caméras filment les mains de face. Une main, cinq doigts : cinq bits. '));
    z.append(galerie);
    z.append(blocReponse({
      cle: 'mains', champs: [champ('rep-mains', 'Le nombre de la troisième photo (en décimal)', { inputmode: 'numeric', maxlength: '6' })],
      aides: [
        'Sur la photo légendée ' + e2 + ', compte les doigts levés : il n’y en a pas ' + e2 + '. Chaque doigt ne vaut donc pas 1.',
        'Un doigt levé = 1, un doigt baissé = 0 : une main, c’est 5 bits. Sur la photo légendée 1, seul le pouce est levé : il vaut 1. Les autres doigts valent 2, 4, 8 et 16, de l’index à l’auriculaire.',
        // 11 n'est jamais la réponse d'un groupe (J.MAIN_EXEMPLE, exclu du tirage) : R25
        'Un exemple, sur une autre main. De gauche à droite (de l’auriculaire au pouce) : baissé, levé, levé, baissé, levé. En binaire : <code>01101</code> = 8 + 4 + 1 = ' + J.MAIN_EXEMPLE + '.',
      ],
      juger() {
        const brut = $('rep-mains').value; if (!normaliser(brut)) return 'vide';
        const t = normaliser(brut).toUpperCase(), n = lireNombre(brut), x = V().mains.reponse;
        if (n === x) return true;
        // R27 : le bon nombre écrit dans une autre base est reconnu, et dit, sans être accepté
        if (/^(0B)?[01]{2,5}$/.test(t) && parseInt(t.replace(/^0B/, ''), 2) === x) return 'C’est le bon nombre… en binaire. La serrure le veut en décimal.';
        if (/^(0X)?[0-9A-F]{1,2}$/.test(t) && /[A-F]|^0X/.test(t) && parseInt(t.replace(/^0X/, ''), 16) === x) return 'C’est le bon nombre… en hexadécimal. La serrure le veut en décimal.';
        if (Number.isNaN(n)) return 'Écris un nombre en décimal.';
        const d = diag(n, J.causesMain(x), 'Vérifie quel doigt compte pour 1, puis le poids de chaque doigt (les photos légendées le disent), et écris le nombre en décimal.');
        if (d) return d;
        if (n > 31) return 'Une main, c’est 5 doigts : 5 bits. Avec 5 bits, on écrit les nombres de 0 à 2 × 2 × 2 × 2 × 2 − 1, pas plus.';
        return null;
      },
      reussi() { (J_().ok = J_().ok || {})[2] = 1; P.sauver(); afficher(); },
    }));
  }

  /* ── Les morceaux des verrous de classe (le sien, ou celui d'un groupe retiré) ── */
  function morceau(z, s, g) {
    const c = E.lireCode(P.code), mm = g === P.g ? M : J.morceaux(c.lettres, c.groupes, g), pour = g === P.g ? null : g;
    if (pour) z.append(el('p', { class: 'ap-message' }, 'Tu décodes le morceau du groupe ' + g + ', retiré de la partie. ', el('button', { type: 'button', class: 'ap-discret', onclick: () => { aideOrph = null; sceneCle = ''; afficher(); } }, 'Revenir')));
    // la marque « trouvé sur ce poste » (R26) : sans elle, un morceau compté l'a été par l'écran de l'enseignant·e
    const fini = () => { action = true; if (pour) { P.rendre(s, pour); aideOrph = null; sceneCle = ''; } else { (J_().trouve = J_().trouve || {})[s] = 1; P.rendre(s); } afficher(); };
    if (s === 3) fresqueMorceau(z, mm, fini, pour);
    else if (s === 4) delugeMorceau(z, mm, fini, pour);
    else if (s === 5) positionMorceau(z, mm, fini, pour);
  }

  function fresqueMorceau(z, mm, fini, pour) {
    const lignes = mm.fresque, cle = 'fresque' + (pour ? '-' + pour : '');
    const etat = (J_().saisies = J_().saisies || {})[cle] = (J_().saisies || {})[cle] || {};
    z.append(msg('Le dossier contient une image, coupée en bandes. Chaque groupe a la sienne.', 'Une ligne : 16 pixels, écrits en 4 chiffres hexadécimaux. Un 1 : un pixel noir. Un 0 : un pixel blanc.', 'Noircis les pixels de ta bande. Quand tous les groupes auront rendu la leur, l’image apparaîtra.'));
    const grille = el('div', { class: 'ex-pixels', role: 'grid', 'aria-label': 'Ta bande de la fresque : clique un pixel pour le noircir ou le blanchir (flèches pour se déplacer, Espace pour changer)' });
    const cases = [];
    lignes.forEach(({ k, hex }, y) => {
      const bits = etat[k] = etat[k] || '0'.repeat(16);
      const rangee = el('div', { class: 'ex-rangee', role: 'row' }, el('span', { class: 'ex-rangee-tete', role: 'rowheader' }, el('span', { class: 'ex-num-ligne' }, 'Ligne ' + (k + 1)), el('code', { class: 'ex-hex' }, hex.split('').join(' '))));
      const pixels = el('span', { class: 'ex-rangee-pixels' });
      for (let x = 0; x < 16; x++) {
        const b = el('button', { type: 'button', class: 'ex-pixel' + (x % 4 === 3 && x < 15 ? ' ex-sep' : ''), role: 'gridcell', tabindex: y === 0 && x === 0 ? '0' : '-1', 'aria-pressed': bits[x] === '1' ? 'true' : 'false', 'aria-label': 'Ligne ' + (k + 1) + ', pixel ' + (x + 1) });
        b.addEventListener('click', () => { const v = etat[k]; etat[k] = v.slice(0, x) + (v[x] === '1' ? '0' : '1') + v.slice(x + 1); b.setAttribute('aria-pressed', etat[k][x] === '1' ? 'true' : 'false'); P.sauver(); });
        b.addEventListener('keydown', (ev) => {
          const dx = { ArrowLeft: -1, ArrowRight: 1 }[ev.key] || 0, dy = { ArrowUp: -1, ArrowDown: 1 }[ev.key] || 0;
          if (!dx && !dy) return;
          ev.preventDefault();
          const ny = Math.max(0, Math.min(lignes.length - 1, y + dy)), nx = Math.max(0, Math.min(15, x + dx)), cible = cases[ny][nx];
          b.tabIndex = -1; cible.tabIndex = 0; cible.focus();
        });
        (cases[y] = cases[y] || []).push(b);
        pixels.append(b);
      }
      rangee.append(pixels);
      grille.append(rangee);
    });
    z.append(el('div', { class: 'ex-pixels-cadre' }, grille), el('p', { class: 'ap-petit' }, 'Un clic noircit un pixel, un autre clic le blanchit. Au clavier : flèches et Espace.'));
    z.append(blocReponse({
      cle, bouton: 'Envoyer ma bande', champs: [],
      aides: [
        'Un chiffre hexadécimal donne 4 pixels. Traite les chiffres un par un, de gauche à droite.',
        // D, 9, 3, B : des chiffres qui ne sont dans aucune ligne de la fresque (R25)
        'Dans un paquet de 4 bits, les poids sont 8, 4, 2, 1. Par exemple, D = 13 = 8 + 4 + 1 → <code>1101</code> : noir, noir, blanc, noir.',
        'Un exemple, sur une autre ligne : <code>9D3B</code>. 9 → <code>1001</code>, D → <code>1101</code>, 3 → <code>0011</code>, B → <code>1011</code>. Les pixels : ■□□■ ■■□■ □□■■ ■□■■.',
      ],
      juger() {
        const fausses = [];
        for (const { k, hex } of lignes) {
          const attendu = parseInt(hex, 16).toString(2).padStart(16, '0');
          let n = 0; for (let x = 0; x < 16; x++) if (attendu[x] !== etat[k][x]) n++;
          if (n) fausses.push('ligne ' + (k + 1) + ' : ' + n + ' pixel' + (n > 1 ? 's' : '') + ' à revoir');
        }
        if (!fausses.length) return true;
        // une bande toute blanche est un envoi vide : il ne compte pas comme un essai faux
        if (lignes.every(({ k }) => !etat[k].includes('1'))) return { vide: 'Ta bande est toute blanche. Commence par le premier chiffre de la première ligne.' };
        return fausses.join(' ; ') + '.';
      },
      reussi: fini,
    }));
  }

  function delugeMorceau(z, mm, fini, pour) {
    const paquets = mm.deluge, base = mm.delugeBase, cle = 'deluge' + (pour ? '-' + pour : '');
    const etat = (J_().saisies = J_().saisies || {})[cle] = (J_().saisies || {})[cle] || {};
    const octets = paquets.flatMap(p => p.octets);
    const ecrire = (h) => base === 'binaire' ? parseInt(h, 16).toString(2).padStart(8, '0') : h;
    z.append(msg('Le dossier crache des octets. Chaque groupe en reçoit quelques-uns. Ensemble, ils forment un message.', (pour ? 'Ceux du groupe ' + pour : 'Les tiens') + ' sont écrits en ' + base + '. Déchiffre-les : un caractère par case.'));
    // les paquets d'un groupe ne se suivent pas toujours (un caractère accentué ajouté) : un « … » marque le saut
    const suite = [];
    paquets.forEach(({ k, octets: o }, i) => {
      if (i && k !== paquets[i - 1].k + 1) suite.push(el('span', { class: 'ex-saut', 'aria-label': 'plus loin dans le message' }, '…'));
      suite.push(...o.map(h => el('code', {}, ecrire(h))));
    });
    z.append(el('p', { class: 'ex-octets' }, ...suite));
    const cases = el('div', { class: 'ex-cases' });
    paquets.forEach(({ k }, i) => {
      if (i && k !== paquets[i - 1].k + 1) cases.append(el('span', { class: 'ex-saut', 'aria-hidden': 'true' }, '…'));
      const inp = el('input', { type: 'text', class: 'ap-champ ex-case', maxlength: '2', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Caractère ' + (i + 1) + ' sur ' + paquets.length, value: etat[k] || '' });
      const voisin = (sens) => { let n = sens > 0 ? inp.nextElementSibling : inp.previousElementSibling; while (n && n.tagName !== 'INPUT') n = sens > 0 ? n.nextElementSibling : n.previousElementSibling; return n; };
      inp.addEventListener('input', () => {
        let v = inp.value.slice(-1); if (v === ' ') v = ESP;
        inp.value = v; etat[k] = v; P.sauver();
        if (v && voisin(1)) voisin(1).focus();
      });
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Backspace' && !inp.value && voisin(-1)) voisin(-1).focus(); });
      cases.append(inp);
    });
    z.append(el('div', { class: 'ex-cases-cadre' }, el('p', { class: 'ap-label' }, paquets.length + ' cases pour ' + octets.length + ' octets'), cases, el('p', { class: 'ap-petit', html: 'Pour une espace, appuie sur la barre d’espace : la case affiche ' + ESP + '.' })));
    z.append(blocReponse({
      cle, bouton: 'Envoyer mes caractères', champs: [],
      // I11 : l'indice 1 parle de ce que l'élève voit (plus d'octets que de cases), pas d'un accent invisible.
      // Les exemples (o, k, !, œ) ne sont pas dans le message, et aucun de leurs octets n'est celui d'un morceau : R25, R29.
      aides: [
        'Relis la fresque : 41 = A, 42 = B. Et 4A' + NB + '? Un octet, un caractère… presque : as-tu remarqué que tu as plus d’octets que de cases' + NB + '?' + (base === 'binaire' ? ' Tes octets sont en binaire : passe d’abord en hexadécimal, 4 bits par chiffre.' : ''),
        'Cette correspondance a un nom : la table ASCII (de 00 à 7F). Cherche-la sur Internet, ou demande-la à un groupe. Un octet au-delà de 7F n’est pas dans la table ASCII : ce texte est en UTF-8, où une lettre accentuée tient sur deux octets.',
        'Un exemple, sur un autre message : <code>6F 6B 21</code> → o, k, ! → «' + NBSP + 'ok!' + NBSP + '» (en minuscules : une minuscule n’a pas le même octet que sa majuscule). Et en UTF-8, <code>C5 93</code> → «' + NBSP + 'œ' + NBSP + '» : deux octets, un seul caractère.',
      ],
      // B4 : la comparaison est exacte (casse et accent compris) ; R27 : une case juste à la casse près le sait
      juger() {
        if (paquets.every(({ k }) => !etat[k])) return 'vide';
        let n = 0, casse = 0, sansAccent = false;
        const sansMarque = (c) => c.normalize('NFD').replace(/\p{M}/gu, '');
        for (const { k, octets: o } of paquets) {
          const attendu = J.caractere(o), v = (etat[k] || '') === ESP ? ' ' : (etat[k] || '');
          if (v === attendu) continue;
          n++;
          if (v.toUpperCase() === attendu.toUpperCase() || v.toLowerCase() === attendu.toLowerCase()) casse++;
          else if (o.length > 1 && (sansMarque(v).toUpperCase() === sansMarque(attendu).toUpperCase() || /^[Ãã]$/.test(v))) sansAccent = true;
        }
        if (!n) return true;
        let t = n === 1 ? 'Une case ne va pas encore.' : n + ' cases ne vont pas encore.';
        if (casse) t += (casse === n ? (n === 1 ? ' Elle est juste' : ' Elles sont justes') : ' Parmi elles, ' + casse + (casse === 1 ? ' est juste' : ' sont justes')) + ' à la majuscule près : en ASCII, majuscule et minuscule n’ont pas le même octet (4B donne K, 6B donne k). Écris exactement ce que dit l’octet.';
        if (sansAccent) t += ' Deux de tes octets ne font qu’un seul caractère, accentué : lequel exactement' + NB + '?';
        return t;
      },
      reussi: fini,
    }));
  }

  function positionMorceau(z, mm, fini, pour) {
    const octets = mm.position, cle = 'position' + (pour ? '-' + pour : '');
    const etat = (J_().saisies = J_().saisies || {})[cle] = (J_().saisies || {})[cle] || {};
    const nom = (k) => (k < 4 ? 'Latitude' : 'Longitude') + ', octet ' + (k % 4 + 1);
    z.append(msg('Dernier fichier : huit octets. Une position GPS : quatre pour la latitude, quatre pour la longitude.', 'Chaque groupe en a. Écris la valeur décimale des tiens.'));
    const champs = octets.map(({ k, hex }) => {
      const b = parseInt(hex, 16).toString(2).padStart(8, '0');
      const inp = el('input', { type: 'text', id: 'oct-' + k, class: 'ap-champ', inputmode: 'text', autocomplete: 'off', maxlength: '6', value: etat[k] || '' });
      inp.addEventListener('input', () => { etat[k] = inp.value; P.sauver(); });
      return el('div', { class: 'ex-octet' }, el('label', { class: 'ap-label', for: 'oct-' + k }, nom(k)), el('code', { class: 'ex-bin' }, b.slice(0, 4) + ' ' + b.slice(4)), el('span', { class: 'ex-fleche', 'aria-hidden': 'true' }, '→'), inp);
    });
    z.append(blocReponse({
      cle, bouton: 'Envoyer mes valeurs', champs: [el('div', { class: 'ex-octets-champs' }, ...champs)],
      // les exemples (−5 et 42) ne sont aucun des huit octets : R25
      aides: [
        'Un octet = 8 bits, de poids 128, 64, 32, 16, 8, 4, 2, 1. Et le message du déluge commence par un mot : «' + NBSP + 'SIGNÉS' + NBSP + '».',
        'Un octet signé s’écrit en complément à deux : si son premier bit vaut 1, le nombre est négatif. On lit l’octet sans signe, puis on retire 256. Si son premier bit vaut 0, il est positif : on le lit tel quel.',
        () => { const c = E.lireCode(P.code), x = J.exemples(c.lettres, c.groupes).negatif, u = x + 256;
          return 'Deux exemples, sur d’autres octets. <code>' + u.toString(2) + '</code>, signé : sans signe ' + u + ', puis ' + u + ' − 256 = −' + (-x) + '. <code>00101010</code>, signé : premier bit 0, il est positif : 42.'; },
      ],
      juger() {
        if (octets.every(({ k }) => !normaliser(etat[k]))) return 'vide';
        const msgs = [];
        for (const { k, hex } of octets) {
          const v = lireNombre(String(etat[k] || '').replace(/[−–]/g, '-')), juste = J.valeurOctet(hex);
          if (v === juste) continue;
          if (!normaliser(etat[k])) { msgs.push(nom(k) + ' : à remplir.'); continue; }
          const u = parseInt(hex, 16);
          const d = juste < 0 ? diag(v, [{ val: u, msg: 'c’est sa lecture sans signe. Relis le début du message du déluge.' },
            { val: -juste, msg: 'presque. Son premier bit vaut 1 : en complément à deux, il est négatif.' },
            { val: -(u & 0x7F), msg: 'tu as lu le premier bit comme un simple signe. En complément à deux, on lit l’octet sans signe, puis on retire 256.' }],
            'pas encore. Vérifie le signe, puis la règle du complément à deux.') : null;
          msgs.push(nom(k) + ' : ' + (d || 'pas encore.'));
        }
        return msgs.length ? msgs.join(' ') : true;
      },
      reussi: fini,
    }));
  }

  /* ── L'attente : son morceau est rendu, les autres groupes cherchent ── */
  function attente(z, s) {
    // R26 : « rendu » n'est pas « ouvert », et « juste sur ce poste » n'est pas « compté par l'enseignant·e »
    const compte = !!P.classe && bit(P.classe.m[P.g - 1], s), ici = !!(J_().trouve && J_().trouve[s]);
    if (!ici) {
      // validé à la main, ou rendu sur un autre ordinateur : ce poste n'a rien envoyé
      z.append(msg('Le morceau de ton groupe est compté par l’écran de ton enseignant·e (validé à la main, ou rendu sur un autre ordinateur). Le verrou ne s’ouvre que quand toute la classe a rendu le sien.'));
    } else {
      z.append(msg('Ton morceau est juste. Le verrou ne s’ouvre que quand toute la classe a rendu le sien.'));
      z.append(el('p', { class: 'ap-message', role: 'status' }, P.sansReseau() ? (compte ? 'L’écran de ton enseignant·e a compté ton morceau avant la coupure.' : 'Sans réseau : ton morceau n’est compté qu’une fois ton reçu tapé par ton enseignant·e.')
        : compte ? 'L’écran de ton enseignant·e a compté ton morceau.' : 'Ton morceau part vers l’écran de ton enseignant·e… (il n’est pas encore compté).'));
    }
    const orph = P.enDirect() ? P.orphelins(s) : [];
    if (orph.length) {
      z.append(el('div', { class: 'ap-carte ex-orphelins' }, el('p', {}, 'Des morceaux n’ont plus de groupe (' + liste(orph, 'groupe', 'groupes') + ' retiré' + (orph.length > 1 ? 's' : '') + ') : prends-en un.'),
        ...orph.map(g => el('button', { type: 'button', class: 'ap-bt', onclick: () => { aideOrph = { s, g }; afficher(); } }, 'Décoder le morceau du groupe ' + g))));
    }
    const cherchent = P.enDirect() ? P.cherchent(s) : null;
    if (cherchent && cherchent.length) z.append(el('p', { class: 'ex-gros' }, 'N’ont pas encore rendu leur morceau : ' + liste(cherchent, 'le groupe', 'les groupes') + '.'), el('p', {}, ici ? 'Va les aider : sans donner la réponse, montre comment tu as fait.' : 'Tu peux aller les aider.'));
    if (P.sansReseau() && ici && !compte) recuSansReseau(z, s, 'Quand tous les groupes auront rendu, il ou elle donnera le code de passage qui ouvre la suite.');
  }
  // sans réseau seulement : le reçu à dicter (en direct, l'écran de l'enseignant·e compte seul)
  function recuSansReseau(z, s, suite) {
    z.append(el('div', { class: 'ap-message' }, el('p', {}, 'Montre ce reçu à ton enseignant·e : il ou elle le tape dans la ligne de ton groupe. ' + suite)),
      el('p', { class: 'ex-recu' }, 'Ton reçu : ', el('code', { class: 'ex-gros-code' }, P.recu(s))));
  }

  /* ── Les verrous de classe ouverts ── */
  function suivant(s, texte) {
    const b = el('button', { type: 'button', class: 'ap-bt ap-bt-principal ap-bt-grand' }, texte || 'Verrou suivant');
    b.addEventListener('click', () => { action = true; P.avancer(s + 1); afficher(); });
    return b;
  }
  function fresqueOuverte(z) {
    const mes = M.fresque.map(f => f.k);
    z.append(msg('La fresque est complète. Toutes les bandes, de tous les groupes.'));
    z.append(el('figure', { class: 'ex-fresque' }, D.grille(DON.fresque, { taille: 20, grille: false, titre: 'La fresque assemblée. On y lit : 41 = A, et 42 = B.' }), el('figcaption', { class: 'ap-petit' }, 'Ta bande : ' + (mes.length > 1 ? 'lignes ' + (mes[0] + 1) + ' à ' + (mes[mes.length - 1] + 1) : 'ligne ' + (mes[0] + 1)) + '.')));
    z.append(msg('Une clé de lecture. Garde-la : le verrou suivant en aura besoin.'), suivant(3));
  }
  function delugeOuvert(z) {
    const texte = DON.deluge.map(J.caractere).join('');
    z.append(msg('Le message est complet. Tous les octets, de tous les groupes :'));
    z.append(el('p', { class: 'ex-message-final', role: 'note' }, el('code', {}, texte)));
    z.append(msg('Ça parle de la position. Retenez-le.'), suivant(4));
  }
  function positionOuverte(z, reprise) {
    const vals = DON.position.map((h) => J.valeurOctet(h));
    if (reprise) z.append(el('p', { class: 'ap-message' }, 'Ce poste n’a pas encore ouvert le coffre de la position. Retape la position trouvée par la classe.'));
    z.append(msg('Les huit octets sont là, en décimal. Assemblez la position. Le déluge a dit comment.'));
    const ligne = (nom, a) => el('tr', {}, el('th', { scope: 'row' }, nom), ...a.map(v => el('td', {}, el('code', {}, String(v).replace('-', '−')))));
    z.append(el('div', { class: 'ex-table-cadre' }, el('table', { class: 'ex-table' }, el('thead', {}, el('tr', {}, el('td', {}), ...[1, 2, 3, 4].map(k => el('th', { scope: 'col' }, 'Octet ' + k)))), el('tbody', {}, ligne('Latitude', vals.slice(0, 4)), ligne('Longitude', vals.slice(4))))));
    const lire = (t) => { const s = normaliser(t).replace(/[−–]/g, '-').replace(',', '.'); return /^-?\d{1,3}(\.\d+)?$/.test(s) ? s : null; };
    z.append(blocReponse({
      cle: 'coffre', bouton: 'Ouvrir le coffre',
      champs: [el('div', { class: 'ex-deux' }, champ('rep-lat', 'Latitude', { maxlength: '14', inputmode: 'text' }), champ('rep-lon', 'Longitude', { maxlength: '14', inputmode: 'text' }))],
      aides: [
        'Une position GPS : deux nombres, en degrés, avec des chiffres après la virgule. Lequel des quatre octets donne les degrés' + NB + '?',
        'Relis le message du déluge : le premier octet donne les degrés, avec le signe du nombre ; chacun des trois autres donne deux décimales, dans l’ordre. Un nombre négatif a toutes ses parties négatives : le signe ne s’écrit qu’une fois, devant.',
        // des octets qui ne sont aucun des huit de la position : R25
        'Un exemple, sur d’autres octets : −17 | −21 | −36 | −99 → −17,213699.',
      ],
      async juger() {
        const a = lire($('rep-lat').value), b = lire($('rep-lon').value);
        if (!normaliser($('rep-lat').value) && !normaliser($('rep-lon').value)) return 'vide';
        if (!a || !b) return 'Écris deux nombres, avec une virgule ou un point (comme −17,213699), le signe une seule fois, devant.';
        if (await ouvrirCoffre(a, b)) return true;
        const f = (x) => Number(x).toFixed(6);
        if ((a.split('.')[1] || '').length !== 6 || (b.split('.')[1] || '').length !== 6) return 'Six chiffres après la virgule : deux par octet.';
        if (await essai(f(-Number(a)), f(b))) return 'Regarde le signe de la latitude : son premier octet est négatif.';
        if (await essai(f(a), f(-Number(b)))) return 'Regarde le signe de la longitude : son premier octet est positif.';
        if (await essai(f(b), f(a))) return 'Latitude et longitude sont inversées.';
        return null;
      },
      reussi() { afficher(); },
    }));
  }
  async function essai(a, b) { return !!(await E.ouvrirCoffre(DON.coffre, J.secretPosition(a, b))); }
  async function ouvrirCoffre(a, b) {
    const f = (x) => Number(x).toFixed(6), lat = f(a), lon = f(b);
    const c = await E.ouvrirCoffre(DON.coffre, J.secretPosition(lat, lon));
    if (!c) return false;
    coffre = c; J_().position = { lat, lon }; P.sauver();
    return true;
  }
  function revele(z) {
    const plan = D.plan(coffre.lat, coffre.lon, coffre.salle);
    const etapes = ['L’île.', 'Le lycée.', 'La salle ' + coffre.salle + '.'];
    const legende = el('p', { class: 'ex-plan-legende', 'aria-live': 'polite' });
    const cadre = el('figure', { class: 'ex-plan', 'data-vue': '1' }, plan, legende);
    const revoir = el('button', { type: 'button', class: 'ap-bt ap-bt-mini' }, 'Revoir le zoom');
    const vue = (k) => { cadre.dataset.vue = String(k); legende.textContent = etapes[k - 1]; };
    let tempo = [];
    const jouer = () => { tempo.forEach(clearTimeout); if (E.calme()) { vue(3); return; } vue(1); tempo = [setTimeout(() => vue(2), 1800), setTimeout(() => vue(3), 3600)]; };
    revoir.addEventListener('click', jouer);
    const osm = 'https://www.openstreetmap.org/?mlat=' + coffre.lat + '&mlon=' + coffre.lon + '#map=19/' + coffre.lat + '/' + coffre.lon;
    z.append(msg('<b>Le coffre est ouvert.</b> La position tombe… ici.'), cadre,
      el('div', { class: 'ex-ligne' }, revoir, el('a', { class: 'ap-lien', href: osm, target: '_blank', rel: 'noopener' }, 'Voir sur une carte libre (OpenStreetMap, site externe)')),
      msg('Chez vous. Salle <b>' + coffre.salle + '</b>. L’engin est dans votre salle.', 'Ne bougez pas. Il reste un verrou : le boîtier.'), suivant(5, 'Aller au boîtier'));
    jouer();
  }

  /* ── Verrou 6 : le boîtier ── */
  function cleAttendue() {
    const c = E.lireCode(P.code);
    return [...new TextEncoder().encode(coffre.salle)].reduce((a, b) => a + b, 0) + J.classe(c.lettres, c.groupes).reduce((a, b) => a + b, 0);
  }
  function boitier(z) {
    z.append(msg('Le boîtier est là, quelque part dans la salle. Il demande une clé, en binaire.', 'Le dossier dit : «' + NBSP + 'le nom de la salle, octet par octet, plus le nombre gardé par chaque groupe' + NBSP + '». Tous les groupes. Sans exception.'));
    z.append(el('div', { class: 'ex-boitier-dessin', 'aria-hidden': 'true' }, el('span', {}, '--:--')));
    z.append(blocReponse({
      cle: 'boitier', bouton: 'Entrer la clé', champs: [champ('rep-cle', 'Clé (en binaire)', { maxlength: '40', inputmode: 'numeric' })],
      aides: [
        'Chaque groupe a un nombre dans son carnet, écrit à sa façon. Réunissez-les tous : au tableau, par exemple.',
        'Le nom de la salle s’écrit en octets avec la table ASCII, comme au déluge. Ensuite : tout dans la même base, puis l’addition, posée en binaire avec ses retenues (1 + 1 = <code>10</code>).',
        // une salle, des nombres et une clé qui ne sont ceux d'aucune partie : 3 et 5 ne sont jamais une main, 129 jamais une clé (R25)
        'Un exemple, avec une autre salle et deux groupes. «' + NBSP + 'B7' + NBSP + '» = <code>42</code> et <code>37</code> (hexadécimal) = 66 et 55. Nombres gardés : <code>02</code> (hexadécimal) = 2 et <code>00001</code> (binaire) = 1. Somme : 66 + 55 + 2 + 1 = 124 = <code>1111100</code>.',
      ],
      juger() {
        let brut = normaliser($('rep-cle').value); if (!brut) return 'vide';
        brut = brut.replace(/^0[bB]/, '');                 // 0b101… : l'écriture de Python, acceptée (R2)
        const attendu = cleAttendue(), c = E.lireCode(P.code), gardes = J.classe(c.lettres, c.groupes), salle = attendu - gardes.reduce((a, b) => a + b, 0);
        if (!/^[01]+$/.test(brut)) {
          // R27 : la bonne somme dans une autre base est reconnue et dite, jamais acceptée
          if (/^\d+$/.test(brut) && Number(brut) === attendu) return 'C’est la bonne somme… en décimal. Le boîtier ne lit que le binaire.';
          if (/^(0[xX])?[0-9A-Fa-f]+$/.test(brut) && parseInt(brut.replace(/^0[xX]/, ''), 16) === attendu) return 'C’est la bonne somme… en hexadécimal. Le boîtier ne lit que le binaire.';
          return 'Le boîtier ne lit que le binaire : des 0 et des 1.';
        }
        // N1, R28 : le retour ne tranche jamais entre deux causes possibles (J.retourCle, testé sur des milliers de parties)
        const gs = gardes.map((_, i) => J.ecrireGarde(J.groupe(c.lettres, c.groupes, i + 1).garde));
        return J.retourCle(parseInt(brut, 2), attendu, gardes, gs.map(x => x.texte), gs.map(x => x.base), salle);
      },
      reussi() { (J_().trouve = J_().trouve || {})[6] = 1; P.rendre(6); afficher(); },
    }));
  }
  function boitierReussi(z) {
    const ici = !!(J_().trouve && J_().trouve[6]);
    if (!ici) {
      z.append(msg('L’écran de ton enseignant·e compte le boîtier comme réussi pour ton groupe (validé à la main, ou clé entrée sur un autre ordinateur) : la clé n’a pas été entrée sur ce poste. Le boîtier attend celle des autres groupes.'));
      const ch0 = P.enDirect() ? P.cherchent(6) || [] : [];
      if (ch0.length) z.append(el('p', { class: 'ex-gros' }, 'Doivent encore entrer la clé : ' + liste(ch0, 'le groupe', 'les groupes') + '.'));
      return;
    }
    z.append(msg('<b>Ta clé est la bonne.</b> Le boîtier attend celle des autres groupes : il faut toute la classe.'));
    if (P.sansReseau()) {
      if (P.compte(6)) z.append(el('p', { class: 'ap-message', role: 'status' }, 'L’écran de ton enseignant·e a compté ta clé avant la coupure.'));
      else recuSansReseau(z, 6, 'Quand tous les groupes ont la clé, la partie est finie : ton enseignant·e le voit sur son écran.');
      return;
    }
    const ch = P.cherchent(6) || [];
    if (ch.length) z.append(el('p', { class: 'ex-gros' }, 'Doivent encore entrer la clé : ' + liste(ch, 'le groupe', 'les groupes') + '.'), el('p', {}, 'Va les aider : la clé est la même pour tout le monde, mais chaque groupe doit la trouver ou la comprendre.'));
  }
  function finale(z) {
    document.body.classList.add('ex-fini');
    z.append(el('div', { class: 'ex-finale' }, el('p', { class: 'ex-finale-ecran', 'aria-hidden': 'true' }, '--:--'), el('h2', { class: 'ap-titre ap-titre-neon' }, 'Désamorcée.')),
      msg('Toute la classe a trouvé la clé. Le compte à rebours s’est arrêté. Merci.', 'Vous avez lu une couleur dans le code, compté sur vos doigts en binaire, peint une image en hexadécimal, décodé de l’ASCII et de l’UTF-8, retrouvé des nombres négatifs en complément à deux, et trouvé une addition, écrite en binaire. Ensemble.', 'Je disparais. On se recroisera peut-être, dans une autre page.'),
      el('p', { class: 'ex-fin-fiction' }, 'C’était un jeu : il n’y a jamais eu de bombe, ni de saboteurs, ni d’informateur.'));
  }

  /* ══════════════ Le départ ══════════════ */
  function init() {
    E.memoire.menage();
    themeBouton($('td-theme'));
    P = E.Poste(DEF, { surChangement: afficher });
    const params = new URLSearchParams(location.search), s = params.get('s'), dernier = P.dernier();
    const cs = s ? E.lireCode(s) : null, gu = Number(params.get('g'));
    // ?s=KTRB-8&g=3 : le lien d'un groupe précis (démo dans plusieurs onglets, ou lien préparé par poste)
    if (cs && Number.isInteger(gu) && gu >= 1 && gu <= cs.groupes) demarrer(cs.code, gu);
    else if (dernier && (!cs || cs.code === dernier.code)) demarrer(dernier.code, dernier.g);
    else entree(cs ? cs.code : '');
    R.addEventListener('beforeunload', () => { if (P.local) P.sauver(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window);
