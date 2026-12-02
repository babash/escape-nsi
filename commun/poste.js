/* Escape NSI : le poste d'un groupe (MIT, Babash - NSI Tani Malandi). Mode d'emploi : commun/LISEZMOI.md.

   Le poste garde son avancement sur l'appareil (rechargement, coupure : on reprend où l'on était,
   avec les mêmes valeurs), suit l'état diffusé par l'écran de l'enseignant·e (chrono, étapes de
   classe ouvertes, validations à la main) et lui envoie seulement son numéro de groupe et son
   avancement. Sans réseau, des codes de passage donnés par l'enseignant·e remplacent le lien.

   const P = Escape.Poste(def, { surChangement }) ;
   P.rejoindre(code, g) ; P.local (l'état gardé) ; P.sauver() ; P.rendre(s, pour) ; P.avancer(s) ;
   P.ouvert(s) ; P.reste() ; P.passage(texte) ; P.recu(s) ; P.cherchent(s) ; P.orphelins(s). */
(function (R) {
  'use strict';
  const E = R.Escape = R.Escape || {};
  const bit = (s, k) => !!s && s.charAt(k) === '1';
  const mettre = (s, k) => s.slice(0, k) + '1' + s.slice(k + 1);

  E.Poste = function (def, { surChangement }) {
    const n = def.etapes.length;
    const P = {
      def, code: null, lettres: null, G: 0, g: 0, local: null, classe: null, recuA: 0,
      mode: E.modeDemande(), connexion: 'aucune', hoteVu: false, lien: null, id: E.nouvelId(),
    };
    const cleLocale = () => def.id + ':' + P.lettres + '-' + P.G + ':' + P.g;
    let tic = null, attenteHote = null;

    function neuf() {
      return { v: 1, etape: 0, rendus: '0'.repeat(n), ouverts: '0'.repeat(n), h: [], bascule: 0, entree: Date.now(), jeu: {}, aides: {}, fin: 0 };
    }
    P.sauver = function () { if (P.local) E.memoire.ecrire(cleLocale(), P.local, 12); };
    function changer() { P.sauver(); publier(); if (surChangement) surChangement(); }
    function publier() {
      if (!P.lien || !P.local) return;
      P.lien.maj({ r: 'poste', g: P.g, e: P.local.etape, m: P.local.rendus, h: P.local.h.slice(-64) });
    }

    P.rejoindre = function (code, g) {
      const c = E.lireCode(code);
      if (!c || !(g >= 1 && g <= c.groupes)) return false;
      if (P.lien) P.lien.fermer();
      Object.assign(P, { code: c.code, lettres: c.lettres, G: c.groupes, g, classe: null, hoteVu: false, recuA: 0, arrivee: Date.now() });
      P.local = E.memoire.lire(cleLocale());
      if (!P.local || P.local.v !== 1 || P.local.rendus.length !== n) P.local = neuf();
      E.memoire.ecrire(def.id + ':dernier', { code: c.code, g }, 12);
      P.connexion = P.mode === 'sans' ? 'sans' : 'connexion';
      P.lien = E.ouvrirLien(def.id + ':' + c.lettres + '-' + c.groupes, { id: P.id, r: 'poste', g, e: P.local.etape, m: P.local.rendus, h: P.local.h }, {
        onMessage: recevoir,
        onPresence(liste) { const vu = liste.some(p => p && p.r === 'hote'); if (vu !== P.hoteVu) { P.hoteVu = vu; if (surChangement) surChangement(); } },
        onEtat(e) {
          P.connexion = e;
          if (e === 'connecte') { publier(); P.lien.envoyer({ t: 'bonjour', g }); }
          if (surChangement) surChangement();
        },
      }, P.mode);
      clearInterval(tic);
      tic = setInterval(() => { verifierTemps(); if (surChangement) surChangement('tic'); }, 1000);
      clearTimeout(attenteHote);
      changer();
      return true;
    };
    P.quitter = function () { if (P.lien) P.lien.fermer(); P.lien = null; clearInterval(tic); E.memoire.effacer(def.id + ':dernier'); };
    P.dernier = () => E.memoire.lire(def.id + ':dernier');

    // Le mode réellement en jeu : « direct » seulement si le lien tient ; sinon, on joue sans réseau.
    // P2 : un poste sans nouvelles de l'écran de l'enseignant·e depuis 30 secondes (il diffuse l'état toutes les
    // 2 secondes) joue aussi « sans réseau », que le lien du poste tienne ou non ; un état reçu le remet en direct.
    E.SILENCE = 30e3;
    // le silence se compte depuis le dernier état reçu, ou, si aucun n'a été reçu, depuis l'arrivée du poste (rechargé,
    // repris sur un autre ordinateur, ou écran de l'enseignant·e jamais relié)
    P.silence = () => P.mode !== 'sans' && Date.now() - (P.recuA || P.arrivee || Date.now()) > E.SILENCE;
    P.sansReseau = () => P.mode === 'sans' || P.connexion === 'erreur' || P.connexion === 'ferme' || P.silence();
    P.enDirect = () => !P.sansReseau() && P.connexion === 'connecte';

    function recevoir(m) {
      if (!m || typeof m !== 'object') return;
      if (m.t !== 'etat' || !E.etatValide(m, def.etapes, def.portes) || m.G !== P.G) return;
      P.classe = m; P.recuA = Date.now(); P.hoteVu = true;
      // un état reçu prouve que le lien est revenu (« lien retrouvé ») : le poste repasse en direct
      if (P.mode !== 'sans' && (P.connexion === 'erreur' || P.connexion === 'ferme')) P.connexion = 'connecte';
      appliquer();
    }
    // L'écran de l'enseignant·e fait foi pour avancer, jamais pour reculer.
    function appliquer() {
      const m = P.classe, L = P.local; if (!m || !L) return;
      let ch = false;
      // les empreintes des codes de passage : gardées, pour vérifier un code même si le lien tombe ensuite
      if (Object.keys(m.pc).length && JSON.stringify(m.pc) !== JSON.stringify(L.pc || {})) { L.pc = Object.assign({}, m.pc); P.sauver(); }
      if (m.b && !L.bascule) { L.bascule = 1; ch = true; }
      const e = m.e[P.g - 1];
      if (e > L.etape) { L.etape = e; if (e > 0) L.bascule = 1; ch = true; }
      const mm = m.m[P.g - 1];
      for (let s = 0; s < n; s++) if (bit(mm, s) && !bit(L.rendus, s)) { L.rendus = mettre(L.rendus, s); ch = true; }
      if (ch) changer(); else if (surChangement) surChangement();
    }
    function verifierTemps() {
      const L = P.local; if (!L || L.bascule) return;
      // sans lien avec l'écran de l'enseignant·e, le poste bascule seul : son faux départ fini, ou après le temps prévu
      if (P.sansReseau() || (!P.hoteVu && Date.now() - L.entree > 30e3)) {
        if (bit(L.rendus, 0) || Date.now() - L.entree >= def.bascule * 60e3) { L.bascule = 1; changer(); }
      }
    }

    P.rendre = function (s, pour) {
      const L = P.local;
      if (pour) { const k = s + ':' + pour; if (!L.h.includes(k)) L.h.push(k); }
      else L.rendus = mettre(L.rendus, s);
      if (P.lien) P.lien.envoyer(Object.assign({ t: 'rendu', g: P.g, s }, pour ? { pour } : {}));
      if (!pour && s === 0) verifierTemps();
      changer();
    };
    P.avancer = function (s) { if (s > P.local.etape) { P.local.etape = s; changer(); } };
    P.ouvert = (s) => bit(P.local.ouverts, s) || (!!P.classe && bit(P.classe.ouv, s));
    P.retire = () => !!P.classe && bit(P.classe.x, P.g - 1);
    // la classe a fini : dit par l'écran de l'enseignant·e (en direct) ou par son code de passage « fin » (sans réseau)
    P.finClasse = () => (!!P.local && P.local.fin === 1) || (!!P.classe && P.classe.fini === 1);
    // le morceau (ou l'étape) s de ce groupe est-il compté par l'écran de l'enseignant·e ?
    P.compte = (s) => !!P.classe && bit(P.classe.m[P.g - 1], s);
    // le temps qui reste à la classe (null : pas encore lancé, ou inconnu sans réseau)
    P.reste = function () {
      const m = P.classe; if (!m || !m.lance) return null;
      return m.p ? m.r : m.r - (Date.now() - P.recuA);
    };
    P.recu = (s) => E.recu(def.id, P.lettres, P.G, P.g, s);
    // Un code de passage : il ouvre une porte (jamais en arrière). Rend { porte, change } ou null.
    // Un poste qui a reçu les empreintes de l'écran de l'enseignant·e (en direct) n'accepte que les codes
    // tirés du secret de cet écran ; un poste qui n'a jamais été relié accepte les codes « sans réseau ».
    P.passage = async function (texte) {
      const l = E.lireLettres(texte), L = P.local;
      if (!/^[A-Z]{4}$/.test(l)) return null;
      let porte;
      if (L.pc && Object.keys(L.pc).length) {
        const h = await E.empreinteLente(l, def.id, P.lettres, P.G);
        porte = def.portes.find(p => L.pc[p.id] === h);
      } else porte = def.portes.find(p => E.codePassage(def.id, P.lettres, P.G, p.id) === l);
      if (!porte) return null;
      const avant = JSON.stringify([L.etape, L.rendus, L.ouverts, L.bascule, L.fin]);
      L.bascule = 1; L.rendus = mettre(L.rendus, 0);
      if (porte.etape > L.etape) L.etape = porte.etape;
      if (porte.ouvre && L.etape === porte.etape) { L.rendus = mettre(L.rendus, porte.etape); L.ouverts = mettre(L.ouverts, porte.etape); }
      if (porte.fin && L.etape === porte.etape && bit(L.rendus, porte.etape)) L.fin = 1;   // la fin, seulement pour un groupe qui a la clé
      const change = avant !== JSON.stringify([L.etape, L.rendus, L.ouverts, L.bascule, L.fin]);
      changer();
      return { porte, change };
    };
    // Les groupes qui cherchent encore l'étape s (en direct seulement) ; et les morceaux sans groupe
    P.cherchent = function (s) {
      const m = P.classe; if (!m) return null;
      const r = [];
      for (let g = 1; g <= P.G; g++) {
        if (bit(m.x, g - 1) || g === P.g) continue;
        const et = def.etapes[s];
        const fini = m.e[g - 1] > s || (et.type !== 'poste' && bit(m.m[g - 1], s)) || (s === 0 && bit(m.m[g - 1], 0));
        if (!fini) r.push(g);
      }
      return r;
    };
    P.ontFini = function (s) {
      const m = P.classe; if (!m) return [];
      const r = [];
      for (let g = 1; g <= P.G; g++) if (g !== P.g && !bit(m.x, g - 1) && (m.e[g - 1] > s || bit(m.m[g - 1], s))) r.push(g);
      return r;
    };
    P.orphelins = function (s) {
      const m = P.classe, et = def.etapes[s]; if (!m || !et.morceaux) return [];
      const r = [];
      for (let g = 1; g <= P.G; g++) if (bit(m.x, g - 1)) {
        const ks = E.morceauxDe(def, s, P.lettres, P.G, g).filter(k => !bit(m.cov[s], k));
        if (ks.length && !P.local.h.includes(s + ':' + g)) r.push(g);
      }
      return r;
    };
    return P;
  };
})(window);
