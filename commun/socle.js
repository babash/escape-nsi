/* Escape NSI : le socle commun des escape games (MIT, Babash - NSI Tani Malandi).
   Mode d'emploi : commun/LISEZMOI.md.

   Ce fichier ne contient rien de propre à un jeu : codes de séance, hasard reproductible,
   répartition des morceaux entre les groupes, mémoire de l'appareil, empreintes et coffres
   chiffrés, codes de passage et reçus, lien en direct entre les postes (comme QuizzNSI :
   canaux temps réel sans table, rien d'enregistré en ligne), chrono, échelle d'aide
   sans solution, et deux petits outils de page. */
(function (R) {
  'use strict';
  const E = R.Escape = R.Escape || {};
  E.VERSION = '1.0.0';
  E.GROUPES_MAX = 16;

  /* ── Outils de page ───────────────────────── */
  // el('p', { class: 'x', onclick: f }, 'texte', autreElement) : jamais de HTML venu de l'extérieur
  E.el = function (tag, attrs, ...enfants) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k === 'html') n.innerHTML = v;              // seulement pour des textes du jeu, jamais reçus
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const e of enfants.flat()) if (e !== null && e !== undefined && e !== false) n.append(e instanceof Node ? e : String(e));
    return n;
  };
  E.$ = (id) => document.getElementById(id);
  E.calme = () => { try { return R.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  /* ── Code de séance : 4 lettres et le nombre de groupes ── */
  // « KTRB-8 » : les 4 lettres nomment la séance (et sa graine), le nombre dit combien de groupes.
  // Le nombre est dans le code pour que chaque poste puisse tout calculer, même sans réseau.
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sans I ni O, faciles à confondre
  E.ALPHA = ALPHA;
  E.nouvellesLettres = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map(x => ALPHA[x % 24]).join(''); };
  E.ecrireCode = (lettres, groupes) => lettres + '-' + groupes;
  E.lireCode = function (t) {
    const s = String(t || '').toUpperCase().normalize('NFD').replace(/\p{M}/gu, '');
    const m = s.replace(/[^A-Z0-9]/g, '').match(/^([A-Z0O1]{4})(\d{1,2})$/);
    if (!m) return null;
    const lettres = m[1].replace(/0/g, 'O').replace(/1/g, 'I');
    const groupes = Number(m[2]);
    if ([...lettres].some(x => !ALPHA.includes(x))) return null;
    if (!(groupes >= 1 && groupes <= E.GROUPES_MAX)) return null;
    return { lettres, groupes, code: E.ecrireCode(lettres, groupes) };
  };

  /* ── Hasard reproductible (le même que QuizzNSI) ── */
  E.graine = function (texte) { let h = 0x811c9dc5; for (const c of String(texte)) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
  E.hasard = function (graine) {
    let a = graine >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  };
  E.ent = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  E.melanger = function (liste, r) { const l = liste.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  /* ── Répartition des morceaux entre les groupes ── */
  // n morceaux, G groupes : le groupe g (de 1 à G) reçoit des morceaux qui se suivent.
  // Plus de groupes que de morceaux : des groupes ont le même morceau (une sécurité, pas un doublon de travail perdu).
  E.repartir = function (n, groupes, g) {
    if (groupes >= n) return [(g - 1) % n];
    const debut = Math.floor((g - 1) * n / groupes), fin = Math.floor(g * n / groupes), r = [];
    for (let k = debut; k < fin; k++) r.push(k);
    return r;
  };
  // Qui tient le morceau k ?
  E.tenants = function (n, groupes, k) { const r = []; for (let g = 1; g <= groupes; g++) if (E.repartir(n, groupes, g).includes(k)) r.push(g); return r; };
  // Les morceaux du groupe g pour l'étape s : le jeu peut donner sa propre répartition (def.morceaux),
  // par exemple tournée selon le code de partie, pour que les morceaux difficiles ne tombent pas toujours
  // sur le même numéro de groupe ; sinon, la répartition en paquets qui se suivent.
  E.morceauxDe = (def, s, lettres, groupes, g) => def.morceaux ? def.morceaux(s, lettres, groupes, g) : E.repartir(def.etapes[s].morceaux, groupes, g);

  /* ── Mémoire de l'appareil (rechargement, coupure) ── */
  // Tout ce qui est gardé l'est sur l'appareil, avec une date de fin ; rien n'est envoyé.
  const PREFIXE = 'escape-nsi:';
  E.memoire = {
    lire(cle) {
      try {
        const v = JSON.parse(localStorage.getItem(PREFIXE + cle));
        if (!v || typeof v !== 'object' || !(v.jusqua > Date.now())) { localStorage.removeItem(PREFIXE + cle); return null; }
        return v.valeur;
      } catch (e) { return null; }
    },
    ecrire(cle, valeur, heures) {
      try { localStorage.setItem(PREFIXE + cle, JSON.stringify({ jusqua: Date.now() + (heures || 12) * 3600e3, valeur })); return true; } catch (e) { return false; }
    },
    effacer(cle) { try { localStorage.removeItem(PREFIXE + cle); } catch (e) { /* rien */ } },
    // au chargement : on efface tout ce qui a dépassé sa date
    menage() {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (!k || !k.startsWith(PREFIXE)) continue;
          let ok = false;
          try { const v = JSON.parse(localStorage.getItem(k)); ok = v && v.jusqua > Date.now(); } catch (e) { ok = false; }
          if (!ok) localStorage.removeItem(k);
        }
      } catch (e) { /* stockage bloqué */ }
    },
  };

  /* ── Empreintes et coffres ─────────────────── */
  const texteVersOctets = (t) => new TextEncoder().encode(t);
  const hex = (buf) => [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  // L'empreinte SHA-256 d'un texte (en hexadécimal) : on compare des empreintes, jamais des réponses en clair.
  E.empreinte = async (texte) => hex(await crypto.subtle.digest('SHA-256', texteVersOctets(texte)));
  // Un coffre { iv, donnees } (AES-GCM) s'ouvre avec la clé SHA-256(secret) ; un mauvais secret rend null.
  E.ouvrirCoffre = async function (coffre, secret) {
    try {
      const cle = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', texteVersOctets(secret)), 'AES-GCM', false, ['decrypt']);
      const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(coffre.iv) }, cle, b64(coffre.donnees));
      return JSON.parse(new TextDecoder().decode(clair));
    } catch (e) { return null; }
  };

  /* ── Codes de passage et reçus ─────────────── */
  // Un code de passage (4 lettres) ouvre une porte ; un reçu (3 lettres) dit qu'un groupe a rendu un morceau.
  // - En direct (ou en démo), un code de passage vient d'un SECRET tiré sur l'écran de l'enseignant·e, qui ne
  //   le quitte jamais : les postes ne reçoivent que l'empreinte LENTE de chaque code (PBKDF2, 600 000 tours),
  //   assez pour vérifier un code tapé (une fraction de seconde), trop pour essayer les 331 776 codes pendant
  //   une séance (plusieurs heures sur un ordinateur de la salle).
  // - Sans réseau, le poste ne reçoit rien : le code se calcule à partir du code de partie, comme le reçu.
  //   Un·e élève qui lit ce fichier et sait programmer peut donc le recalculer ; c'est la limite, dite dans le LISEZMOI.
  E.lettres = function (texte, n) { const r = E.hasard(E.graine(texte)); let s = ''; for (let i = 0; i < n; i++) s += ALPHA[Math.floor(r() * 24)]; return s; };
  E.codePassage = (jeu, lettres, groupes, porte, secret) => secret
    ? E.lettres('passage|' + secret + '|' + jeu + '|' + porte, 4)
    : E.lettres('passage|' + jeu + '|' + lettres + '|' + groupes + '|' + porte, 4);
  E.nouveauSecret = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
  E.TOURS_EMPREINTE = 600000;
  E.empreinteLente = async function (code, jeu, lettres, groupes) {
    const cle = await crypto.subtle.importKey('raw', texteVersOctets(E.lireLettres(code)), 'PBKDF2', false, ['deriveBits']);
    const sel = texteVersOctets('escape-nsi|passage|' + jeu + '|' + lettres + '|' + groupes);
    return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: E.TOURS_EMPREINTE }, cle, 64));
  };
  E.recu = (jeu, lettres, groupes, g, etape) => E.lettres('recu|' + jeu + '|' + lettres + '|' + groupes + '|' + g + '|' + etape, 3);
  E.lireLettres = (t) => String(t || '').toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/1/g, 'I');

  /* ── Le lien en direct entre les postes (comme QuizzNSI) ── */
  // Rien n'est enregistré en ligne : une partie est un canal temps réel de Supabase (diffusion et
  // présence), sans aucune table. Ce qui passe : un numéro de groupe et l'état d'avancement.
  // Trois modes : 'direct' (le réseau), 'demo' (entre les onglets d'un navigateur), 'sans' (aucun lien).
  const params = new URLSearchParams(location.search);
  E.modeDemande = function () {
    const cfg = R.ESCAPE_CONFIG;
    try {
      if (params.get('demo') === '0') sessionStorage.removeItem(PREFIXE + 'demo');
      else if (params.has('demo')) sessionStorage.setItem(PREFIXE + 'demo', '1');
      if (sessionStorage.getItem(PREFIXE + 'demo') === '1') return 'demo';
    } catch (e) { if (params.has('demo')) return 'demo'; }
    if (params.has('sansreseau')) return 'sans';
    return cfg && cfg.SUPABASE_URL && R.TempsReel ? 'direct' : 'demo';
  };

  // ouvrirLien(nom, moi, { onMessage, onPresence, onEtat }, mode) renvoie { envoyer, maj, fermer, mode }.
  // onEtat reçoit 'connexion', 'connecte', 'erreur' ou 'ferme'.
  E.ouvrirLien = function (nom, moi, rappels, mode) {
    if (mode === 'demo') return lienDemo(nom, moi, rappels);
    if (mode === 'direct') return lienDirect(nom, moi, rappels);
    setTimeout(() => rappels.onEtat('sans'), 0);
    return { envoyer() {}, maj() {}, fermer() {}, mode: 'sans' };
  };

  function lienDirect(nom, moi, { onMessage, onPresence, onEtat }) {
    const cfg = R.ESCAPE_CONFIG, vide = { envoyer() {}, maj() {}, fermer() {}, mode: 'direct' };
    let client, ch, info = Object.assign({}, moi), fini = false, delai;
    try {
      const url = cfg.SUPABASE_URL.replace(/^http/, 'ws') + '/realtime/v1';
      client = new R.TempsReel.RealtimeClient(url, { params: { apikey: cfg.SUPABASE_KEY, eventsPerSecond: 10 } });
      ch = client.channel('escape-nsi:' + nom, { config: { broadcast: { self: false, ack: false }, presence: { key: moi.id } } });
    } catch (e) { setTimeout(() => onEtat('erreur'), 0); return vide; }
    onEtat('connexion');
    delai = setTimeout(() => { if (!fini) onEtat('erreur'); }, 12000);
    ch.on('broadcast', { event: 'm' }, ({ payload }) => { if (payload && typeof payload === 'object') onMessage(payload); });
    ch.on('presence', { event: 'sync' }, () => onPresence(Object.values(ch.presenceState()).flat()));
    ch.subscribe(async st => {
      if (st === 'SUBSCRIBED') { fini = true; clearTimeout(delai); onEtat('connecte'); try { await ch.track(info); } catch (e) { /* présence plus tard */ } }
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') onEtat('erreur');
      else if (st === 'CLOSED') onEtat('ferme');
    });
    return {
      envoyer(msg) { try { const p = ch.send({ type: 'broadcast', event: 'm', payload: msg }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* hors ligne */ } },
      maj(plus) { info = Object.assign({}, info, plus); try { const p = ch.track(info); if (p && p.catch) p.catch(() => {}); } catch (e) { /* rien */ } },
      fermer() { clearTimeout(delai); try { ch.unsubscribe(); client.disconnect(); } catch (e) { /* rien */ } },
      mode: 'direct',
    };
  }

  function lienDemo(nom, moi, { onMessage, onPresence, onEtat }) {
    const bc = new BroadcastChannel('escape-nsi-demo:' + nom), vus = new Map();
    let info = Object.assign({}, moi);
    const publier = () => onPresence([info].concat([...vus.values()].map(v => v.info)));
    const battre = () => bc.postMessage({ k: 'p', info });
    bc.onmessage = ({ data }) => {
      if (!data || typeof data !== 'object') return;
      if (data.k === 'p' && data.info && typeof data.info.id === 'string') { const neuf = !vus.has(data.info.id); vus.set(data.info.id, { info: data.info, vu: Date.now() }); publier(); if (neuf) battre(); }
      else if (data.k === 'q') { vus.delete(data.id); publier(); }
      else if (data.k === 'm') onMessage(data.msg);
    };
    const tic = setInterval(() => { battre(); const t = Date.now(); let ch = false; for (const [id, v] of vus) if (t - v.vu > 7000) { vus.delete(id); ch = true; } if (ch) publier(); }, 2000);
    const bye = () => bc.postMessage({ k: 'q', id: moi.id });
    R.addEventListener('pagehide', bye);
    setTimeout(() => { onEtat('connecte'); battre(); publier(); }, 50);
    return {
      envoyer(msg) { bc.postMessage({ k: 'm', msg }); },
      maj(plus) { info = Object.assign({}, info, plus); battre(); publier(); },
      fermer() { bye(); clearInterval(tic); bc.close(); },
      mode: 'demo',
    };
  }
  E.nouvelId = () => { const a = new Uint8Array(8); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };

  /* ── Les messages : un schéma strict (le canal est public pour qui connaît le code) ── */
  const entier = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const bits = (v, n) => typeof v === 'string' && v.length === n && /^[01]*$/.test(v);
  // L'état diffusé par l'écran de l'enseignant·e. etapes : les étapes du jeu (pour les longueurs).
  E.etatValide = function (m, etapes, portes) {
    if (!m || m.t !== 'etat' || m.v !== 1 || !entier(m.G, 1, E.GROUPES_MAX)) return false;
    const G = m.G, n = etapes.length;
    if (![m.lance, m.b, m.p, m.fini].every(x => x === 0 || x === 1)) return false;
    if (!entier(m.r, -36e5 * 4, 36e5 * 4)) return false;
    if (!Array.isArray(m.e) || m.e.length !== G || !m.e.every(x => entier(x, 0, n))) return false;
    if (!Array.isArray(m.m) || m.m.length !== G || !m.m.every(x => bits(x, n))) return false;
    if (!bits(m.x, G) || !bits(m.ouv, n)) return false;
    if (!m.cov || typeof m.cov !== 'object' || Array.isArray(m.cov)) return false;
    for (let s = 0; s < n; s++) {
      const et = etapes[s];
      if (et.morceaux) { if (!bits(m.cov[s], et.morceaux)) return false; }
      else if (m.cov[s] !== undefined) return false;
    }
    if (Object.keys(m.cov).some(k => !/^\d+$/.test(k) || !etapes[k] || !etapes[k].morceaux)) return false;
    // pc : les empreintes lentes des codes de passage (porte → 16 chiffres hexadécimaux), jamais les codes
    if (!m.pc || typeof m.pc !== 'object' || Array.isArray(m.pc)) return false;
    const ids = (portes || []).map(p => p.id);
    if (Object.entries(m.pc).some(([k, v]) => !ids.includes(k) || typeof v !== 'string' || !/^[0-9a-f]{16}$/.test(v))) return false;
    return true;
  };
  // « rendu » : un groupe (g) a fini une étape ou rendu son morceau (s) ; pour : le groupe retiré qu'il a aidé.
  E.renduValide = (m, G, n) => m && m.t === 'rendu' && entier(m.g, 1, G) && entier(m.s, 0, n - 1) && (m.pour === undefined || entier(m.pour, 1, G));
  // La présence d'un poste : { id, r: 'poste', g, e, m, h } ; h : les morceaux pris pour un groupe retiré (« s:pour »).
  E.presenceValide = function (p, G, n) {
    if (!p || typeof p.id !== 'string' || !/^[0-9a-f]{16}$/.test(p.id)) return false;
    if (p.r === 'hote') return true;
    return p.r === 'poste' && entier(p.g, 1, G) && entier(p.e, 0, n) && bits(p.m, n)
      && Array.isArray(p.h) && p.h.length <= 64 && p.h.every(x => typeof x === 'string' && /^\d{1,2}:\d{1,2}$/.test(x));
  };

  /* ── Le temps ─────────────────────────────── */
  E.formatTemps = function (ms) {
    const s = Math.max(0, Math.round(Math.abs(ms) / 1000));
    return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };

  /* ── L'échelle d'aide : jamais la solution ── */
  // Rien avant un premier essai faux (un envoi vide ne compte pas) ; puis chaque essai faux rend disponible
  // UN indice de plus : du coup d'œil à l'outil, puis à un exemple résolu sur d'autres valeurs.
  // Le dernier cran n'est jamais la réponse. niveaux : des fonctions ou des textes (HTML du jeu, jamais reçu).
  // etat : { lus, essais } (gardé par l'appelant) ; essais = le nombre d'essais faux.
  E.Echelle = function (zone, niveaux, etat, auChangement) {
    etat.lus = etat.lus || 0; etat.essais = etat.essais || 0;
    const liste = E.el('div', { class: 'ex-indices' });
    const bouton = E.el('button', { type: 'button', class: 'ap-bt ap-bt-mini ex-bt-indice' });
    const note = E.el('p', { class: 'ap-petit ex-note-indice' });
    zone.replaceChildren(liste, E.el('div', { class: 'ex-ligne-indice' }, bouton, note));
    const NB = String.fromCharCode(0x202F);
    function dessiner() {
      liste.replaceChildren(...niveaux.slice(0, etat.lus).map((n, i) => {
        const t = typeof n === 'function' ? n() : n;
        return E.el('div', { class: 'ex-indice' }, E.el('p', { class: 'ex-indice-titre' }, i === niveaux.length - 1 ? 'Indice ' + (i + 1) + ' sur ' + niveaux.length + ' · un exemple' : 'Indice ' + (i + 1) + ' sur ' + niveaux.length), E.el('div', { html: t }));
      }));
      const dispo = Math.min(niveaux.length, etat.essais);
      if (etat.lus >= niveaux.length) { bouton.hidden = true; note.textContent = 'Tous les indices sont ouverts. Le dernier est un exemple : refais la même chose avec tes valeurs. Encore bloqué·e' + NB + '? Demande la méthode à un groupe qui a fini, ou à ton enseignant·e.'; }
      else if (etat.lus < dispo) { bouton.hidden = false; bouton.textContent = etat.lus === 0 ? 'Un indice' : 'Indice suivant'; note.textContent = ''; }
      else { bouton.hidden = true; note.textContent = etat.essais === 0 ? 'Un indice s’ouvre après un premier essai.' : 'Un autre indice s’ouvrira après un nouvel essai.'; }
    }
    bouton.addEventListener('click', () => { etat.lus = Math.min(niveaux.length, etat.essais, etat.lus + 1); dessiner(); if (auChangement) auChangement(); const d = liste.lastElementChild; if (d) { d.setAttribute('tabindex', '-1'); d.focus({ preventScroll: false }); } });
    dessiner();
    return { essai() { etat.essais++; dessiner(); if (auChangement) auChangement(); }, dessiner };
  };

})(window);
