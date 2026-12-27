// Données centralisées — faciles à remplacer par une source locale/API.

export const ZONE_META = {
  Monitor_Main: {
    id: 'Monitor_Main',
    label: 'Écran principal',
    subtitle: 'Activité projets & code',
    hasPanel: true,
    camera: {
      pos: [0.32, 1.38, 0.42],
      target: [0.22, 1.12, -1.56],
    },
  },
  Monitor_Side: {
    id: 'Monitor_Side',
    label: 'Écran vertical',
    subtitle: 'Journal & tâches en cours',
    hasPanel: true,
    camera: {
      pos: [0.08, 1.36, 0.25],
      target: [-0.48, 1.12, -1.52],
    },
  },
  PC_Case: {
    id: 'PC_Case',
    label: 'Tour PC',
    subtitle: 'Télémétrie système',
    hasPanel: true,
    camera: {
      pos: [2.25, 1.48, -0.02],
      target: [1.02, 1.00, -1.38],
    },
  },
  Desk_Lamp: {
    id: 'Desk_Lamp',
    label: 'Lampe de bureau',
    subtitle: 'Allumer / éteindre',
    hasPanel: false,
  },
  Window_Frame: {
    id: 'Window_Frame',
    label: 'Fenêtre',
    subtitle: 'Changer d’ambiance',
    hasPanel: false,
  },
  Shelf: {
    id: 'Shelf',
    label: 'Étagère',
    subtitle: 'Projets & raccourcis',
    hasPanel: true,
    camera: {
      pos: [0.65, 1.72, 2.05],
      target: [-1.72, 1.50, 0.72],
    },
  },
  Wall_Frame: {
    id: 'Wall_Frame',
    label: 'Cadre mural',
    subtitle: 'Projets & raccourcis',
    hasPanel: true,
    camera: {
      pos: [2.15, 1.78, 0.88],
      target: [1.72, 1.52, -1.85],
    },
  },
  Pomodoro_Timer: {
    id: 'Pomodoro_Timer',
    label: 'Minuteur Pomodoro',
    subtitle: 'Clic: démarrer/pause · Shift+clic: démo 5s',
    hasPanel: false,
  },
};

export const ACTIVITY_DATA = {
  '7J': {
    kpis: [
      { label: 'Sessions', value: '18' },
      { label: 'Commits', value: '64' },
      { label: 'Focus', value: '29,4 h' },
    ],
    points: [
      { label: 'Lun', hours: 3.4, commits: 7 },
      { label: 'Mar', hours: 4.8, commits: 12 },
      { label: 'Mer', hours: 3.9, commits: 9 },
      { label: 'Jeu', hours: 5.2, commits: 14 },
      { label: 'Ven', hours: 4.6, commits: 11 },
      { label: 'Sam', hours: 3.2, commits: 5 },
      { label: 'Dim', hours: 4.3, commits: 6 },
    ],
  },
  '30J': {
    kpis: [
      { label: 'Sessions', value: '74' },
      { label: 'Commits', value: '248' },
      { label: 'Focus', value: '118 h' },
    ],
    points: Array.from({ length: 30 }, (_, i) => {
      const wave = Math.sin(i * 0.55) * 1.15 + Math.cos(i * 0.23) * 0.75;
      const hours = Number(Math.max(1.4, Math.min(6.8, 3.9 + wave)).toFixed(1));
      const commits = Math.max(2, Math.round(hours * 2.1 + ((i * 7) % 4)));
      return {
        label: `J-${29 - i}`,
        hours,
        commits,
      };
    }),
  },
};

export const SIDE_TASKS = [
  { id: 't1', title: 'Valider ombres sous bureau', tag: '3D', done: true },
  { id: 't2', title: 'Brancher API locale métriques', tag: 'Data', done: false },
  { id: 't3', title: 'Affiner courbe caméra focus', tag: 'UX', done: true },
  { id: 't4', title: 'Tester modes pluie et focus', tag: 'Scène', done: false },
  { id: 't5', title: 'Exporter build statique final', tag: 'Build', done: false },
];

export const TERMINAL_LOGS = [
  'scene.loaded room.glb ok',
  'shadows pcf_soft 2048px',
  'lamp.cone bias tuned',
  'window.veil alpha 0.06',
  'pc.fans ready rpm=920',
  'd3.sparkline buffer 40',
  'orbit.damping delta sync',
  'mood.preset night active',
  'canvas.main live 10fps',
  'canvas.side tail active',
  'mem.heap nominal 48MB',
  'frame.budget 16.6ms ok',
];

export const PROJECTS_DATA = [
  {
    title: 'QG 3D',
    tag: 'Three.js',
    status: 'Actif',
    meta: 'Diorama interactif · En cours · Live',
    href: '#qg-3d',
  },
  {
    title: 'Pipeline Blender',
    tag: 'Python',
    status: 'Stable',
    meta: 'Génération procédurale GLB',
    href: '#blender-pipeline',
  },
  {
    title: 'Télémétrie locale',
    tag: 'D3.js',
    status: 'Démo',
    meta: 'Source prête dans src/data.js',
    href: '#telemetrie',
  },
  {
    title: 'Direction artistique',
    tag: 'Design',
    status: 'Verrouillé',
    meta: 'Palette sobre · zéro néon',
    href: '#da-sobre',
  },
];

export const MOODS = [
  { id: 'night', label: 'Nuit', fullLabel: 'Nuit calme' },
  { id: 'rain', label: 'Pluie', fullLabel: 'Pluie' },
  { id: 'focus', label: 'Focus', fullLabel: 'Focus' },
];
