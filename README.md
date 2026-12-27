# QG 3D

Bureau interactif isométrique en temps réel, conçu dans une direction artistique sombre et sobre (sans néon criard). Il combine une scène 3D modélisée sous **Blender 5.3**, un rendu **Three.js** avec **D3.js** pour les graphiques, un serveur de développement **Vite** faisant office de pont local (télémétrie PC, Git/GitHub, SSE), ainsi qu'un serveur **MCP** autonome permettant à des agents IA de piloter la pièce et d'y apparaître en direct.

## Stack technique

- **Blender 5.3** : génération procédurale de la pièce (`blender/build_room.py` → `public/models/room.glb`).
- **Three.js** : rendu WebGL, éclairage dynamique (`Nuit`, `Pluie`, `Focus`), agents 3D procéduraux, chat low-poly et minuteur Pomodoro.
- **D3.js** : graphiques d'activité (7J / 30J) et sparklines système temps réel.
- **Vite** + plugin local (`server/localBridgePlugin.js`) : serveur local sur `127.0.0.1:5173`, APIs `/api/telemetry`, `/api/git`, `/api/github`, `/api/agent-event`, `/api/room-control` et flux SSE `/api/agent-stream`.
- **MCP** (`mcp/room-mcp.mjs`) : serveur JSON-RPC 2.0 sur `stdio`, sans dépendance npm externe.

## Installation et lancement

1. **Installer les dépendances**
   ```powershell
   npm install
   ```

2. **Créer la configuration locale** (ignorée par `.gitignore`)
   ```powershell
   Copy-Item local-config.example.json local-config.json
   ```
   Renseigne tes chemins de dépôts locaux dans `gitRepos` et ton identifiant dans `githubUser`.
   Si `bridgeToken` est absent ou vide, Vite génère automatiquement un jeton local aléatoire au démarrage.

3. **Lancer l'application**
   ```powershell
   npm run dev
   ```
   Ouvre ensuite `http://127.0.0.1:5173/`.

4. **Build de production**
   ```powershell
   npm run build
   ```

## Zones interactives

- **Écran principal (`Monitor_Main`)** : activité de code (Git local via `/api/git` ou activité publique GitHub via `/api/github`), bascule `7J` / `30J` et dernières actions publiques.
- **Écran vertical (`Monitor_Side`)** : gestionnaire de tâches persistant (`localStorage`), filtrable (`Tout`, `En cours`, `Fait`) avec jauge de progression affichée aussi en 3D sur l'écran.
- **Tour PC (`PC_Case`)** : télémétrie système live (`CPU`, `GPU`, `RAM`, température GPU via `/api/telemetry`, ou mode démo) et profils ventilation/LED (`Auto`, `Silent`, `Boost`).
- **Lampe de bureau (`Desk_Lamp`)** : clic pour allumer / éteindre l'éclairage chaud du bureau.
- **Fenêtre (`Window_Frame`)** : clic pour parcourir les ambiances (`Nuit`, `Pluie`, `Focus`).
- **Étagère (`Shelf`) & Cadre mural (`Wall_Frame`)** : raccourcis et dépôts GitHub récents.
- **Minuteur Pomodoro (`Pomodoro_Timer`)** : clic pour démarrer / mettre en pause une session de 25 min (`Shift + clic` pour une démo de 5 s) avec chute de petits jetons en fin de session.
- **Chat (`Cozy_Cat`)** : compagnon low-poly couché en pose « loaf » sur le tapis, animé d'une respiration douce.

## Agents 3D & contrôle MCP

Trois agents procéduraux vivent dans la pièce et réagissent en temps réel au flux SSE `/api/agent-stream` (micro-bulles 2D au-dessus de la tête et anneau lumineux au sol lorsqu'ils sont actifs) :

- **`boss`** (ambre `#FFB86B`) : se tient près du tapis, s'oriente vers l'ouvrier ciblé et lance une note 3D volante lorsqu'il délègue une tâche.
- **`worker_1`** (bleu ardoise `#7AA2F7`) : installé au poste principal (`Chair` / `Monitor_Main`).
- **`worker_2`** (vert sauge `#86B89A`) : installé au poste d'appoint compact à gauche.

États pris en charge : `idle`, `reading`, `editing`, `running`, `delegating`, `done`.
Le bouton **`Agents`** en bas à droite permet d'activer la simulation **`Démo Agents`** et d'afficher/masquer les bulles d'action.

### Pilotage via MCP

Le serveur `mcp/room-mcp.mjs` expose 5 outils protégés par `bridgeToken` (lu depuis `local-config.json`) :

- `set_room_palette` (`wall`, `desk`, `accent` en `#RRGGBB`, sauvegardé dans `localStorage`)
- `set_room_mood` (`nuit` | `pluie` | `focus`)
- `set_desk_lamp` (`on`: booléen)
- `report_agent_status` (`agentId`, `state`, `message`, `target`)
- `boss_delegate_task` (`worker`, `task`) — déclenche la note 3D et ajoute la tâche sur `Monitor_Side`

Exemple de script CLI / hooks inclus : `scripts/send-agent-event.mjs`.

## Structure principale

```text
├── blender/build_room.py         # Génération procédurale Blender -> room.glb
├── mcp/room-mcp.mjs              # Serveur MCP stdio autonome
├── public/models/room.glb        # Scène 3D exportée
├── scripts/send-agent-event.mjs  # Envoi d'événements CLI / hooks
├── server/localBridgePlugin.js   # Plugin Vite (télémétrie, Git, GitHub, SSE)
├── src/                          # Scène Three.js, agents, cozyProps, panneaux D3
└── local-config.example.json     # Modèle de configuration locale
```
