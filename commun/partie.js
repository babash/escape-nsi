/* Escape NSI : l'arbitre de la partie, tenu par l'écran de l'enseignant·e (MIT, Babash - NSI Tani Malandi).
   Logique pure, sans page : le chrono, l'avancement de chaque groupe, les morceaux rendus,
   l'ouverture des étapes de classe, les groupes retirés. Mode d'emploi : commun/LISEZMOI.md.

   Le modèle, pour une partie de G groupes et un jeu de n étapes :
   - e[g] : l'étape où en est le groupe g (0 à n - 1) ;
   - m[g] : n bits ; le bit s dit que le groupe a fini l'étape s (le faux départ, une étape
     « final ») ou rendu son morceau de l'étape de classe s ;
   - cov[s] : pour une étape de classe, un bit par morceau, mis quand un groupe l'a rendu ;
   - ouv : n bits ; une étape de classe s'ouvre quand tous ses morceaux sont rendus ET que
     chaque groupe qui joue a rendu le sien (ou l'a dépassée) ; ouverte, elle le reste ;
   - x : G bits, les groupes retirés (leurs morceaux restent à prendre par les autres). */
(function (R) {
  'use strict';
  const E = R.Escape = R.Escape || {};

  const bit = (s, k) => s.charAt(k) === '1';
  const mettre = (s, k) => s.slice(0, k) + '1' + s.slice(k + 1);
  const ote = (s, k) => s.slice(0, k) + '0' + s.slice(k + 1);

  E.Partie = function (def, lettres, G, reglages, sauve) {
    const n = def.etapes.length;
    const st = sauve && sauve.lettres === lettres && sauve.G === G && sauve.jeu === def.id ? sauve : {
      jeu: def.id, lettres, G,
      duree: (reglages && reglages.duree || def.duree) * 60e3,
      bascule: (reglages && reglages.bascule || def.bascule) * 60e3,
      lance: 0, debut: 0, ajout: 0, pauseDepuis: 0, pauseTotal: 0, force: 0,
      e: Array(G).fill(0), m: Array(G).fill('0'.repeat(n)), x: '0'.repeat(G),
      cov: Object.fromEntries(def.etapes.map((et, s) => [s, et.morceaux ? '0'.repeat(et.morceaux) : null]).filter(([, v]) => v !== null)),
      ouv: '0'.repeat(n), fini: 0, b: 0,
      // le secret des codes de passage en direct : il ne quitte jamais cet écran (seules leurs empreintes partent)
      secret: reglages && reglages.mode === 'sans' ? '' : E.nouveauSecret(), pc: {},
    };
    const FINAL = def.etapes.findIndex(et => et.type === 'final');
    const actifs = () => { const r = []; for (let g = 1; g <= G; g++) if (!bit(st.x, g - 1)) r.push(g); return r; };

    function couvrir(g, s) {
      const et = def.etapes[s];
      if (!et.morceaux) return;
      for (const k of E.morceauxDe(def, s, lettres, G, g)) st.cov[s] = mettre(st.cov[s], k);
    }
    function ecoule(t) {
      if (!st.lance) return 0;
      t = Math.min(t || Date.now(), st.finA || Infinity);   // la partie finie, le chrono s'arrête
      return t - st.debut - st.pauseTotal - (st.pauseDepuis ? t - st.pauseDepuis : 0);
    }
    function recalculer() {
      const a = actifs();
      if (st.lance && !st.b && (st.force || ecoule() >= st.bascule || (a.length && a.every(g => bit(st.m[g - 1], 0))))) st.b = 1;
      def.etapes.forEach((et, s) => {
        if (et.type !== 'classe' || bit(st.ouv, s)) return;
        const plein = !st.cov[s].includes('0');
        const tous = a.every(g => bit(st.m[g - 1], s) || st.e[g - 1] > s);
        if (plein && tous && a.length) st.ouv = mettre(st.ouv, s);
      });
      if (FINAL >= 0 && a.length && a.every(g => bit(st.m[g - 1], FINAL)) && !st.fini) { st.fini = 1; st.finA = Date.now(); }
    }

    const api = {
      def, G, lettres, st, actifs,
      // un groupe a fini une étape (ou rendu son morceau) ; pour : le groupe retiré dont il a pris le morceau
      rendu(g, s, pour) {
        const et = def.etapes[s];
        if (!et || g < 1 || g > G) return;
        if (pour) { if (et.morceaux && bit(st.x, pour - 1)) couvrir(pour, s); recalculer(); return; }
        if (et.type === 'poste') {
          if (s === 0) st.m[g - 1] = mettre(st.m[g - 1], 0);
          else st.e[g - 1] = Math.max(st.e[g - 1], s + 1);
        } else {
          st.m[g - 1] = mettre(st.m[g - 1], s);
          st.e[g - 1] = Math.max(st.e[g - 1], s);   // un morceau rendu dit aussi où en est le groupe
          if (et.type === 'classe') couvrir(g, s);
        }
        recalculer();
      },
      // la présence d'un poste : on ne recule jamais (un poste repris ailleurs repart de zéro chez lui)
      presence(p) {
        const g = p.g;
        st.e[g - 1] = Math.max(st.e[g - 1], p.e);
        for (let s = 0; s < n; s++) if (bit(p.m, s) && !bit(st.m[g - 1], s)) { st.m[g - 1] = mettre(st.m[g - 1], s); if (def.etapes[s].type === 'classe') couvrir(g, s); }
        for (const h of p.h) { const [s, pour] = h.split(':').map(Number); if (def.etapes[s] && pour >= 1 && pour <= G) api.rendu(g, s, pour); }
        recalculer();
      },
      // valider à la main l'étape en cours d'un groupe (poste en panne, groupe absent…)
      valider(g) {
        const s = st.e[g - 1], et = def.etapes[s];
        if (!et) return;
        if (et.type === 'poste') { if (s === 0) { st.m[g - 1] = mettre(st.m[g - 1], 0); if (st.b) st.e[g - 1] = 1; } else st.e[g - 1] = s + 1; }
        else if (!bit(st.m[g - 1], s)) { st.m[g - 1] = mettre(st.m[g - 1], s); if (et.type === 'classe') couvrir(g, s); }
        else if (et.type === 'classe' && bit(st.ouv, s)) st.e[g - 1] = s + 1;
        recalculer();
      },
      // un reçu dicté par un groupe (mode sans réseau) : il dit quelle étape il prouve
      recu(g, lettresRecu) {
        const l = E.lireLettres(lettresRecu);
        for (let s = 0; s < n; s++) if (E.recu(def.id, lettres, G, g, s) === l) { api.rendu(g, s); return s; }
        return -1;
      },
      retirer(g) { st.x = mettre(st.x, g - 1); recalculer(); },
      remettre(g) { st.x = ote(st.x, g - 1); recalculer(); },
      lancer() { if (!st.lance) { st.lance = 1; st.debut = Date.now(); recalculer(); } },
      basculer() { st.force = 1; recalculer(); },
      ajouter(ms) { st.ajout += ms; },
      pause(oui) {
        if (!st.lance) return;
        if (oui && !st.pauseDepuis) st.pauseDepuis = Date.now();
        else if (!oui && st.pauseDepuis) { st.pauseTotal += Date.now() - st.pauseDepuis; st.pauseDepuis = 0; }
      },
      ecoule,
      reste: () => st.duree + st.ajout - ecoule(),
      recalculer,
      // les codes de passage de cette partie : en direct, tirés du secret ; sans réseau, du code de partie
      codes(sansSecret) { return def.portes.map(p => ({ porte: p, code: E.codePassage(def.id, lettres, G, p.id, sansSecret ? '' : st.secret) })); },
      // les empreintes lentes des codes « en direct », calculées une fois (une fraction de seconde chacune)
      async preparerEmpreintes() {
        if (!st.secret || Object.keys(st.pc).length === def.portes.length) return;
        const pc = {};
        for (const { porte, code } of api.codes()) pc[porte.id] = await E.empreinteLente(code, def.id, lettres, G);
        st.pc = pc;
      },
      // ce qui manque pour ouvrir l'étape de classe s : les groupes qui n'ont pas rendu, les morceaux orphelins
      manque(s) {
        const et = def.etapes[s], a = actifs(), groupes = a.filter(g => !bit(st.m[g - 1], s) && st.e[g - 1] <= s);
        const orphelins = [];
        if (et.morceaux) for (let g = 1; g <= G; g++) if (bit(st.x, g - 1)) {
          const ks = E.morceauxDe(def, s, lettres, G, g).filter(k => !bit(st.cov[s], k));
          if (ks.length) orphelins.push(g);
        }
        return { groupes, orphelins };
      },
      // le message diffusé à tous les postes (rien d'autre ne circule de l'enseignant·e vers les postes)
      etat() {
        recalculer();
        return { t: 'etat', v: 1, G, lance: st.lance, b: st.b, p: st.pauseDepuis || st.fini ? 1 : 0, fini: st.fini,
          r: Math.max(-36e5 * 4, Math.min(36e5 * 4, Math.round(api.reste()))), e: st.e.slice(), m: st.m.slice(), x: st.x,
          cov: Object.assign({}, st.cov), ouv: st.ouv, pc: Object.assign({}, st.pc) };
      },
    };
    recalculer();
    return api;
  };
})(window);
