/* « Le Margouillat a parlé » : la définition du jeu et le générateur des valeurs (MIT, Babash - NSI Tani Malandi).
   Chargé par la page des postes ET par l'écran de l'enseignant·e. Le générateur est le jumeau exact de
   source/calculer.py (les tests comparent les deux). Aucune réponse fixe n'est écrite ici en clair :
   la salle et la position sont dans le coffre chiffré de donnees.js, qui ne s'ouvre qu'avec la bonne position.
   Sur la page des postes, eleve.js retire ensuite tous ces objets de window : rien d'utile dans la console. */
(function (R) {
  'use strict';
  const E = R.Escape;
  const DON = R.ESCAPE_BINAIRE_DONNEES;     // gardé ici : la page des postes retire l'objet global
  const J = R.Binaire = {};
  J.DON = DON;

  J.DEF = {
    id: 'binaire',
    titre: 'Le Margouillat a parlé',
    duree: 50,      // minutes de jeu (compte à rebours de la classe), réglable
    bascule: 4,     // minutes avant la bascule, réglable
    etapes: [
      { id: 'td', type: 'poste', nom: 'Le faux TD', court: 'TD' },
      { id: 'couleur', type: 'poste', nom: 'La couleur', verrou: 1 },
      { id: 'mains', type: 'poste', nom: 'Les mains', verrou: 2 },
      { id: 'fresque', type: 'classe', nom: 'La fresque', verrou: 3, morceaux: 16 },
      { id: 'deluge', type: 'classe', nom: 'Le déluge', verrou: 4, morceaux: DON.deluge.length },
      // la position : 4 morceaux, chacun une paire (un octet de la latitude, le même de la longitude)
      { id: 'position', type: 'classe', nom: 'La position', verrou: 5, morceaux: 4 },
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
      { id: 'fin', etape: 6, fin: true, nom: 'La fin, quand toute la classe a la clé (sans réseau)' },
    ],
  };
  J.DEF.garde = (lettres, G, g) => { const v = J.groupe(lettres, G, g); return J.ecrireGarde(v.garde); };

  const PREFIXES = [['Go', 'Mo'], ['Mo', 'ko'], ['To', 'Go']];
  const DEBITS = [8, 16, 24, 32, 40];
  const BASES_GARDE = ['hexadécimal', 'binaire', 'décimal'];
  // L'exemple de l'indice 3 des mains (01011 = 11) : jamais la réponse d'un groupe (règle R25).
  J.MAIN_EXEMPLE = 11;
  // Les mains : jamais UN SEUL des quatre doigts longs levé (avec ou sans le pouce), ni le majeur levé entre
  // l'index et l'annulaire baissés (décisions du 1/12) : ces mains se lisent comme un geste grossier.
  // Bits : pouce 1, index 2, majeur 4, annulaire 8, auriculaire 16. Le pouce seul est permis.
  J.mainPermise = (v) => {
    let n = 0; for (let k = 1; k < 5; k++) n += (v >> k) & 1;
    const majeurSeul = ((v >> 2) & 1) && !((v >> 1) & 1) && !((v >> 3) & 1);
    return n !== 1 && !majeurSeul;
  };

  // les nombres des mains : tous différents dans la classe (6 à 31, mains permises, sauf l'exemple : 19 valeurs)
  J.classe = function (lettres, G) {
    const r = E.hasard(E.graine('binaire|' + lettres + '|classe'));
    const c = []; for (let k = 6; k <= 31; k++) if (J.mainPermise(k) && k !== J.MAIN_EXEMPLE) c.push(k);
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
    // rouge de 0 à 60 sauf 9, la valeur de l'exemple « 9 → 09 » (R25, R29) : des groupes rencontrent le zéro de tête
    const r0 = ent(0, 59), rouge = r0 >= 9 ? r0 + 1 : r0, vert = ent(90, 140), bleu = ent(20, 90);
    v.couleur = { rgb: [rouge, vert, bleu], reponse: '#' + [rouge, vert, bleu].map(x => x.toString(16).toUpperCase().padStart(2, '0')).join('') };
    // la seconde photo légendée : une main permise qui n'est la réponse d'AUCUN groupe de la partie (R25)
    const reponses = J.classe(lettres, G), nombre = reponses[g - 1], e1 = 1;
    const libres = []; for (let k = 6; k <= 30; k++) if (J.mainPermise(k) && !reponses.includes(k)) libres.push(k);
    const e2 = libres[Math.floor(r() * libres.length)];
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

  /* ── La répartition des morceaux (règle I1 : équitable) ──
     Les morceaux sont répartis en paquets qui se suivent, mais le premier paquet ne va pas toujours au
     groupe 1 : la répartition tourne d'un cran tiré du code de partie, pour chaque verrou de classe.
     Au déluge, un groupe dont le paquet n'a aucun caractère accentué reçoit aussi le plus proche (un doublon,
     une sécurité) : chaque groupe décode de l'UTF-8. À la position, chaque morceau est une paire (un octet de
     la latitude, négatif, et le même de la longitude) : chaque groupe fait un complément à deux. */
  J.tour = (lettres, G, s) => Math.floor(E.hasard(E.graine('binaire|' + lettres + '|' + G + '|tour|' + s))() * G);
  J.ACCENTS = DON.deluge.map((o, k) => (o.length > 1 ? k : -1)).filter(k => k >= 0);
  J.repartition = function (s, lettres, G, g) {
    const v = ((g - 1 + J.tour(lettres, G, s)) % G) + 1;
    const et = J.DEF.etapes[s];
    const base = E.repartir(et.morceaux, G, v);
    if (et.id !== 'deluge' || base.some(k => J.ACCENTS.includes(k))) return base;
    const lo = base[0], hi = base[base.length - 1];
    let mieux = J.ACCENTS[0], dist = Infinity;
    for (const k of J.ACCENTS) { const d = k < lo ? lo - k : k - hi; if (d < dist) { dist = d; mieux = k; } }
    return base.concat(mieux).sort((x, y) => x - y);
  };
  J.DEF.morceaux = J.repartition;

  // les morceaux d'un groupe, avec ce qu'il faut pour les montrer et les vérifier
  J.morceaux = function (lettres, G, g) {
    return {
      fresque: J.repartition(3, lettres, G, g).map(k => ({ k, hex: DON.fresque[k] })),
      deluge: J.repartition(4, lettres, G, g).map(k => ({ k, octets: DON.deluge[k] })),
      delugeBase: g % 2 ? 'hexadécimal' : 'binaire',
      // chaque paire p : l'octet p de la latitude et l'octet p de la longitude, tous lus comme des octets signés
      position: J.repartition(5, lettres, G, g).flatMap(p => [p, p + 4]).sort((x, y) => x - y).map(k => ({ k, hex: DON.position[k] })),
    };
  };
  /* ── R28 : un retour qui reconnaît une erreur ne tranche que s'il n'y a qu'une cause ──
     causes : [{ val, msg }] (les erreurs courantes et la valeur qu'elles donnent). Rend le message de la seule
     cause qui donne v ; null si plusieurs causes différentes donnent v (le retour dit alors quoi vérifier) ;
     undefined si aucune. */
  J.diagnostic = function (v, causes) {
    const msgs = [...new Set(causes.filter(c => c.val === v).map(c => c.msg))];
    return msgs.length === 1 ? msgs[0] : msgs.length ? null : undefined;
  };

  /* Les mains (verrou 2) : les erreurs courantes et la valeur qu'elles donnent, pour la réponse x (R28).
     Une même valeur peut avoir deux causes (pour 25 : « 19 » est la lecture à l'envers ET 25 en hexadécimal) :
     J.diagnostic ne tranche alors pas. */
  J.causesMain = function (x) {
    const NB = String.fromCharCode(0x202F);
    let compte = 0, inverse = 0; for (let k = 0; k < 5; k++) { compte += (x >> k) & 1; inverse |= ((x >> k) & 1) << (4 - k); }
    const c = [{ val: compte, msg: 'Tu as compté les doigts levés. Regarde les légendes : elles ne comptent pas comme ça.' },
      { val: inverse, msg: 'Tu lis les doigts dans l’autre sens. Quel doigt compte pour 1' + NB + '? Regarde les photos légendées.' },
      { val: Number(x.toString(2)), msg: 'C’est le bon nombre… en binaire. La serrure le veut en décimal.' }];
    const h = x.toString(16);
    if (/^\d+$/.test(h) && Number(h) !== x) c.push({ val: Number(h), msg: 'C’est le bon nombre… en hexadécimal. La serrure le veut en décimal.' });
    return c;
  };

  /* Le boîtier (verrou 6) : le retour pour une clé fausse v (un entier), sans jamais affirmer une cause qu'il
     n'a pas vérifiée (R27, R28). Les erreurs courantes d'une addition de nombres écrits dans trois bases :
     une retenue oubliée ou en trop (± une puissance de 2), un nombre hexadécimal lu comme un décimal,
     un nombre binaire lu comme un décimal, un nombre gardé oublié, la salle oubliée ou écrite en minuscules. */
  J.retourCle = function (v, attendu, gardes, textes, bases, salle) {
    const NB = String.fromCharCode(0x202F);
    const d = attendu - v;
    if (d === 0) return true;
    const autres = new Set();            // les écarts que donnent les AUTRES erreurs courantes (attendu − v)
    for (let k = 0; k < 12; k++) { autres.add(1 << k); autres.add(-(1 << k)); }
    gardes.forEach((x, i) => {
      autres.add(x);                                               // un nombre gardé oublié
      if (bases[i] !== 'décimal' && /^\d+$/.test(textes[i])) autres.add(x - Number(textes[i]));   // lu comme un décimal
    });
    if (d === salle && !autres.has(d)) return 'Ta clé est trop petite : il manque exactement la valeur des deux octets de la salle. Les as-tu ajoutés' + NB + '?';
    if (d > 0) return 'Ta clé est trop petite. Vérifie le nombre de chaque groupe, les deux octets de la salle, puis tes conversions et tes retenues.';
    if (d === -32) return 'Ta clé est trop grande. As-tu écrit la salle en minuscules (m et M n’ont pas le même octet)' + NB + '? Sinon, vérifie tes retenues.';
    return 'Ta clé est trop grande. Vérifie les deux octets de la salle, le nombre de chaque groupe (converti dans la même base), puis tes retenues.';
  };

  // le caractère d'un paquet d'octets UTF-8 (pour vérifier une case du déluge)
  J.caractere = (octets) => new TextDecoder().decode(Uint8Array.from(octets.map(h => parseInt(h, 16))));
  // un octet signé (complément à deux sur 8 bits)
  J.valeurOctet = (hex) => { const v = parseInt(hex, 16); return v >= 128 ? v - 256 : v; };
  // la clé de la position (le coffre s'ouvre avec ce texte, rien d'autre)
  J.secretPosition = (lat, lon) => 'escape-nsi|binaire|position|' + lat + '|' + lon;
})(window);
