/* « Le Margouillat a parlé » : la page des postes (MIT, Babash - NSI Tani Malandi).
   Un faux TD (« Bits, octets et préfixes »), puis la bascule, puis six verrous.
   Aucune réponse n'est écrite en clair : les valeurs de chaque groupe sont calculées à partir du code
   de la séance (jeu.js), la salle et la position sont dans un coffre chiffré (donnees.js). */
(function (R) {
  'use strict';
  const E = R.Escape, J = R.Binaire, D = R.BinaireDessins, DEF = J.DEF, DON = R.ESCAPE_BINAIRE_DONNEES;
  const el = E.el, $ = E.$;
  const bit = (s, k) => !!s && s.charAt(k) === '1';
  const ESP = String.fromCharCode(0x2423);       // « ␣ » : une espace rendue visible dans une case
  const NB = String.fromCharCode(0x202F);        // espace fine insécable, avant ? ! :
  let P, V, M, coffre = null, sceneCle = '', etapeVue = -1, action = false, aideOrph = null, basculeEnCours = false;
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
      el('h3', { class: 'td-q-titre' }, el('span', { class: 'td-q-num' }, 'TD en direct')),
      el('p', { class: 'td-consigne' }, 'Ton enseignant·e a lancé ce TD en direct. Entre le code de la séance et le numéro de ton groupe.'),
      el('div', { class: 'td-reponse' },
        el('div', { class: 'td-ligne-champ' }, el('label', { for: 'champ-code' }, 'Code de la séance (au tableau) :'), champCode),
        el('div', { class: 'td-ligne-champ' }, el('label', { for: 'champ-groupe' }, 'Numéro de ton groupe :'), champG),
        el('div', { class: 'td-actions' }, ok), msgZone),
      el('p', { class: 'td-petit-texte' }, 'Rien n’est envoyé ni enregistré en ligne : seuls ton numéro de groupe et ton avancement passent, en direct, vers l’écran de ton enseignant·e. Ton avancement reste sur cet ordinateur jusqu’à la fin de la journée.'));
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
    V = J.groupe(c.lettres, c.groupes, g);
    M = J.morceaux(c.lettres, c.groupes, g);
    sceneCle = '';
    P.rejoindre(code, g);
    etapeVue = L().etape;
    if (J_().position) ouvrirCoffre(J_().position.lat, J_().position.lon).then(ok => { if (ok) afficher(); });
    afficher();
  }

  const PREFIXE_NOM = { ko: 'kilooctets (ko)', Mo: 'mégaoctets (Mo)', Go: 'gigaoctets (Go)', To: 'téraoctets (To)' };
  const CONTEXTE = { Go: (a) => 'La mémoire d’un téléphone fait ' + a + ' Go.', Mo: (a) => 'La vidéo du match de foot du quartier pèse ' + a + ' Mo.', To: (a) => 'Le disque du serveur du lycée fait ' + a + ' To.' };
  function lireNombre(t) {
    let s = normaliser(t).replace(/[a-zA-Z/]+$/, '');
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    s = s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
  }
  function questionsTD() {
    const q = [
      { n: 1, consigne: CONTEXTE[V.td1.de](V.td1.a) + ' Convertis cette taille en ' + PREFIXE_NOM[V.td1.vers] + '.', etiquette: 'En ' + V.td1.vers + ' :',
        juge(x) { const a = V.td1.a; if (x === a * 1000) return true; if (x === a * 1024) return 'Tu as multiplié par 1' + NB + '024 : c’est le préfixe kibi (Kio, Mio, Gio). Kilo, méga, giga, téra multiplient par 1' + NB + '000.'; if (x === a || x * 1000 === a) return 'On passe à une unité 1' + NB + '000 fois plus petite : le nombre devient 1' + NB + '000 fois plus grand.'; return null; },
        aides: ['Kilo, méga, giga, téra : chaque préfixe vaut 1' + NB + '000 fois le précédent.', 'Exemple : 5 To = 5 × 1' + NB + '000 Go = 5' + NB + '000 Go.'] },
      { n: 2, consigne: 'Un fichier de musique pèse ' + V.td2.b + ' Mo. Combien de mégabits (Mbit) cela fait-il' + NB + '?', etiquette: 'En Mbit :',
        juge(x) { const b = V.td2.b; if (x === b * 8) return true; if (Math.abs(x - b / 8) < 0.01) return 'Un octet contient 8 bits : il y a plus de bits que d’octets.'; if (x === b) return 'Mo et Mbit ne sont pas la même unité : 1 octet = 8 bits.'; if (x === b * 8000) return 'On reste en méga : seuls les octets deviennent des bits.'; return null; },
        aides: ['Un octet (o) contient 8 bits.', 'Exemple : 2 Mo = 2 × 8 Mbit = 16 Mbit.'] },
      { n: 3, consigne: 'La connexion du CDI débite ' + V.td3.debit + ' Mbit/s. En combien de secondes télécharge-t-on un fichier de ' + V.td3.taille + ' Mo' + NB + '?', etiquette: 'En secondes :',
        juge(x) { const t = V.td3; if (x === t.reponse) return true; if (Math.abs(x - t.taille / t.debit) < 0.01) return 'Le débit compte des bits, la taille des octets : écris d’abord la taille en Mbit.'; if (x === t.taille * 8) return 'C’est la taille en mégabits. Combien de secondes, à ' + t.debit + ' Mbit par seconde' + NB + '?'; return null; },
        aides: ['Le débit dit combien de mégabits passent en une seconde. Écris d’abord la taille du fichier en mégabits.', 'Exemple : 5 Mo à 10 Mbit/s. 5 Mo = 40 Mbit ; 40 ÷ 10 = 4 secondes.'] },
    ];
    const zone = $('td-questions'); zone.replaceChildren();
    for (const d of q) zone.append(questionTD(d));
    zone.append(el('div', { id: 'td-fin', class: 'td-memo-fin', hidden: true }, el('p', {}, el('b', {}, 'Feuille terminée. '), 'Garde la page ouverte : ton enseignant·e lance la suite.')));
    zone.hidden = false;
    majTD();
  }
  function questionTD(d) {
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
      bAide.hidden = etat.ok || etat.essais === 0 || etat.aides >= d.aides.length;
      bAide.textContent = etat.aides ? 'Un autre coup de pouce' : 'Un coup de pouce';
      champ.readOnly = !!etat.ok;
    }
    bVerif.addEventListener('click', () => {
      etat.val = champ.value;
      if (!normaliser(champ.value)) { zoneRetour.className = 'td-retour-zone encore'; zoneRetour.replaceChildren(el('p', {}, el('b', {}, 'Écris d’abord une réponse.'))); return; }
      const x = lireNombre(champ.value), j = Number.isNaN(x) ? 'Écris seulement un nombre (l’unité est déjà donnée).' : d.juge(x);
      etat.essais++;
      if (j === true) { etat.ok = 1; zoneRetour.className = 'td-retour-zone juste'; zoneRetour.replaceChildren(el('p', {}, el('b', {}, '✓ Juste' + NB + '!'))); }
      else { zoneRetour.className = 'td-retour-zone encore'; zoneRetour.replaceChildren(el('p', {}, el('b', { class: 'td-msg-encore' }, 'Pas encore. Réessaie.')), j ? el('p', { html: j }) : ''); }
      maj(); P.sauver(); majTD();
    });
    champ.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); bVerif.click(); } });
    bAide.addEventListener('click', () => { const a = aides[etat.aides]; if (!a) return; a.hidden = false; etat.aides++; a.setAttribute('tabindex', '-1'); a.focus(); maj(); P.sauver(); });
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
        el('p', { class: 'ex-invisible' }, 'Le code de cette page parle. Clic droit, « Inspecter ».'),
        bouton);
      bouton.addEventListener('click', () => { J_().basculeVue = 1; action = true; if (L().etape < 1) P.avancer(1); else P.sauver(); afficher(); });
      document.body.append(el('div', { class: 'ex-voile ap', id: 'ex-voile' }, carte));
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
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      action = true;
      const p = P.passage(champ.value);
      z.textContent = p ? 'Porte ouverte : ' + p.nom + '.' : 'Ce code n’ouvre rien ici. Vérifie les lettres.';
      if (p) { champ.value = ''; J_().basculeVue = 1; P.sauver(); afficher(); }
    });
    return f;
  }

  function phase() {
    const s = L().etape, et = DEF.etapes[s];
    if (s === 0) return 'debut';
    if (et.type === 'poste') return J_().ok && J_().ok[s] ? 'reussi' : 'jeu';
    if (et.type === 'classe') {
      if (!bit(L().rendus, s)) return 'morceau';
      if (!P.ouvert(s)) return 'attente';
      return s === 5 && coffre ? 'revele' : 'ouvert';
    }
    if (!coffre) return 'sanscoffre';
    if (P.finClasse() || (bit(L().rendus, s) && !P.enDirect())) return 'fin';
    return bit(L().rendus, s) ? 'reussi' : 'jeu';
  }

  function afficher(quoi) {
    if (!P || !P.local) return;
    if (!L().bascule) { if (quoi !== 'tic') vueTD(); return; }
    if (!J_().basculeVue) { vueTD(); bascule(); return; }
    if (L().etape < 1) { action = true; P.avancer(1); return; }
    cadreJeu();
    majBarre(); majCote();
    if (quoi === 'tic') return;
    const ph = phase(), s = L().etape;
    // en attente, la scène suit aussi les groupes qui cherchent et les morceaux sans groupe
    const suivi = ph === 'attente' || ph === 'reussi' ? JSON.stringify([P.enDirect() && P.orphelins(s), P.enDirect() && P.cherchent(s), P.sansReseau()]) : '';
    const cle = s + ':' + ph + ':' + (aideOrph ? aideOrph.g : '') + ':' + suivi;
    if (cle !== sceneCle) {
      const exterieur = !action && L().etape > etapeVue && etapeVue >= 1;
      sceneCle = cle; etapeVue = L().etape; action = false;
      scene(ph, exterieur);
    }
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
    const ch = $('ex-chrono'), r = P.reste();
    if (r === null) { ch.textContent = P.sansReseau() ? 'Le temps est au tableau' : '--:--'; ch.classList.remove('ex-prolongation'); }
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
      const g = J.ecrireGarde(V.garde);
      items.push(el('li', {}, el('b', {}, 'Nombre gardé : '), el('code', { class: 'ex-gros-code' }, g.texte), ' (en ' + g.base + ')'));
    }
    if (L().etape > 3 || (L().etape === 3 && P.ouvert(3))) items.push(el('li', {}, el('b', {}, 'La fresque : '), D.grille(DON.fresque, { taille: 6, grille: false, titre: 'La fresque assemblée : 41 = A, 42 = B' })));
    if (L().etape > 4 || (L().etape === 4 && P.ouvert(4))) items.push(el('li', {}, el('b', {}, 'Le message : '), el('code', {}, DON.deluge.map(J.caractere).join(''))));
    if (coffre) items.push(el('li', {}, el('b', {}, 'La position : '), el('code', {}, coffre.lat + ' ; ' + coffre.lon)));
    if (!items.length) items.push(el('li', { class: 'ap-petit' }, 'Vide pour l’instant. Ce que tu gagnes à un verrou s’y range.'));
    c.replaceChildren(...items);
    // la classe : qui cherche encore (en direct seulement), pour aller aider
    const z = $('ex-classe'), s = L().etape, lignes = [];
    if (P.retire()) lignes.push(el('p', { class: 'ap-message ap-message-encore' }, 'Ton enseignant·e a retiré ton groupe de la partie : tes morceaux sont passés aux autres. Tu peux continuer, et aider.'));
    if (P.enDirect() && P.classe) {
      const ph = phase(), cherchent = P.cherchent(s) || [];
      if (ph === 'jeu' || ph === 'morceau') {
        const fini = P.ontFini(s);
        lignes.push(el('p', {}, fini.length ? 'Ce verrou est déjà ouvert pour ' + liste(fini, 'le groupe', 'les groupes') + '. Bloqué·e' + NB + '? Va leur demander comment ils ont fait (pas la réponse : la méthode).' : 'Aucun groupe n’a encore ouvert ce verrou.'));
      } else if (cherchent.length) {
        lignes.push(el('p', {}, 'Cherchent encore ce verrou : ' + liste(cherchent, 'le groupe', 'les groupes') + '. Va les aider : sans donner la réponse, montre comment.'));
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
    const z = $('ex-scene'), s = L().etape, et = DEF.etapes[s];
    const tete = el('div', { class: 'ex-scene-tete' }, el('p', { class: 'ap-signal' }, 'Verrou ' + et.verrou + ' sur 6'), el('h1', { class: 'ap-titre ap-titre-neon' }, et.nom));
    const corps = el('div', { class: 'ex-scene-corps' });
    z.replaceChildren(tete, exterieur ? el('p', { class: 'ap-message' }, 'Ce verrou a été ouvert depuis l’extérieur (l’écran de ton enseignant·e).') : '', corps);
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
      if (r === 'vide') { retour(zoneRetour, 'Écris d’abord quelque chose : même un essai faux ouvre un indice.', 'encore'); return; }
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
    if (s === 2) { const g = J.ecrireGarde(V.garde); z.append(el('p', { class: 'ex-garde' }, 'Nombre gardé : ', el('code', { class: 'ex-gros-code' }, g.texte), ' (écrit en ' + g.base + ')')); }
    z.append(b); b.focus();
  }

  /* ── Verrou 1 : la couleur ── */
  function couleur(z) {
    const [r, g, b] = V.couleur.rgb;
    const photo = el('figure', { class: 'ex-photo ex-photo-marg' });
    photo.append(document.createComment(' Ma couleur exacte est écrite juste en dessous, dans mon style. Pas dans tes yeux. '));
    photo.append(D.margouillat('rgb(' + r + ', ' + g + ', ' + b + ')', 'Le margouillat du verrou 1'));
    photo.append(el('figcaption', { class: 'ap-petit' }, 'Le margouillat du verrou'));
    z.append(msg('Premier verrou. Le mot de passe, c’est la couleur du margouillat de ce cadre.', 'Pas « vert » : sa couleur exacte, comme l’écrit le navigateur, en hexadécimal.'), photo);
    const attendu = V.couleur.reponse.slice(1);
    z.append(blocReponse({
      cle: 'couleur', champs: [champ('rep-couleur', 'Mot de passe (# et 6 chiffres hexadécimaux)', { placeholder: '#', maxlength: '20' })],
      aides: [
        'À l’œil, on ne lit pas une couleur exacte : il existe des milliers de verts. Le navigateur, lui, connaît le sien. Où l’a-t-il écrit' + NB + '?',
        'Clic droit sur le margouillat, puis « Inspecter » (ou la touche F12). Dans le panneau qui s’ouvre, les styles montrent <code>fill: rgb(…)</code> : rouge, vert, bleu, chacun de 0 à 255, en décimal.',
        'Un exemple, sur une autre couleur : <code>rgb(18, 200, 255)</code>. 18 = 1 × 16 + 2 → <code>12</code>. 200 = 12 × 16 + 8 → <code>C8</code> (C vaut 12). 255 = 15 × 16 + 15 → <code>FF</code>. Le mot de passe serait <code>#12C8FF</code>.',
      ],
      juger() {
        const brut = $('rep-couleur').value; if (!normaliser(brut)) return 'vide';
        const s = brut.toUpperCase().replace(/[\s#]/g, '').replace(/^0X/, '');
        if (s === attendu) return true;
        if (s === '2FA84F') return 'Ça, c’est ma signature. Le verrou, c’est le margouillat du cadre.';
        const nb = brut.match(/\d+/g);
        if (nb && nb.length === 3 && nb.map(Number).join() === [r, g, b].join()) return 'Ce sont les bons nombres, mais en décimal. Le verrou attend l’hexadécimal : deux chiffres par couleur.';
        if (/^[0-9A-F]{6}$/.test(s)) {
          const noms = ['rouge', 'vert', 'bleu'];
          return noms.map((n, i) => n.charAt(0).toUpperCase() + n.slice(1) + ' : ' + (s.slice(2 * i, 2 * i + 2) === attendu.slice(2 * i, 2 * i + 2) ? 'juste' : 'pas encore')).join(' · ') + '.';
        }
        if (/^[0-9A-F]{3}$/.test(s)) return 'Il faut six chiffres : deux pour le rouge, deux pour le vert, deux pour le bleu.';
        return 'Le mot de passe : # suivi de 6 chiffres hexadécimaux (0 à 9, A à F).';
      },
      reussi() { (J_().ok = J_().ok || {})[1] = 1; P.sauver(); afficher(); },
    }));
  }

  /* ── Verrou 2 : les mains ── */
  function mains(z) {
    const [e1, e2] = V.mains.exemples, x = V.mains.reponse, base = P.g * 3;
    const heure = (k) => '14:' + String(20 + (P.g * 7 + k * 3) % 39).padStart(2, '0') + ':' + String((P.g * 13 + k * 17) % 60).padStart(2, '0');
    const photo = (valeur, legende, k) => el('figure', { class: 'ex-photo ex-photo-main' },
      D.main(valeur, { id: 'm' + k, manche: V.mains.manche, angle: k === 2 ? V.mains.angle : -V.mains.angle / 2, cam: base + k, heure: heure(k) }),
      el('figcaption', {}, el('span', { class: 'ap-vh' }, D.decrireMain(valeur) + ' '), el('b', {}, 'Légende : '), el('span', { class: 'ex-legende' }, legende)));
    z.append(msg('Mes caméras ont pris trois photos. Sur deux, le nombre est noté. La troisième, c’est ton verrou.', 'Un doigt levé compte. Un doigt baissé aussi.'));
    const galerie = el('div', { class: 'ex-galerie' }, photo(e1, String(e1), 0), photo(e2, String(e2), 1), photo(x, '? (effacée)', 2));
    galerie.prepend(document.createComment(' Les caméras filment les mains de face. Une main, cinq doigts : cinq bits. '));
    z.append(galerie);
    z.append(blocReponse({
      cle: 'mains', champs: [champ('rep-mains', 'Le nombre de la troisième photo (en décimal)', { inputmode: 'numeric', maxlength: '6' })],
      aides: [
        'Sur la photo légendée ' + e2 + ', compte les doigts levés : il n’y en a pas ' + e2 + '. Chaque doigt ne vaut donc pas 1.',
        'Un doigt levé = 1, un doigt baissé = 0 : une main, c’est 5 bits. Sur la photo légendée 1, seul le pouce est levé : il vaut 1. Les autres doigts valent 2, 4, 8 et 16, de l’index à l’auriculaire.',
        'Un exemple, sur une autre main. De gauche à droite (de l’auriculaire au pouce) : baissé, levé, baissé, levé, levé. En binaire : <code>01011</code> = 8 + 2 + 1 = 11.',
      ],
      juger() {
        const brut = $('rep-mains').value; if (!normaliser(brut)) return 'vide';
        const n = lireNombre(brut);
        if (n === x) return true;
        if (Number.isNaN(n)) return 'Écris un nombre en décimal.';
        let compte = 0, inverse = 0; for (let k = 0; k < 5; k++) { compte += (x >> k) & 1; inverse |= ((x >> k) & 1) << (4 - k); }
        if (n === compte) return 'Tu as compté les doigts levés. Regarde les légendes : elles ne comptent pas comme ça.';
        if (n === inverse) return 'Tu lis les doigts dans l’autre sens. Quel doigt compte pour 1' + NB + '? Regarde les photos légendées.';
        if (n > 31) return 'Une main, c’est 5 doigts : 5 bits. Le plus grand nombre possible est 31.';
        return null;
      },
      reussi() { (J_().ok = J_().ok || {})[2] = 1; P.sauver(); afficher(); },
    }));
  }

  /* ── Les morceaux des verrous de classe (le sien, ou celui d'un groupe retiré) ── */
  function morceau(z, s, g) {
    const c = E.lireCode(P.code), mm = g === P.g ? M : J.morceaux(c.lettres, c.groupes, g), pour = g === P.g ? null : g;
    if (pour) z.append(el('p', { class: 'ap-message' }, 'Tu décodes le morceau du groupe ' + g + ', retiré de la partie. ', el('button', { type: 'button', class: 'ap-discret', onclick: () => { aideOrph = null; sceneCle = ''; afficher(); } }, 'Revenir')));
    const fini = () => { action = true; if (pour) { P.rendre(s, pour); aideOrph = null; sceneCle = ''; } else P.rendre(s); afficher(); };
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
        'Dans un paquet de 4 bits, les poids sont 8, 4, 2, 1. Par exemple, A = 10 = 8 + 2 → <code>1010</code> : noir, blanc, noir, blanc.',
        'Un exemple, sur une autre ligne : <code>3C81</code>. 3 → <code>0011</code>, C → <code>1100</code>, 8 → <code>1000</code>, 1 → <code>0001</code>. Les pixels : □□■■ ■■□□ ■□□□ □□□■.',
      ],
      juger() {
        const fausses = [];
        for (const { k, hex } of lignes) {
          const attendu = parseInt(hex, 16).toString(2).padStart(16, '0');
          let n = 0; for (let x = 0; x < 16; x++) if (attendu[x] !== etat[k][x]) n++;
          if (n) fausses.push('ligne ' + (k + 1) + ' : ' + n + ' pixel' + (n > 1 ? 's' : '') + ' à revoir');
        }
        if (!fausses.length) return true;
        if (lignes.every(({ k }) => !etat[k].includes('1'))) return 'Ta bande est toute blanche. Commence par le premier chiffre de la première ligne.';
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
    const accent = octets.some(h => parseInt(h, 16) > 0x7F);
    z.append(msg('Le dossier crache des octets. Chaque groupe en reçoit quelques-uns. Ensemble, ils forment un message.', 'Les tiens sont écrits en ' + base + '. Déchiffre-les : un caractère par case.'));
    z.append(el('p', { class: 'ex-octets' }, ...octets.map(h => el('code', {}, ecrire(h)))));
    const cases = el('div', { class: 'ex-cases' });
    paquets.forEach(({ k }, i) => {
      const inp = el('input', { type: 'text', class: 'ap-champ ex-case', maxlength: '2', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Caractère ' + (i + 1) + ' sur ' + paquets.length, value: etat[k] || '' });
      inp.addEventListener('input', () => {
        let v = inp.value.slice(-1); if (v === ' ') v = ESP;
        inp.value = v; etat[k] = v; P.sauver();
        if (v && inp.nextElementSibling) inp.nextElementSibling.focus();
      });
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Backspace' && !inp.value && inp.previousElementSibling) inp.previousElementSibling.focus(); });
      cases.append(inp);
    });
    z.append(el('div', { class: 'ex-cases-cadre' }, el('p', { class: 'ap-label' }, paquets.length + ' cases pour ' + octets.length + ' octets'), cases, el('p', { class: 'ap-petit', html: 'Pour une espace, appuie sur la barre d’espace : la case affiche ' + ESP + '.' })));
    z.append(blocReponse({
      cle, bouton: 'Envoyer mes caractères', champs: [],
      aides: [
        'Relis la fresque : 41 = A, 42 = B. Et 43' + NB + '? Un octet, un caractère.' + (base === 'binaire' ? ' Tes octets sont en binaire : passe d’abord en hexadécimal, 4 bits par chiffre.' : ''),
        'Cette correspondance a un nom : la table ASCII (de 00 à 7F). Cherche-la sur Internet, ou demande-la à un groupe.' + (accent ? ' As-tu remarqué l’accent' + NB + '? Tu as plus d’octets que de cases : un octet au-delà de 7F n’est pas dans la table ASCII. Ce texte est en UTF-8 : un caractère accentué y tient sur deux octets.' : ''),
        'Un exemple, sur un autre message : <code>4F 4B 20 21</code> → O, K, espace, ! → « OK ! ». Et en UTF-8, <code>C3 A0</code> → « à » : deux octets, un seul caractère.',
      ],
      juger() {
        if (paquets.every(({ k }) => !etat[k])) return 'vide';
        let n = 0, eSansAccent = false;
        for (const { k, octets: o } of paquets) {
          const attendu = J.caractere(o), v = (etat[k] || '') === ESP ? ' ' : (etat[k] || '');
          if (v.toUpperCase() !== attendu.toUpperCase()) { n++; if (o.length > 1 && /^[EeÃã]$/.test(v)) eSansAccent = true; }
        }
        if (!n) return true;
        return (n === 1 ? 'Une case ne va pas encore.' : n + ' cases ne vont pas encore.') + (eSansAccent ? ' Deux de tes octets ne font qu’un seul caractère.' : '');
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
    const signe = octets.some(o => o.signe);
    z.append(blocReponse({
      cle, bouton: 'Envoyer mes valeurs', champs: [el('div', { class: 'ex-octets-champs' }, ...champs)],
      aides: [
        'Un octet = 8 bits, de poids 128, 64, 32, 16, 8, 4, 2, 1.' + (signe ? ' Et le message du déluge commence par un mot : « SIGNÉ ».' : ''),
        'Un octet signé s’écrit en complément à deux : si son premier bit vaut 1, le nombre est négatif. On lit l’octet sans signe, puis on retire 256.',
        'Deux exemples, sur d’autres octets. <code>11111011</code>, signé : sans signe 251, puis 251 − 256 = −5. <code>00101010</code>, signé : premier bit 0, il est positif : 42.',
      ],
      juger() {
        if (octets.every(({ k }) => !normaliser(etat[k]))) return 'vide';
        const msgs = [];
        for (const { k, hex, signe: sg } of octets) {
          const v = lireNombre(String(etat[k] || '').replace(/[−–]/g, '-')), juste = J.valeurOctet(hex, sg);
          if (v === juste) continue;
          if (sg && v === parseInt(hex, 16)) msgs.push(nom(k) + ' : c’est sa lecture sans signe. Relis le début du message du déluge.');
          else msgs.push(nom(k) + ' : pas encore.');
        }
        return msgs.length ? msgs.join(' ') : true;
      },
      reussi: fini,
    }));
  }

  /* ── L'attente : son morceau est rendu, les autres groupes cherchent ── */
  function attente(z, s) {
    z.append(msg('Ton morceau est rendu. Le verrou ne s’ouvre que quand toute la classe a rendu le sien.'));
    const orph = P.enDirect() ? P.orphelins(s) : [];
    if (orph.length) {
      z.append(el('div', { class: 'ap-carte ex-orphelins' }, el('p', {}, 'Des morceaux n’ont plus de groupe (' + liste(orph, 'groupe', 'groupes') + ' retiré' + (orph.length > 1 ? 's' : '') + ') : prends-en un.'),
        ...orph.map(g => el('button', { type: 'button', class: 'ap-bt', onclick: () => { aideOrph = { s, g }; afficher(); } }, 'Décoder le morceau du groupe ' + g))));
    }
    const cherchent = P.enDirect() ? P.cherchent(s) : null;
    if (cherchent && cherchent.length) z.append(el('p', { class: 'ex-gros' }, 'Cherchent encore : ' + liste(cherchent, 'le groupe', 'les groupes') + '.'), el('p', {}, 'Allez les aider : sans donner la réponse, montrez comment vous avez fait.'));
    if (P.sansReseau()) z.append(el('div', { class: 'ap-message' }, el('p', {}, 'Sans réseau : montre ce reçu à ton enseignant·e. Quand tous les groupes auront rendu, il ou elle donnera le code de passage qui ouvre la suite.')));
    z.append(el('p', { class: 'ex-recu' }, 'Ton reçu : ', el('code', { class: 'ex-gros-code' }, P.recu(s))));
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
    const vals = DON.position.map((h, k) => J.valeurOctet(h, k === 0 || k === 4));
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
        'Relis le message du déluge : le premier octet donne les degrés, avec son signe ; chacun des trois autres donne deux chiffres après la virgule, dans l’ordre.',
        'Un exemple, sur d’autres octets : −7 | 12 | 5 | 99 → −7,120599 (5 s’écrit 05 : deux chiffres).',
      ],
      async juger() {
        const a = lire($('rep-lat').value), b = lire($('rep-lon').value);
        if (!normaliser($('rep-lat').value) && !normaliser($('rep-lon').value)) return 'vide';
        if (!a || !b) return 'Écris deux nombres, avec une virgule ou un point (exemple : −7,120599).';
        if (await ouvrirCoffre(a, b)) return true;
        const f = (x) => Number(x).toFixed(6);
        if ((a.split('.')[1] || '').length !== 6 || (b.split('.')[1] || '').length !== 6) return 'Six chiffres après la virgule : deux par octet.';
        if (await essai(f(-Number(a)), f(b)) || await essai(f(a), f(-Number(b)))) return 'Regarde le signe : le premier octet de la latitude est signé.';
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
    z.append(msg('Le boîtier est là, quelque part dans la salle. Il demande une clé, en binaire.', 'Le dossier dit : « le nom de la salle, octet par octet, plus le nombre gardé par chaque groupe ». Tous les groupes. Sans exception.'));
    z.append(el('div', { class: 'ex-boitier-dessin', 'aria-hidden': 'true' }, el('span', {}, '--:--')));
    z.append(blocReponse({
      cle: 'boitier', bouton: 'Entrer la clé', champs: [champ('rep-cle', 'Clé (en binaire)', { maxlength: '40', inputmode: 'numeric' })],
      aides: [
        'Chaque groupe a un nombre dans son carnet, écrit à sa façon. Réunissez-les tous : au tableau, par exemple.',
        'Le nom de la salle s’écrit en octets avec la table ASCII, comme au déluge. Ensuite : tout dans la même base, puis l’addition, posée en binaire avec ses retenues (1 + 1 = 10).',
        'Un exemple, avec une autre salle et deux groupes. « B2 » = <code>42</code> et <code>32</code> (hexadécimal) = 66 et 50. Nombres gardés : <code>0A</code> (hexadécimal) = 10 et <code>00101</code> (binaire) = 5. Somme : 66 + 50 + 10 + 5 = 131 = <code>10000011</code>.',
      ],
      juger() {
        const brut = normaliser($('rep-cle').value); if (!brut) return 'vide';
        const attendu = cleAttendue(), c = E.lireCode(P.code), gardes = J.classe(c.lettres, c.groupes);
        if (!/^[01]+$/.test(brut)) {
          if (/^\d+$/.test(brut) && Number(brut) === attendu) return 'C’est la bonne somme… en décimal. Le boîtier ne lit que le binaire.';
          return 'Le boîtier ne lit que le binaire : des 0 et des 1.';
        }
        const v = parseInt(brut, 2);
        if (v === attendu) return true;
        if (v === attendu - 126) return 'Il manque le nom de la salle.';
        if (gardes.some(x => v === attendu - x)) return 'Il manque un nombre gardé. Avez-vous ceux de tous les groupes' + NB + '?';
        return 'Refais la somme, colonne par colonne.';
      },
      reussi() { P.rendre(6); afficher(); },
    }));
  }
  function boitierReussi(z) {
    z.append(msg('<b>Ta clé est la bonne.</b> Le boîtier attend celle des autres groupes : il faut toute la classe.'));
    const ch = P.cherchent(6) || [];
    if (ch.length) z.append(el('p', { class: 'ex-gros' }, 'Doivent encore entrer la clé : ' + liste(ch, 'le groupe', 'les groupes') + '.'), el('p', {}, 'Allez les aider : la clé est la même pour tout le monde, mais chaque groupe doit la trouver ou la comprendre.'));
  }
  function finale(z) {
    document.body.classList.add('ex-fini');
    z.append(el('div', { class: 'ex-finale' }, el('p', { class: 'ex-finale-ecran', 'aria-hidden': 'true' }, '--:--'), el('h2', { class: 'ap-titre ap-titre-neon' }, 'Désamorcée.')),
      msg('Le compte à rebours s’est arrêté. Merci.', 'Vous avez lu une couleur dans le code, compté sur vos doigts en binaire, peint une image en hexadécimal, décodé de l’ASCII et de l’UTF-8, retrouvé un nombre négatif en complément à deux, et posé une addition binaire. Ensemble.', 'Je disparais. On se recroisera peut-être, dans une autre page.'));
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
