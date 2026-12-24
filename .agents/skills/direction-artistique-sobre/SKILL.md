---
name: direction-artistique-sobre
description: "Direction artistique sombre, minimaliste et anti-cliché pour les scènes web Three.js/D3, overlays vidéo et rendus 3D. 100 % texte local, sans téléchargement ni navigation externe."
---



\# Direction artistique sobre



Applique ces règles pour tout brief visuel (`design-brief.md`), scène Three.js, overlay D3 ou mise en page HTML/CSS.



\## 1. Palette et surface

\- Fond sombre mat unique (`#0B0D10`), surfaces secondaires légèrement décollées (`#12161C`), bordures fines `1px` discrètes (`rgba(255,255,255,0.08)`).

\- Texte principal blanc cassé (`#F3F4F6`), libellés secondaires gris neutre (`#9CA3AF`).

\- \*\*Une seule couleur d'accent\*\* par projet (ex. `#E13C3C` ou `#38BDF8`), réservée aux données clés et au point de focalisation.



\## 2. Typographie et hiérarchie

\- Deux familles max : une sans-serif sobre pour les titres/labels, une monospace avec `font-variant-numeric: tabular-nums` pour les chiffres et compteurs.

\- Hiérarchie nette (titre, chiffre clé, annotation fine) : jamais deux éléments de même poids côte à côte.



\## 3. Cadrage et densité

\- Maximum \*\*3 éléments de télémétrie\*\* visibles en même temps sur un plan vidéo ou un écran.

\- Alignements stricts sur grille, marges généreuses (au moins 6 % du cadre libres sur les bords, zone de sécurité respectée en 9:16).

\- Un seul point d'attention par seconde.



\## 4. Mouvement et 3D

\- Zéro transition linéaire molle : courbe d'accélération nette et amortie (ex. `cubic-bezier(0.22, 1, 0.36, 1)`).

\- Un seul mouvement de caméra lent et continu par plan 3D ; éclairage studio contrasté (1 key light douce, 1 rim light franche).



\## 5. Interdits stricts (anti-cheap / anti-IA)

\- Pas de halos néon, pas de `box-shadow` colorés, pas de dégradés violet/bleu génériques.

\- Pas de glassmorphisme empilé, pas de transitions en vrille, pas de texte décoratif vide ni de badges inutiles.

\- Si un élément peut être retiré sans perte de sens, retire-le.



\## 6. Auto-contrôle avant rendu

Vérifie chaque capture clé : lisibilité immédiate en 1 seconde, contraste texte/fond suffisant, absence de chevauchement entre le modèle 3D et les textes, respect strict de la couleur d'accent unique.


