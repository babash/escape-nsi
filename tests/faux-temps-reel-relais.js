/* Escape NSI : un faux client temps réel, pour les tests (tests/test_parcours.py). Aucune requête ne sort.
   Il remplace commun/vendor/temps-reel.js et imite l'interface utilisée par commun/socle.js
   (RealtimeClient, channel, on, subscribe, track, presenceState, send, unsubscribe, disconnect).
   Chaque page de test est dans son propre contexte de navigateur (comme un ordinateur de la salle :
   sa propre mémoire) ; le test Python joue le serveur : il relaie diffusion et présence entre les pages
   (window.__relaisSortie, puis window.__relaisEntree). Il note aussi l'adresse et la clé reçues. */
(function () {
  'use strict';
  const journal = window.__fauxTempsReel = { clients: [], envois: [], canaux: [] };
  const canaux = [];
  class Canal {
    constructor(nom, opts) {
      this.nom = nom; this.cle = opts && opts.config && opts.config.presence && opts.config.presence.key;
      this.ecoutes = { broadcast: [], presence: [] }; this.etat = {}; this.ouvert = false;
      journal.canaux.push({ nom, opts: JSON.parse(JSON.stringify(opts || {})) });
    }
    on(type, filtre, cb) { this.ecoutes[type].push({ filtre, cb }); return this; }
    subscribe(cb) {
      this.cb = cb;
      // lien coupé (window.__relaisCoupe) : comme un vrai lien en panne, rien ne part et rien n'arrive
      if (window.__relaisCoupe) { setTimeout(() => cb('CHANNEL_ERROR'), 30); return this; }
      this.ouvert = true; canaux.push(this);
      window.__relaisSortie(JSON.stringify({ k: 'sub', canal: this.nom, cle: this.cle }));
      setTimeout(() => cb(window.__relaisCoupe ? 'CHANNEL_ERROR' : 'SUBSCRIBED'), 30);
      return this;
    }
    track(info) { if (!this.ouvert) return Promise.resolve('ko'); window.__relaisSortie(JSON.stringify({ k: 'track', canal: this.nom, cle: this.cle, info })); return Promise.resolve('ok'); }
    presenceState() { return JSON.parse(JSON.stringify(this.etat)); }
    send(m) { if (!this.ouvert) return Promise.resolve('ko'); journal.envois.push(m.payload); window.__relaisSortie(JSON.stringify({ k: 'send', canal: this.nom, cle: this.cle, event: m.event, payload: m.payload })); return Promise.resolve('ok'); }
    unsubscribe() { if (this.ouvert) { this.ouvert = false; window.__relaisSortie(JSON.stringify({ k: 'unsub', canal: this.nom, cle: this.cle })); } return Promise.resolve('ok'); }
  }
  // ce que le « serveur » (le test) renvoie : une diffusion, ou l'état de présence complet du canal
  // une coupure en cours de partie, puis le retour du lien (comme le vrai client : CHANNEL_ERROR, puis SUBSCRIBED)
  window.__couper = function () { for (const c of canaux) if (c.ouvert) { c.ouvert = false; c.coupe = true; window.__relaisSortie(JSON.stringify({ k: 'unsub', canal: c.nom, cle: c.cle })); c.cb('CHANNEL_ERROR'); } };
  window.__retablir = function () { for (const c of canaux) if (c.coupe) { c.coupe = false; c.ouvert = true; window.__relaisSortie(JSON.stringify({ k: 'sub', canal: c.nom, cle: c.cle })); c.cb('SUBSCRIBED'); } };
  window.__relaisEntree = function (m) {
    for (const c of canaux) {
      if (!c.ouvert || c.nom !== m.canal) continue;
      if (m.k === 'b') { for (const e of c.ecoutes.broadcast) if (e.filtre.event === m.event) e.cb({ type: 'broadcast', event: m.event, payload: m.payload }); }
      else if (m.k === 'presence') { c.etat = m.etat; for (const e of c.ecoutes.presence) if (e.filtre.event === 'sync') e.cb(); }
    }
  };
  class RealtimeClient {
    constructor(url, opts) {
      if (!opts || !opts.params || !opts.params.apikey) throw new Error('API key is required to connect to Realtime');
      journal.clients.push({ url, apikey: opts.params.apikey });
    }
    channel(nom, opts) { return new Canal(nom, opts); }
    disconnect() { return Promise.resolve('ok'); }
  }
  window.TempsReel = { RealtimeClient };
})();
