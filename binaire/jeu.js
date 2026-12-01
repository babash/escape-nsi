/* « Le Margouillat a parlé » : la définition du jeu et le générateur des valeurs (MIT, Babash - NSI Tani Malandi).
   Chargé par la page des postes ET par l'écran de l'enseignant·e. Le générateur est le jumeau exact de
   source/calculer.py (les tests comparent les deux). Aucune réponse fixe n'est écrite ici en clair :
   la salle et la position sont dans le coffre chiffré de donnees.js, qui ne s'ouvre qu'avec la bonne position. */
(function (R) {
  'use strict';
  const E = R.Escape;
  const J = R.Binaire = {};

  J.DEF = {
    id: 'binaire',
    titre: 'Le Margouillat a parlé',
    duree: 40,      // minutes, réglable
    bascule: 4,     // minutes avant la bascule, réglable
    etapes: [
      { id: 'td', type: 'poste', nom: 'Le faux TD', court: 'TD' },
      { id: 'couleur', type: 'poste', nom: 'La couleur', verrou: 1 },
      { id: 'mains', type: 'poste', nom: 'Les mains', verrou: 2 },
      { id: 'fresque', type: 'classe', nom: 'La fresque', verrou: 3, morceaux: 16 },
      { id: 'deluge', type: 'classe', nom: 'Le déluge', verrou: 4, morceaux: 32 },
      { id: 'position', type: 'classe', nom: 'La position', verrou: 5, morceaux: 8 },
      { id: 'boitier', type: 'final', nom: 'Le boîtier', verrou: 6 },
    ],
    // les portes que l'enseignant·e peut ouvrir par un code de passage (sans réseau, reprise sur un autre ordinateur)
    portes: [
      { id: 'couleur', etape: 1, nom: 'Verrou 1, la couleur (après le faux TD)' },
      { id: 'mains', etape: 2, nom: 'Verrou 2, les mains' },
      { id: 'fresque', etape: 3, nom: 'Verrou 3, la fresque : la bande du groupe' },
      { id: 'fresque-ouverte', etape: 3, ouvre: true, nom: 'Verrou 3 : la fresque assemblée' },
      { id: 'deluge', etape: 4, nom: 'Verrou 4, le déluge : les octets du groupe' },
      { id: 'deluge-ouvert', etape: 4, ouvre: true, nom: 'Verrou 4 : le message assemblé' },
      { id: 'position', etape: 5, nom: 'Verrou 5, la position : les octets du groupe' },
      { id: 'position-ouverte', etape: 5, ouvre: true, nom: 'Verrou 5 : les huit octets assemblés (pour le verrou 6, la classe retape la position)' },
    ],
  };
  J.DEF.garde = (lettres, G, g) => { const v = J.groupe(lettres, G, g); return J.ecrireGarde(v.garde); };

  const PREFIXES = [['Go', 'Mo'], ['Mo', 'ko'], ['To', 'Go']];
  const DEBITS = [8, 16, 24, 32, 40];
  const BASES_GARDE = ['hexadécimal', 'binaire', 'décimal'];
  // Les mains : jamais UN SEUL des quatre doigts longs levé (avec ou sans le pouce) : un doigt seul,
  // quel qu'il soit, se lit comme un geste grossier (décision du 1/12). Le pouce seul est permis.
  J.mainPermise = (v) => { let n = 0; for (let k = 1; k < 5; k++) n += (v >> k) & 1; return n !== 1; };

  // les nombres des mains : tous différents dans la classe (6 à 31, mains permises : 22 valeurs)
  J.classe = function (lettres, G) {
    const r = E.hasard(E.graine('binaire|' + lettres + '|classe'));
    const c = []; for (let k = 6; k <= 31; k++) if (J.mainPermise(k)) c.push(k);
    for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }
    return c.slice(0, G);
  };

  J.groupe = function (lettres, G, g) {
    const r = E.hasard(E.graine('binaire|' + lettres + '|' + G + '|' + g)), ent = (a, b) => E.ent(r, a, b), v = {};
    const [gros, petit] = PREFIXES[ent(0, 2)], a = ent(2, 64);
    v.td1 = { de: gros, vers: petit, a, reponse: a * 1000 };
    const b = ent(3, 15);
    v.td2 = { b, reponse: b * 8 };
    const d = DEBITS[ent(0, DEBITS.length - 1)], t = ent(3, 12);
    v.td3 = { debit: d, taille: d / 8 * t, reponse: t };
    const rouge = ent(0, 60), vert = ent(90, 140), bleu = ent(20, 90);
    v.couleur = { rgb: [rouge, vert, bleu], reponse: '#' + [rouge, vert, bleu].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join('') };
    const nombre = J.classe(lettres, G)[g - 1], e1 = 1;
    let e2;
    for (;;) { e2 = ent(3, 30); if (e2 !== nombre && e2 !== e1 && J.mainPermise(e2)) break; }
    v.mains = { exemples: [e1, e2], reponse: nombre, manche: ent(0, 2), angle: ent(-8, 8) };
    v.garde = { nombre, base: BASES_GARDE[(g - 1) % 3] };
    return v;
  };

  J.ecrireGarde = function (garde) {
    const x = garde.nombre;
    if (garde.base === 'hexadécimal') return { texte: x.toString(16).toUpperCase().padStart(2, '0'), base: garde.base };
    if (garde.base === 'binaire') return { texte: x.toString(2).padStart(5, '0'), base: garde.base };
    return { texte: String(x), base: garde.base };
  };

  // les morceaux d'un groupe, avec ce qu'il faut pour les montrer et les vérifier
  J.morceaux = function (lettres, G, g) {
    const D = R.ESCAPE_BINAIRE_DONNEES;
    return {
      fresque: E.repartir(16, G, g).map(k => ({ k, hex: D.fresque[k] })),
      deluge: E.repartir(D.deluge.length, G, g).map(k => ({ k, octets: D.deluge[k] })),
      delugeBase: g % 2 ? 'hexadécimal' : 'binaire',
      position: E.repartir(8, G, g).map(k => ({ k, hex: D.position[k], signe: k === 0 || k === 4 })),
    };
  };
  // le caractère d'un paquet d'octets UTF-8 (pour vérifier une case du déluge)
  J.caractere = (octets) => new TextDecoder().decode(Uint8Array.from(octets.map(h => parseInt(h, 16))));
  J.valeurOctet = (hex, signe) => { const v = parseInt(hex, 16); return signe && v >= 128 ? v - 256 : v; };
  // la clé de la position (le coffre s'ouvre avec ce texte, rien d'autre)
  J.secretPosition = (lat, lon) => 'escape-nsi|binaire|position|' + lat + '|' + lon;
})(window);
