/* « Le Margouillat a parlé » : les dessins (MIT pour le code, CC BY-SA 4.0 pour les dessins ; Babash - NSI Tani Malandi).
   Tous originaux, en trait fin : des mains sans visage (« photos de surveillance »), un plan schématique
   (Mayotte, le lycée, la salle), le margouillat du site. Aucune personne, aucune œuvre, aucune marque. */
(function (R) {
  'use strict';
  const D = R.BinaireDessins = {};
  const NS = 'http://www.w3.org/2000/svg';
  const ENCRE = 'currentColor';

  /* ── Le margouillat (celui qui se cache dans les TD du site), d'une couleur donnée ── */
  // couleur : une chaîne CSS ; elle est posée en style, pour se lire dans l'inspecteur (rgb(…)).
  D.margouillat = function (couleur, titre, o) {
    const encre = o && o.signature ? 'currentColor' : '#121016';   // la signature suit le thème ; le verrou est sur fond blanc
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '-28.5 -9.5 47 19');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', titre || 'Un petit margouillat vert');
    s.setAttribute('class', 'ex-marg');
    const t = (d, attrs) => { const p = document.createElementNS(NS, d.startsWith('c:') ? 'circle' : 'path'); if (d.startsWith('c:')) { const [cx, cy, r] = d.slice(2).split(',').map(Number); p.setAttribute('cx', cx); p.setAttribute('cy', cy); p.setAttribute('r', r); } else p.setAttribute('d', d); for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v); s.appendChild(p); return p; };
    const trait = { fill: 'none', stroke: encre, 'stroke-width': '1.3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
    t('M6 -2L8 -6L11 -7', trait); t('M6 2L8 6L11 7', trait); t('M-3 -2L-6 -6L-3 -8.5', trait); t('M-3 2L-6 6L-3 8.5', trait);
    t('M-6 0C-12 .5 -16 4 -21 3.6', { fill: 'none', stroke: encre, 'stroke-width': '2.2', 'stroke-linecap': 'round' });
    const queue = t('M-6 0C-12 .5 -16 4 -21 3.6', { fill: 'none', 'stroke-width': '1', 'stroke-linecap': 'round', class: 'ex-marg-queue' });
    const corps = t('M-7 0C-5 -3.4 4 -3.4 8 -2C11 -3.2 15.5 -2.4 17 0C15.5 2.4 11 3.2 8 2C4 3.4 -5 3.4 -7 0Z', { stroke: encre, 'stroke-width': '.8', class: 'ex-marg-corps' });
    // la couleur du verrou est posée en style (elle se lit dans l'inspecteur : rgb(…)) ; la signature, en attribut
    if (o && o.signature) { corps.setAttribute('fill', couleur); queue.setAttribute('stroke', couleur); }
    else { corps.style.fill = couleur; queue.style.stroke = couleur; }
    t('c:13.4,-1.3,.7', { fill: encre }); t('c:13.4,1.3,.7', { fill: encre });
    return s;
  };

  /* ── Une main : 5 bits. Le pouce à DROITE de l'image : lue de gauche à droite (auriculaire → pouce),
     elle s'écrit comme un nombre binaire (poids 16, 8, 4, 2, 1). ── */
  // valeur : 0 à 31 ; options : { manche: 0|1|2, angle: degrés, legende: texte, cam: lettre, heure: texte } ; S8 : aucun chiffre dans le décor
  D.main = function (valeur, o) {
    o = o || {};
    const levé = k => (valeur >> k) & 1;           // k : 0 pouce, 1 index, 2 majeur, 3 annulaire, 4 auriculaire
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 180 230');
    svg.setAttribute('class', 'ex-main');
    svg.setAttribute('aria-hidden', 'true');
    let h = '';
    // la trame et les repères de caméra
    h += '<defs><pattern id="tr' + o.id + '" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="' + ENCRE + '" opacity=".16"/></pattern>';
    h += '<pattern id="ma' + o.id + '" width="8" height="8" patternUnits="userSpaceOnUse">' + [
      '<path d="M0 8L8 0" stroke="' + ENCRE + '" stroke-width="1.2" opacity=".55"/>',
      '<circle cx="4" cy="4" r="1.5" fill="' + ENCRE + '" opacity=".55"/>',
      '<path d="M0 2H8M0 6H8" stroke="' + ENCRE + '" stroke-width="1" opacity=".45"/>'][o.manche || 0] + '</pattern></defs>';
    h += '<rect x="0" y="0" width="180" height="230" fill="url(#tr' + o.id + ')"/>';
    const coin = (x, y, dx, dy) => '<path d="M' + x + ' ' + (y + dy * 14) + 'V' + y + 'H' + (x + dx * 14) + '" fill="none" stroke="' + ENCRE + '" stroke-width="2"/>';
    h += coin(8, 8, 1, 1) + coin(172, 8, -1, 1) + coin(8, 222, 1, -1) + coin(172, 222, -1, -1);
    h += '<g transform="rotate(' + (o.angle || 0) + ' 90 150)" fill="var(--td-panneau, #fff)" stroke="' + ENCRE + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">';
    // la manche
    h += '<path d="M56 196 L50 232 H132 L126 196 Z" fill="url(#ma' + o.id + ')"/><path d="M56 196 H126" />';
    // les doigts (derrière la paume) : auriculaire, annulaire, majeur, index (de gauche à droite)
    const doigts = [
      { k: 4, x: 50, l: 44, w: 15 },
      { k: 3, x: 69, l: 58, w: 17 },
      { k: 2, x: 89, l: 64, w: 17 },
      { k: 1, x: 109, l: 56, w: 16 },
    ];
    const HAUT = 112;                                  // le haut de la paume
    for (const d of doigts) {
      const x0 = d.x - d.w / 2, r = d.w / 2;
      if (levé(d.k)) {
        const y = HAUT - d.l;
        h += '<path d="M' + x0 + ' ' + (HAUT + 8) + ' V' + (y + r) + ' A' + r + ' ' + r + ' 0 0 1 ' + (x0 + d.w) + ' ' + (y + r) + ' V' + (HAUT + 8) + '"/>';
        h += '<path d="M' + (x0 + 4) + ' ' + (y + d.l * .42) + ' H' + (x0 + d.w - 4) + 'M' + (x0 + 4) + ' ' + (y + d.l * .7) + ' H' + (x0 + d.w - 4) + '" stroke-width="1.2"/>';
      } else {
        // replié : on ne voit que la phalange pliée, courte et arrondie
        h += '<path d="M' + x0 + ' ' + (HAUT + 8) + ' V' + (HAUT - 6) + ' Q' + d.x + ' ' + (HAUT - 20) + ' ' + (x0 + d.w) + ' ' + (HAUT - 6) + ' V' + (HAUT + 8) + '"/>';
      }
    }
    // la paume
    h += '<path d="M40 ' + (HAUT + 2) + ' Q40 ' + (HAUT - 4) + ' 48 ' + (HAUT - 4) + ' H120 Q126 ' + (HAUT - 4) + ' 126 ' + (HAUT + 6) + ' L128 158 Q128 186 120 198 H60 Q44 186 42 160 Z"/>';
    // les doigts repliés passent devant le haut de la paume : on redessine leur pli
    for (const d of doigts) if (!levé(d.k)) {
      const x0 = d.x - d.w / 2;
      h += '<path d="M' + (x0 + 1) + ' ' + (HAUT + 2) + ' Q' + d.x + ' ' + (HAUT + 12) + ' ' + (x0 + d.w - 1) + ' ' + (HAUT + 2) + '" stroke-width="1.6"/>';
    }
    // les lignes de la main
    h += '<path d="M58 140 Q84 150 112 132 M62 160 Q86 166 104 158" fill="none" stroke-width="1.1" opacity=".7"/>';
    // le pouce, à droite : levé, il s'écarte vers le haut ; replié, il se couche sur la paume
    if (levé(0)) h += '<path d="M124 168 Q140 150 150 120 Q156 104 166 108 Q174 114 166 132 Q156 162 130 186"/><path d="M152 126 Q158 128 162 124" fill="none" stroke-width="1.2"/>';
    else h += '<path d="M126 176 Q112 172 94 158 Q86 150 94 145 Q102 142 112 150 Q120 156 127 158"/><path d="M98 152 Q100 148 104 149" fill="none" stroke-width="1.2"/>';
    h += '</g>';
    // le bandeau de la caméra
    h += '<g font-family="var(--td-signal, monospace)" font-size="15" fill="' + ENCRE + '"><text x="16" y="28">CAM ' + (o.cam || 'A') + '</text><text x="164" y="28" text-anchor="end">' + (o.heure || '') + '</text></g>';
    svg.innerHTML = h;
    return svg;
  };
  // le texte qui décrit une main, pour les lecteurs d'écran (et sans les images)
  D.decrireMain = function (valeur) {
    const noms = ['le pouce', 'l’index', 'le majeur', 'l’annulaire', 'l’auriculaire'];
    const leves = noms.filter((_, k) => (valeur >> k) & 1), baisses = noms.filter((_, k) => !((valeur >> k) & 1));
    return 'Une main. Levés : ' + (leves.join(', ') || 'aucun doigt') + '. Baissés : ' + (baisses.join(', ') || 'aucun doigt') + '.';
  };

  /* ── La fresque : une grille de pixels (lignes en hexadécimal) ── */
  D.grille = function (lignes, options) {
    options = options || {};
    const t = options.taille || 16, s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + (16 * t) + ' ' + (lignes.length * t));
    s.setAttribute('class', 'ex-fresque-svg');
    s.setAttribute('shape-rendering', 'crispEdges');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', options.titre || 'Une image de 16 pixels de large');
    let h = '<rect width="100%" height="100%" fill="#FFFFFF"/>';
    lignes.forEach((hex, y) => {
      const v = parseInt(hex, 16);
      for (let x = 0; x < 16; x++) if ((v >> (15 - x)) & 1) h += '<rect x="' + x * t + '" y="' + y * t + '" width="' + t + '" height="' + t + '" fill="#121016"/>';
      if (options.marquees && options.marquees.includes(y)) h += '<rect x="1" y="' + (y * t + 1) + '" width="' + (16 * t - 2) + '" height="' + (t - 2) + '" fill="none" stroke="#C2006A" stroke-width="2" stroke-dasharray="4 3"/>';
    });
    if (options.grille !== false) for (let x = 0; x <= 16; x++) h += '<path d="M' + x * t + ' 0V' + lignes.length * t + '" stroke="#8C8796" stroke-width=".6"/>';
    if (options.grille !== false) for (let y = 0; y <= lignes.length; y++) h += '<path d="M0 ' + y * t + 'H' + 16 * t + '" stroke="#8C8796" stroke-width=".6"/>';
    s.innerHTML = h;
    return s;
  };

  /* ── Le plan : Mayotte, le lycée, la salle (schématique, pas à l'échelle exacte) ── */
  // Contour simplifié, dessiné pour ce jeu à partir de repères connus (longitude, latitude).
  const GRANDE_TERRE = [[45.040, -12.660], [45.075, -12.650], [45.105, -12.665], [45.135, -12.690], [45.165, -12.700], [45.195, -12.720], [45.210, -12.740], [45.230, -12.770], [45.235, -12.785], [45.225, -12.810], [45.200, -12.830], [45.190, -12.850], [45.200, -12.880], [45.195, -12.910], [45.205, -12.940], [45.215, -12.975], [45.190, -12.985], [45.160, -12.965], [45.140, -12.990], [45.120, -13.000], [45.095, -12.975], [45.085, -12.950], [45.072, -12.925], [45.090, -12.905], [45.115, -12.915], [45.135, -12.925], [45.142, -12.905], [45.120, -12.880], [45.110, -12.860], [45.095, -12.840], [45.100, -12.815], [45.085, -12.790], [45.080, -12.760], [45.060, -12.730], [45.040, -12.700], [45.030, -12.680]];
  const PETITE_TERRE = [[45.255, -12.770], [45.280, -12.765], [45.295, -12.785], [45.285, -12.810], [45.265, -12.805], [45.255, -12.790]];
  const proj = ([lon, lat]) => [((lon - 45.0) * 0.975 * 960).toFixed(1), ((-12.625 - lat) * 960).toFixed(1)];
  const chemin = (pts) => 'M' + pts.map(p => proj(p).join(' ')).join('L') + 'Z';

  // lat, lon : la position trouvée (texte) ; salle : le nom lu dans le coffre
  D.plan = function (lat, lon, salle) {
    const [px, py] = proj([Number(lon), Number(lat)]);
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 320 400');
    s.setAttribute('class', 'ex-plan-svg');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'Plan schématique en trois vues : l’île, le lycée, la salle ' + salle + '.');
    const vue1 = '<g class="ex-vue ex-vue-1"><rect width="320" height="400" fill="url(#mer)"/>'
      + '<path d="' + chemin(GRANDE_TERRE) + '" fill="var(--td-panneau, #fff)" stroke="currentColor" stroke-width="2" transform="translate(10 6)"/>'
      + '<path d="' + chemin(PETITE_TERRE) + '" fill="var(--td-panneau, #fff)" stroke="currentColor" stroke-width="2" transform="translate(10 6)"/>'
      + '<g transform="translate(' + (Number(px) + 10) + ' ' + (Number(py) + 6) + ')"><circle r="10" fill="none" stroke="#C2006A" stroke-width="2.5"/><path d="M-16 0H-5M5 0H16M0 -16V-5M0 5V16" stroke="#C2006A" stroke-width="2.5"/></g>'
      + '<text x="16" y="388" font-size="13" fill="currentColor">Plan schématique, pas à l’échelle exacte</text></g>';
    // le lycée : des bâtiments inventés, en plan ; celui de la salle est marqué
    const lettre = String(salle).charAt(0);
    const bat = (x, y, w, h, nom, vise) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + (vise ? 'url(#hachures)' : 'var(--td-panneau, #fff)') + '" stroke="currentColor" stroke-width="' + (vise ? 3 : 1.6) + '"/>' + (nom ? '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 6) + '" text-anchor="middle" font-size="16" font-weight="700" fill="currentColor" paint-order="stroke" stroke="var(--td-panneau, #fff)" stroke-width="4">' + nom + '</text>' : '');
    const vue2 = '<g class="ex-vue ex-vue-2"><rect width="320" height="400" fill="var(--td-panneau, #fff)"/>'
      + '<path d="M20 360 Q160 330 300 360" fill="none" stroke="currentColor" stroke-dasharray="6 5"/>'
      + bat(30, 40, 110, 60, '', false) + bat(180, 40, 110, 60, '', false) + bat(30, 140, 60, 150, '', false)
      + bat(120, 150, 170, 70, 'Bâtiment ' + lettre, true) + bat(120, 250, 80, 50, '', false) + bat(220, 250, 70, 50, '', false)
      + '<text x="16" y="388" font-size="13" fill="currentColor">Le lycée (plan schématique)</text></g>';
    // la salle : des îlots de six places, le bureau, le boîtier
    let ilots = '';
    for (const [x, y] of [[40, 90], [180, 90], [40, 200], [180, 200]]) {
      ilots += '<rect x="' + x + '" y="' + y + '" width="100" height="60" fill="var(--td-panneau, #fff)" stroke="currentColor" stroke-width="1.6"/>';
      for (let k = 0; k < 3; k++) ilots += '<circle cx="' + (x + 18 + k * 32) + '" cy="' + (y - 9) + '" r="6" fill="none" stroke="currentColor"/><circle cx="' + (x + 18 + k * 32) + '" cy="' + (y + 69) + '" r="6" fill="none" stroke="currentColor"/>';
    }
    const vue3 = '<g class="ex-vue ex-vue-3"><rect width="320" height="400" fill="var(--td-panneau, #fff)"/>'
      + '<rect x="14" y="14" width="292" height="336" fill="none" stroke="currentColor" stroke-width="3"/>'
      + '<text x="160" y="46" text-anchor="middle" font-size="22" font-weight="700" fill="currentColor">Salle ' + salle + '</text>'
      + ilots
      + '<rect x="110" y="300" width="100" height="34" fill="var(--td-panneau, #fff)" stroke="currentColor" stroke-width="1.6"/><text x="160" y="322" text-anchor="middle" font-size="12" fill="currentColor">bureau</text>'
      + '<g class="ex-boitier" transform="translate(226 300)"><rect width="52" height="34" rx="3" fill="url(#hachures)" stroke="#C2006A" stroke-width="3"/><rect x="8" y="9" width="36" height="16" fill="#FFFFFF" stroke="currentColor"/><text x="26" y="22" text-anchor="middle" font-size="11" font-family="var(--td-mono, monospace)" fill="#121016">--:--</text></g>'
      + '<text x="16" y="388" font-size="13" fill="currentColor">La salle (plan schématique)</text></g>';
    s.innerHTML = '<defs><pattern id="mer" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4Q2 2 4 4T8 4" fill="none" stroke="currentColor" stroke-width=".7" opacity=".35"/></pattern>'
      + '<pattern id="hachures" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V6" stroke="#C2006A" stroke-width="2"/></pattern></defs>'
      + vue1 + vue2 + vue3;
    return s;
  };
})(window);
