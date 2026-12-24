---
name: rythme-et-animations
description: "Règles de timing, courbes d'accélération et chorégraphie d'animation pour les montages Freeze-Frame 3D, scènes Three.js, graphiques D3.js et transitions FFmpeg. 100 % texte local, sans script ni automatisation navigateur."
---



\# Rythme et animations



Applique ces règles pour tout mouvement (HTML/CSS, D3.js, Three.js, caméra Blender et montage FFmpeg).



\## 1. Courbes et physique

\- \*\*Zéro transition linéaire\*\* sur les déplacements, zooms et apparitions (exception : rotation lente de fond ultra discrète ou barre de progression temporelle stricte).

\- \*\*Entrées (UI / données)\*\* : départ franc, arrivée amortie — `cubic-bezier(0.22, 1, 0.36, 1)` en CSS, `d3.easeCubicOut` ou `d3.easeQuartOut` en D3.

\- \*\*Sorties\*\* : plus courtes que les entrées (`cubic-bezier(0.4, 0, 1, 1)`), entre 200 et 350 ms.

\- \*\*Parallaxe et caméra souris (Three.js)\*\* : amortissement indépendant du framerate via `delta` (`1 - Math.exp(-6 \* delta)`), jamais un `lerp` fixe non corrigé.



\## 2. Tempo d'un « Freeze-Frame 3D » (60 fps)

\- \*\*Intro (5 à 8 s)\*\* : action pure sans surcharge graphique, coupes sèches sur le mouvement.

\- \*\*Arrêt sur image / Climax (1,5 à 2 s)\*\* : coupe franche sur la frame clé ; fond légèrement assombri ; micro-zoom lent (1.00 → 1.04) sur le sujet détouré pour créer la profondeur.

\- \*\*Plan 3D studio (7 s)\*\* : un seul mouvement de caméra continu (quart de tour léger ou avancée macro), accélération et freinage progressifs aux extrémités (courbe `Bezier` douce dans Blender).

\- \*\*Temps de respiration\*\* : tout chiffre ou courbe clé reste affiché et stable au moins \*\*2,5 s\*\* pour être lu sans effort.



\## 3. Chorégraphie D3.js (overlay transparent)

\- \*\*Tracé progressif des courbes\*\* : animation du trait (`stroke-dasharray` / `stroke-dashoffset`) en 0,6 à 0,9 s, synchronisée sur l'arrivée du plan 3D.

\- \*\*Apparitions décalées (stagger)\*\* : 80 à 120 ms entre le trait, le libellé et le compteur clé — jamais tout qui claque d'un coup, jamais une attente molle.

\- \*\*Compteur clé\*\* : incrémentation rapide qui ralentit sur la valeur finale, avec `font-variant-numeric: tabular-nums` pour éviter que le texte tremble.

\- \*\*Un seul groupe actif\*\* : une donnée sort proprement avant que la suivante ne prenne sa place (max 3 éléments simultanés).



\## 4. Règles Three.js

\- Une seule caméra principale avec mouvement maîtrisé ; zéro vrille, zéro rebond élastique.

\- Calque du sujet détouré (`sujet\_detoure.png`) animé avec une parallaxe subtile (quelques pixels / degrés max), sans déformer les proportions.

\- Export d'overlay transparent synchronisé image par image (60 fps fixes), sans dépendre de la vitesse temps réel du navigateur.



\## 5. Rythme montage et son (FFmpeg)

\- Coupe franche sur le moment exact du freeze (pas de fondu enchaîné mou sur une scène d'action).

\- Calage audio : micro-coupure ou atténuation brève (100 à 200 ms) juste avant l'impact du freeze-frame si la bande-son le permet, puis retour propre sur le plan 3D.

\- Aucun mouvement de texte décoratif en continu (pas de flottement permanent ni de pulsation).



\## 6. Contrôle rapide avant export

Vérifie sur les captures clés : aucune saccade sur le mouvement 3D, aucune courbe animée de façon linéaire rigide, lecture complète possible de chaque chiffre clé avant sa disparition, et synchronisation propre entre l'impact visuel et l'audio.


