/* Escape NSI : l'écran de l'enseignant·e (MIT, Babash - NSI Tani Malandi). Mode d'emploi : commun/LISEZMOI.md.
   Commun à tous les escape games : réglages (nombre de groupes, durée, bascule, réseau), code et lien de la
   partie, chrono de la classe, suivi des groupes sans classement, validation à la main, groupes retirés,
   reçus et codes de passage (sans réseau). C'est lui qui tient le chrono et l'avancement : il les garde
   dans ce navigateur (pour un rechargement) et les diffuse aux postes ; rien n'est enregistré en ligne.

   Escape.Enseignant(def, { racine, lienPoste, qr }) ; def : la définition du jeu (etapes, portes, garde…). */
(function (R) {
  'use strict';
  const E = R.Escape, el = E.el;
  const bit = (s, k) => !!s && s.charAt(k) === '1';

  E.Enseignant = function (def, opt) {
    const racine = opt.racine, n = def.etapes.length, cle = 'hote:' + def.id;
    let partie = null, lien = null, reglages = null, postes = new Map(), autresHotes = 0, connexion = 'aucune', tic = null, projete = false;
    const id = E.nouvelId();

    // Cet écran est-il relié aux postes ? Non : partie réglée sans réseau, ou lien en direct perdu ou jamais établi.
    // Non relié, il ne sait que ce que disent les reçus tapés et ses propres validations, et ne dit rien d'autre (R26).
    // Sans lien, un poste bascule seul, son faux TD fini ou def.bascule minutes après son entrée (le réglage ne l'atteint pas).
    let coupeA = 0;            // quand cet écran a perdu le lien (0 : relié, ou partie sans réseau)
    // P2 : un poste sans nouvelles de cet écran depuis 30 secondes passe en « sans réseau » ; avant, cet écran ne dit rien de leur affichage
    const postesSansNouvelles = () => reglages.mode === 'sans' || (coupeA && Date.now() - coupeA > 30e3);
    const relie = () => !!reglages && reglages.mode !== 'sans' && connexion !== 'erreur' && connexion !== 'ferme';
    const basculeSeul = () => def.bascule;
    function sauver() { if (partie) E.memoire.ecrire(cle, { reglages, st: partie.st }, 6); }
    function diffuser() { if (partie && lien) lien.envoyer(partie.etat()); }
    // on ne redessine que si quelque chose a changé (un reçu en cours de saisie n'est pas effacé)
    let signature = '';
    function changer(force) {
      sauver(); diffuser();
      const e = partie ? partie.etat() : null; if (e) delete e.r;
      const sig = JSON.stringify([e, [...postes.values()].map(p => p.g).sort(), connexion, autresHotes, projete, partie && partie.st.lance, partie && partie.st.pauseDepuis]);
      if (force || sig !== signature) { signature = sig; dessiner(); } else majChrono();
    }

    /* ── 1. Préparer ── */
    function preparer() {
      const sel = (id, valeurs, defaut, suffixe) => el('select', { id, class: 'ap-champ' }, ...valeurs.map(v => el('option', { value: v, selected: v === defaut }, v + (suffixe || ''))));
      const groupes = sel('r-groupes', Array.from({ length: E.GROUPES_MAX }, (_, i) => i + 1), 8);
      const duree = sel('r-duree', [20, 25, 30, 35, 40, 45, 50, 55, 60], def.duree, ' min');
      const bascule = sel('r-bascule', [2, 3, 4, 5, 6, 8], def.bascule, ' min');
      const reseau = el('fieldset', { class: 'ex-choix' }, el('legend', { class: 'ap-label' }, 'Le lien entre les postes'),
        el('label', {}, el('input', { type: 'radio', name: 'r-reseau', value: 'direct', checked: E.modeDemande() !== 'sans' }), ' En direct, par le réseau (comme QuizzNSI) : rien n’est enregistré'),
        el('label', {}, el('input', { type: 'radio', name: 'r-reseau', value: 'sans', checked: E.modeDemande() === 'sans' }), ' Sans réseau entre les postes : tu valides à la main, les groupes te dictent leurs reçus'));
      const f = el('form', { class: 'ap-carte ex-preparer', novalidate: true },
        el('h2', { class: 'ap-sous' }, 'Préparer la partie'),
        el('div', { class: 'ex-reglages' },
          el('div', {}, el('label', { class: 'ap-label', for: 'r-groupes' }, 'Nombre de groupes (un groupe = un poste)'), groupes),
          el('div', {}, el('label', { class: 'ap-label', for: 'r-duree' }, 'Durée du jeu (compte à rebours de la classe)'), duree),
          el('div', {}, el('label', { class: 'ap-label', for: 'r-bascule' }, 'Le faux départ dure au plus'), bascule)),
        reseau,
        el('p', { class: 'ap-petit', id: 'r-bascule-note' }),
        el('p', { class: 'ap-petit' }, 'Le jeu répartit les morceaux (lignes de la fresque, octets du déluge, octets de la position) entre les groupes, selon leur nombre. Le nombre de groupes est dans le code de la partie : pour le changer, prépare une nouvelle partie.'),
        el('button', { type: 'submit', class: 'ap-bt ap-bt-principal ap-bt-grand' }, 'Préparer la partie'));
      // sans réseau, le délai du faux départ ne peut pas atteindre les postes : il vaut def.bascule, et c'est dit
      const majBascule = () => {
        const sans = f.querySelector('input[name=r-reseau]:checked').value === 'sans';
        bascule.disabled = sans; if (sans) bascule.value = String(def.bascule);
        f.querySelector('#r-bascule-note').textContent = sans ? 'Sans réseau, chaque poste bascule seul : à la fin de son faux TD, ou ' + def.bascule + ' min après l’entrée de son groupe (ce délai ne se règle pas).' : '';
      };
      f.addEventListener('change', majBascule);
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        reglages = { G: Number(groupes.value), duree: Number(duree.value), bascule: Number(bascule.value), mode: f.querySelector('input[name=r-reseau]:checked').value === 'sans' ? 'sans' : (E.modeDemande() === 'demo' ? 'demo' : 'direct') };
        partie = E.Partie(def, E.nouvellesLettres(), reglages.G, reglages);
        ouvrir();
        empreintes();
      });
      racine.replaceChildren(f);
      majBascule();
    }

    // les empreintes des codes de passage « en direct » (une fraction de seconde par porte), puis l'état les porte
    function empreintes() { if (partie && partie.st.secret) partie.preparerEmpreintes().then(() => changer(true)).catch(() => { /* WebCrypto absente : codes sans réseau seulement */ }); }

    /* ── 2. Le lien en direct ── */
    function ouvrir() {
      if (lien) lien.fermer();
      postes = new Map(); connexion = reglages.mode === 'sans' ? 'sans' : 'connexion';
      lien = E.ouvrirLien(def.id + ':' + partie.lettres + '-' + partie.G, { id, r: 'hote' }, {
        onMessage(m) {
          if (!m || typeof m !== 'object') return;
          // un message reçu prouve que le lien est revenu : cet écran est de nouveau relié
          if (connexion === 'erreur' || connexion === 'ferme') { connexion = 'connecte'; coupeA = 0; }
          if (m.t === 'rendu' && E.renduValide(m, partie.G, n)) { partie.rendu(m.g, m.s, m.pour); changer(); }
          else if (m.t === 'bonjour') diffuser();
        },
        onPresence(liste) {
          const vus = new Map(); autresHotes = 0;
          for (const p of liste) {
            if (!E.presenceValide(p, partie.G, n)) continue;
            if (p.r === 'hote') { if (p.id !== id) autresHotes++; continue; }
            vus.set(p.id, p); partie.presence(p);
          }
          postes = vus; changer();
        },
        onEtat(e) { if ((e === 'erreur' || e === 'ferme') && !coupeA) coupeA = Date.now(); if (e === 'connecte') coupeA = 0; connexion = e; if (e === 'connecte') diffuser(); changer(); },
      }, reglages.mode);
      clearInterval(tic);
      tic = setInterval(() => { if (partie) { partie.recalculer(); diffuser(); sauver(); majChrono(); } }, 2000);
      changer();
    }

    /* ── 3. L'écran de la partie ── */
    const etapeNom = (s) => { const et = def.etapes[s]; return et.verrou ? 'Verrou ' + et.verrou + ' · ' + et.nom : et.nom; };
    function majChrono() {
      const c = document.getElementById('ens-chrono'); if (!c || !partie) return;
      const st = partie.st;
      if (!st.lance) { c.textContent = E.formatTemps(st.duree + st.ajout); c.dataset.etat = 'attente'; return; }
      const r = partie.reste();
      c.textContent = (r < 0 ? '+' : '') + E.formatTemps(r);
      c.dataset.etat = st.fini ? 'fini' : r < 0 ? 'prolongation' : st.pauseDepuis ? 'pause' : 'marche';
      const lib = document.getElementById('ens-chrono-lib');
      if (lib) lib.textContent = st.fini ? 'Partie finie : le chrono s’est arrêté.' : r < 0 ? 'Prolongation : rien n’explose, la classe finit.' : st.pauseDepuis ? 'En pause.' : !relie() ? (postesSansNouvelles() ? 'Compte à rebours de la classe, sur cet écran seulement : les postes sans nouvelles de cet écran ne l’affichent pas.' : 'Lien perdu : dans les 30 secondes, les postes sans nouvelles de cet écran passent en « sans réseau ».') : st.b ? 'Compte à rebours de la classe (visible sur les postes).' : 'Faux départ en cours : le compte à rebours n’apparaît sur les postes qu’à la bascule.';
    }
    function bouton(texte, fn, attrs) { return el('button', Object.assign({ type: 'button', class: 'ap-bt', onclick: () => { fn(); changer(true); } }, attrs || {}), texte); }

    function dessiner() {
      if (!partie) return;
      const st = partie.st, G = partie.G, code = E.ecrireCode(partie.lettres, G);
      // ce que les postes ont vu quand cet écran était relié : un verrou ouvert, la partie finie (pas de code à redonner)
      if (relie()) { st.vu = (st.vu || '0'.repeat(n)).split('').map((c, k) => c === '1' || bit(st.ouv, k) ? '1' : '0').join(''); if (st.fini) st.finVu = 1; }
      const url = opt.lienPoste(code, reglages.mode);
      const enDirect = reglages.mode !== 'sans';
      const etatLien = reglages.mode === 'sans' ? 'Sans réseau entre les postes : tu valides les étapes à la main (reçus dictés par les groupes) et tu donnes les codes de passage.'
        : reglages.mode === 'demo' ? 'Mode démo : la partie passe entre les onglets de ce navigateur. Garde cet écran dans sa propre fenêtre : le navigateur ralentit un onglet caché.'
        : connexion === 'connecte' ? 'En direct : les postes se relient à cet écran. Rien n’est enregistré en ligne.'
        : connexion === 'connexion' ? 'Connexion au lien en direct…' : 'Pas de lien en direct (réseau ou service injoignable) : un poste sans nouvelles de cet écran depuis 30 secondes passe en « sans réseau ». Tape les reçus que les groupes te dictent et donne les codes de passage.';

      // le code, le lien, le QR code
      const qr = el('div', { class: 'ap-qr ex-qr' }); if (opt.qr) qr.innerHTML = opt.qr(url);
      const tete = el('section', { class: 'ap-carte ex-ens-tete' + (projete ? ' ex-cache-projete' : '') },
        el('div', { class: 'ex-ens-code' }, el('p', { class: 'ap-label' }, 'Code de la partie'), el('p', { class: 'ap-code-seance' }, code),
          el('p', { class: 'ap-petit' }, 'Lien des postes : ', el('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace(/^https?:\/\//, ''))),
          el('p', { class: 'ap-petit' }, 'Chaque groupe entre ce code et son numéro (1 à ' + G + '). Garde cet écran pour toi au début : le jeu commence comme un TD ordinaire.')),
        qr);
      // le chrono et les commandes
      const cmd = el('div', { class: 'ex-ligne' });
      if (!st.lance) cmd.append(bouton('Lancer la partie', () => partie.lancer(), { class: 'ap-bt ap-bt-principal ap-bt-grand' }),
        el('p', { class: 'ap-petit ex-lancer-note' }, relie() ? 'Lance quand les groupes ont commencé le faux TD : le chrono part tout de suite ; la bascule a lieu quand tous ont fini le TD (ou après ' + Math.round(st.bascule / 60e3) + ' min).'
          : 'Le chrono de cet écran part tout de suite. Sans lien, chaque poste bascule seul : à la fin de son faux TD, ou ' + basculeSeul() + ' min après l’entrée de son groupe.'));
      else if (st.fini) { /* « Partie finie : le chrono s'est arrêté. » est déjà sous le chrono */ }
      else if (!projete) {     // projeté : seulement « Quitter la projection »
        // sans réseau, cet écran n'atteint aucun poste : chaque poste bascule seul (R26)
        if (!st.b && relie()) cmd.append(bouton('Déclencher la bascule maintenant', () => partie.basculer()));
        if (!relie() && !st.b) cmd.append(el('p', { class: 'ap-petit ex-lancer-note' }, 'Cet écran n’atteint pas les postes : chaque poste bascule seul, à la fin de son faux TD, ou ' + basculeSeul() + ' min après l’entrée de son groupe.'));
        cmd.append(bouton('+ 1 min', () => partie.ajouter(60e3)), bouton('+ 5 min', () => partie.ajouter(300e3)), bouton('− 1 min', () => partie.ajouter(-60e3)));
        cmd.append(st.pauseDepuis ? bouton('Reprendre le chrono', () => partie.pause(false)) : bouton('Mettre en pause', () => partie.pause(true)));
      }
      cmd.append(el('button', { type: 'button', class: 'ap-bt', 'aria-pressed': String(projete), onclick: () => { projete = !projete; document.body.classList.toggle('ap-projete', projete); changer(true); } }, projete ? 'Quitter la projection' : 'Projeter (sans codes ni réglages)'));
      const chrono = el('section', { class: 'ap-carte ex-ens-chrono' }, el('p', { class: 'ap-label' }, 'Temps de la classe'), el('p', { class: 'ex-gros-chrono', id: 'ens-chrono', role: 'timer' }), el('p', { class: 'ap-petit', id: 'ens-chrono-lib' }), cmd,
        el('p', { class: 'ap-message' + (connexion === 'erreur' && enDirect && reglages.mode !== 'demo' ? ' ap-message-encore' : '') }, etatLien),
        autresHotes ? el('p', { class: 'ap-message ap-message-encore' }, 'Attention : un autre écran d’enseignant·e est ouvert sur cette partie (autre onglet ou autre ordinateur). Garde un seul écran.') : '');

      // l'avancement de la classe, verrou par verrou (des nombres, jamais un classement)
      const actifs = partie.actifs();
      const lignesClasse = def.etapes.map((et, s) => {
        const accord = (k, un, plusieurs) => k + ' groupe' + (k > 1 ? 's' : '') + ' sur ' + actifs.length + ' ' + (k > 1 ? plusieurs : un);
        if (s === 0) {
          if (!relie()) return el('li', {}, el('b', {}, et.nom + ' : '), 'cet écran ne le voit pas.');
          const faits = actifs.filter(g => bit(st.m[g - 1], 0) || st.e[g - 1] > 0).length; return el('li', {}, el('b', {}, et.nom + ' : '), accord(faits, st.b ? 'l’a fini ou passé' : 'l’a fini', st.b ? 'l’ont fini ou passé' : 'l’ont fini') + (st.b ? ' · bascule faite' : ''));
        }
        if (et.type === 'classe') {
          const mq = partie.manque(s), orph = mq.orphelins.length ? (projete ? ' · des morceaux sans groupe' : ' · morceaux sans groupe : ' + mq.orphelins.join(', ')) : '';
          if (relie()) {
            const rendus = actifs.filter(g => bit(st.m[g - 1], s) || st.e[g - 1] > s).length;
            const txt = bit(st.ouv, s) ? 'ouvert pour la classe' : rendus + ' morceau' + (rendus > 1 ? 'x' : '') + ' rendu' + (rendus > 1 ? 's' : '') + ' sur ' + actifs.length + orph;
            return el('li', {}, el('b', {}, etapeNom(s) + ' : '), txt, !projete && mq.groupes.length && rendus ? el('span', { class: 'ap-petit' }, ' (manquent : ' + mq.groupes.join(', ') + ')') : '');
          }
          // P1 : non relié, l'écran ne dit que ce qu'il a compté (quelle qu'en soit l'origine) ; P3 : « ouvert » ne se dit pas
          const comptes = actifs.filter(g => bit(st.m[g - 1], s)), plein = !st.cov[s].includes('0');
          const porte = def.portes.find(p => p.ouvre && p.etape === s);
          if (bit(st.vu, s)) return el('li', {}, el('b', {}, etapeNom(s) + ' : '), 'ouvert sur les postes avant la coupure.');
          if (plein) return el('li', {}, el('b', {}, etapeNom(s) + ' : '), 'tous les morceaux sont comptés par cet écran' + (projete || !porte ? '.' : ' : donne le code « ' + porte.nom + ' ».'));
          const pas = actifs.filter(g => !bit(st.m[g - 1], s));
          return el('li', {}, el('b', {}, etapeNom(s) + ' : '), comptes.length + ' morceau' + (comptes.length > 1 ? 'x' : '') + ' compté' + (comptes.length > 1 ? 's' : '') + ' par cet écran sur ' + actifs.length + orph,
            !projete && pas.length && comptes.length ? el('span', { class: 'ap-petit' }, ' (pas encore comptés : ' + pas.join(', ') + ')') : '');
        }
        if (et.type === 'final') { const f = actifs.filter(g => bit(st.m[g - 1], s)).length; return el('li', {}, el('b', {}, etapeNom(s) + ' : '), st.fini ? 'désamorcé par toute la classe' : (relie() ? accord(f, 'a la clé', 'ont la clé') : accord(f, 'a la clé, comptée par cet écran', 'ont la clé, comptée par cet écran'))); }
        if (!relie()) return el('li', {}, el('b', {}, etapeNom(s) + ' : '), 'cet écran ne le voit pas.');
        const passes = actifs.filter(g => st.e[g - 1] > s).length;
        return el('li', {}, el('b', {}, etapeNom(s) + ' : '), accord(passes, 'l’a ouvert', 'l’ont ouvert'));
      });
      // en projection : l'avancement de la classe seulement, sans aucun numéro de groupe (on ne se compare pas)
      const attendent = st.fini ? [] : def.etapes.map((et, s) => et.type === 'classe' && !bit(st.ouv, s) && (relie() || st.cov[s].includes('0')) && actifs.some(g => bit(st.m[g - 1], s) || (relie() && st.e[g - 1] > s)) ? et : null).filter(Boolean);
      const classe = el('section', { class: 'ap-carte' }, el('h2', { class: 'ap-sous' }, 'La classe'), el('ul', { class: 'ex-liste' }, ...lignesClasse),
        projete && attendent.length ? el('p', { class: 'ap-petit' }, attendent.map(et => 'Verrou ' + et.verrou).join(', ') + ' : attend' + (attendent.length > 1 ? 'ent' : '') + ' encore des morceaux. Les groupes qui ont fini peuvent aider les autres.') : '',
        st.fini ? el('p', { class: 'ap-message' }, el('b', {}, 'Désamorcée. '), 'Toute la classe a trouvé la clé.' + (!relie() && !projete && !st.finVu ? ' Cet écran ne peut pas le dire aux postes : donne aux groupes le code de passage « La fin ».' : '')) : '');

      // les groupes, par numéro (aucun classement, aucun temps)
      const lignes = [];
      for (let g = 1; g <= G; g++) {
        const retire = bit(st.x, g - 1), s = st.e[g - 1], et = def.etapes[s];
        const nb = [...postes.values()].filter(p => p.g === g).length;
        const dernier = (() => { for (let k = n - 1; k >= 1; k--) if (def.etapes[k].type !== 'poste' && bit(st.m[g - 1], k)) return k; return -1; })();
        const ou = !relie()
          ? (dernier >= 1 ? (def.etapes[dernier].type === 'final' ? 'clé comptée par cet écran' : 'dernier morceau compté par cet écran : ' + etapeNom(dernier)) : 'cet écran ne le voit pas')
          : s === 0 ? (bit(st.m[g - 1], 0) ? 'faux départ fini' : 'faux départ') : etapeNom(s) + (et.type !== 'poste' && bit(st.m[g - 1], s) ? (et.type === 'final' ? ' · clé trouvée' : ' · morceau rendu') : ' · cherche');
        // le reçu ne sert que sans réseau (réglage, lien en panne, ou poste jamais relié)
        const avecRecu = !relie() || !nb;
        const champRecu = el('input', { type: 'text', class: 'ap-champ ap-champ-code ex-champ-recu', maxlength: '4', 'aria-label': 'Reçu du groupe ' + g, autocomplete: 'off' });
        const zr = el('span', { class: 'ap-petit', role: 'status' });
        const formRecu = el('form', { class: 'ex-recu-form', novalidate: true }, champRecu, el('button', { type: 'submit', class: 'ap-bt ap-bt-mini' }, 'Reçu'), zr);
        formRecu.addEventListener('submit', (ev) => { ev.preventDefault(); const r = partie.recu(g, champRecu.value); zr.textContent = r >= 0 ? 'reçu valable (' + def.etapes[r].nom + ')' : 'reçu inconnu'; if (r >= 0) { changer(true); } });
        const garde = def.garde ? def.garde(partie.lettres, G, g) : null;
        lignes.push(el('tr', { class: retire ? 'ex-retire' : '' },
          el('th', { scope: 'row' }, 'Groupe ' + g),
          el('td', {}, !relie() ? '—' : nb ? (nb > 1 ? nb + ' postes' : 'en ligne') : 'pas vu'),
          el('td', {}, retire ? 'retiré' : ou),
          projete ? '' : el('td', {}, el('div', { class: 'ex-actions' },
            retire ? '' : el('button', { type: 'button', class: 'ap-bt ap-bt-mini', title: 'Pour un poste en panne : l’étape en cours de ce groupe est comptée comme faite.', onclick: () => {
              const ici = st.e[g - 1], quoi = ici === 0 ? 'le faux TD' : etapeNom(ici) + (def.etapes[ici].type === 'classe' ? ' (son morceau)' : '');
              const avert = relie() ? '' : ' Sans lien, cela ne compte que sur cet écran (l’étape d’après tes reçus) : pour débloquer le poste, donne au groupe le code de passage du verrou suivant.';
              if (R.confirm('Valider à la main ' + quoi + ' pour le groupe ' + g + ' ? Cela ne se défait pas.' + avert)) { partie.valider(g); changer(true); }
            } }, 'Valider l’étape à la main'),
            retire ? bouton('Remettre', () => partie.remettre(g), { class: 'ap-bt ap-bt-mini' }) : bouton('Retirer', () => { if (R.confirm('Retirer le groupe ' + g + ' ? Ses morceaux passeront aux groupes qui ont fini.')) partie.retirer(g); }, { class: 'ap-bt ap-bt-mini' }),
            avecRecu ? formRecu : '')),
          projete ? '' : el('td', {}, garde && (retire || !relie()) ? el('span', {}, el('code', {}, garde.texte), ' (' + garde.base + ')') : el('span', { class: 'ap-petit' }, 'caché'))));
      }
      const groupes = projete ? '' : el('section', { class: 'ap-carte' }, el('h2', { class: 'ap-sous' }, 'Les groupes'),
        el('div', { class: 'ex-table-cadre' }, el('table', { class: 'ex-table ex-table-groupes' },
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Groupe'), el('th', { scope: 'col' }, 'Poste'), el('th', { scope: 'col' }, 'Où il en est'), projete ? '' : el('th', { scope: 'col' }, 'Actions'), projete ? '' : el('th', { scope: 'col' }, 'Nombre gardé'))),
          el('tbody', {}, ...lignes))),
        projete ? '' : el('p', { class: 'ap-petit' }, 'Le nombre gardé d’un groupe sert à la clé finale : il n’est affiché ici que pour un groupe retiré (ou quand cet écran n’est pas relié aux postes), pour que tu le donnes à la classe.'));

      // les codes de passage (à ne pas projeter)
      const listeCodes = (sansSecret) => el('ul', { class: 'ex-liste ex-codes' }, ...partie.codes(sansSecret).map(({ porte, code }) => el('li', {}, el('code', { class: 'ex-gros-code' }, code), ' ', porte.nom)));
      const codes = projete ? '' : el('details', { class: 'ap-carte ap-carte-douce' }, el('summary', {}, el('b', {}, 'Codes de passage'), ' (à ne pas projeter)'),
        el('p', { class: 'ap-petit' }, 'Un code de passage ouvre une porte sur un poste : reprise sur un autre ordinateur, poste en panne, partie sans réseau. Au tableau, donne celui d’une étape de classe seulement quand tous les groupes ont rendu leur morceau.'),
        st.secret ? [
          el('p', { class: 'ap-petit' }, 'Pour un poste relié à cet écran : ces codes viennent d’un secret tiré ici, qui ne quitte pas cet écran ; un poste ne peut pas les calculer.'),
          listeCodes(false),
          el('details', {}, el('summary', {}, 'Pour un poste qui ne s’est jamais relié à cet écran (« pas vu », réseau en panne dès le début)'), listeCodes(true)),
        ] : [el('p', { class: 'ap-petit' }, 'Sans réseau, un poste ne reçoit rien : ces codes se calculent à partir du code de la partie (un·e élève qui lit le code du jeu et sait programmer peut les retrouver).'), listeCodes(true)]);
      const fin = projete ? '' : el('p', {}, el('button', { type: 'button', class: 'ap-discret', onclick: () => { if (R.confirm('Terminer cette partie et en préparer une nouvelle ? L’avancement de celle-ci sera effacé de cet écran.')) { E.memoire.effacer(cle); if (lien) lien.fermer(); lien = null; partie = null; clearInterval(tic); preparer(); } } }, 'Nouvelle partie'));
      racine.replaceChildren(tete, el('div', { class: 'ex-ens-grille' }, chrono, classe), groupes, codes, fin);
      majChrono();
    }

    // au chargement : une partie en cours dans ce navigateur reprend (rechargement, onglet rouvert)
    const sauve = E.memoire.lire(cle);
    if (sauve && sauve.reglages && sauve.st) { reglages = sauve.reglages; partie = E.Partie(def, sauve.st.lettres, sauve.st.G, reglages, sauve.st); ouvrir(); empreintes(); }
    else preparer();
    return { partie: () => partie };
  };
})(window);
