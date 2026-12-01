#!/usr/bin/env python3
"""Escape NSI : lancer le jeu sur cet ordinateur, en une commande (rien n'est envoyé en ligne).

    python3 lancer-en-local.py            puis ouvrir l'adresse affichée

Le serveur sert ce dossier sur http://localhost:8000/ ; le mode démo fait passer la partie entre les
onglets du navigateur (aucun réseau entre postes). Ctrl+C pour arrêter. Code MIT, Babash - NSI Tani Malandi.
"""
import functools
import http.server
import os

PORT = 8000
ICI = os.path.dirname(os.path.abspath(__file__))
print('Escape NSI, en local (mode démo, entre les onglets de ce navigateur) :')
print(f'  1. l\'écran de l\'enseignant·e : http://localhost:{PORT}/binaire/enseignant.html?demo')
print(f'  2. prépare la partie, puis ouvre un onglet par groupe : http://localhost:{PORT}/binaire/?s=CODE&g=1&demo (g=2, g=3…)')
print('  Ctrl+C pour arrêter.')
gestion = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ICI)
with http.server.ThreadingHTTPServer(('localhost', PORT), gestion) as serveur:
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        pass
