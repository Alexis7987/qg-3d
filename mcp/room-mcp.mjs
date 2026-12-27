import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.resolve(__dirname, '..', 'local-config.json');
const BASE_URL = (process.env.QG3D_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_MOODS = new Set(['nuit', 'pluie', 'focus']);
const VALID_AGENTS = new Set(['boss', 'worker_1', 'worker_2']);
const VALID_WORKERS = new Set(['worker_1', 'worker_2']);
const VALID_STATES = new Set(['idle', 'reading', 'editing', 'running', 'delegating', 'done']);

const TOOLS = [
  {
    name: 'set_room_palette',
    description: 'Recolore en direct les murs, le bureau ou l’accent du QG 3D (format #RRGGBB).',
    inputSchema: {
      type: 'object',
      properties: {
        wall: { type: 'string', description: 'Couleur hex des murs (ex. #1F2A28)', pattern: '^#[0-9a-fA-F]{6}$' },
        desk: { type: 'string', description: 'Couleur hex du bureau (ex. #4B3529)', pattern: '^#[0-9a-fA-F]{6}$' },
        accent: { type: 'string', description: 'Couleur hex d’accent (ex. #86B89A)', pattern: '^#[0-9a-fA-F]{6}$' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_room_mood',
    description: 'Change l’ambiance lumineuse du bureau 3D (nuit, pluie ou focus).',
    inputSchema: {
      type: 'object',
      properties: {
        mood: { type: 'string', enum: ['nuit', 'pluie', 'focus'], description: 'Ambiance souhaitée' },
      },
      required: ['mood'],
      additionalProperties: false,
    },
  },
  {
    name: 'set_desk_lamp',
    description: 'Allume ou éteint la lampe de bureau Desk_Lamp.',
    inputSchema: {
      type: 'object',
      properties: {
        on: { type: 'boolean', description: 'true pour allumer, false pour éteindre' },
      },
      required: ['on'],
      additionalProperties: false,
    },
  },
  {
    name: 'report_agent_status',
    description: 'Met à jour l’état et la micro-bulle d’un agent 3D (boss, worker_1 ou worker_2).',
    inputSchema: {
      type: 'object',
      properties: {
        agentId: { type: 'string', enum: ['boss', 'worker_1', 'worker_2'] },
        state: { type: 'string', enum: ['idle', 'reading', 'editing', 'running', 'delegating', 'done'] },
        message: { type: 'string', description: 'Texte court (max 24 car. conseillé pour la bulle)' },
        target: { type: 'string', enum: ['worker_1', 'worker_2'], description: 'Cible optionnelle si state=delegating' },
      },
      required: ['agentId', 'state'],
      additionalProperties: false,
    },
  },
  {
    name: 'boss_delegate_task',
    description: 'Fait déléguer une tâche par le boss vers worker_1 ou worker_2 (note 3D volante + tâche ajoutée sur Monitor_Side).',
    inputSchema: {
      type: 'object',
      properties: {
        worker: { type: 'string', enum: ['worker_1', 'worker_2'] },
        task: { type: 'string', description: 'Intitulé court de la tâche' },
      },
      required: ['worker', 'task'],
      additionalProperties: false,
    },
  },
];

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

function toolOk(text) {
  return { content: [{ type: 'text', text }] };
}

function toolErr(text) {
  return { content: [{ type: 'text', text }], isError: true };
}

function readBridgeToken() {
  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`local-config.json introuvable (${CONFIG_PATH}). Démarre Vite une première fois pour générer bridgeToken.`);
  }
  const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const token = typeof parsed?.bridgeToken === 'string' ? parsed.bridgeToken.trim() : '';
  if (!token) {
    throw new Error('bridgeToken absent de local-config.json. Redémarre Vite sur 127.0.0.1:5173.');
  }
  return token;
}

async function postBridge(endpoint, body) {
  const token = readBridgeToken();
  const url = `${BASE_URL}${endpoint}`;
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-qg-token': token,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(4000),
    });
  } catch (err) {
    const code = err?.cause?.code || err?.code || '';
    if (code === 'ECONNREFUSED' || err?.name === 'TypeError' || err?.name === 'TimeoutError') {
      throw new Error(`Serveur Vite injoignable sur ${BASE_URL}. Lance le serveur QG 3D (npm run dev) puis réessaie.`);
    }
    throw new Error(`Erreur réseau vers ${url}: ${err?.message || String(err)}`);
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const detail = data?.error ? ` (${data.error})` : '';
    throw new Error(`Erreur HTTP ${res.status} depuis ${endpoint}${detail}.`);
  }
  return data;
}

async function handleToolCall(name, args = {}) {
  try {
    if (name === 'set_room_palette') {
      const value = {};
      for (const key of ['wall', 'desk', 'accent']) {
        if (args[key] !== undefined && args[key] !== null && args[key] !== '') {
          const hex = String(args[key]).trim();
          if (!HEX_RE.test(hex)) {
            return toolErr(`Couleur invalide pour "${key}" (${hex}). Utilise le format #RRGGBB.`);
          }
          value[key] = hex;
        }
      }
      if (Object.keys(value).length === 0) {
        return toolErr('Fournis au moins une couleur parmi wall, desk ou accent.');
      }
      await postBridge('/api/room-control', { action: 'palette', value });
      return toolOk(`Palette mise à jour: ${JSON.stringify(value)}`);
    }

    if (name === 'set_room_mood') {
      const mood = String(args.mood || '').trim().toLowerCase();
      if (!VALID_MOODS.has(mood)) {
        return toolErr(`Ambiance invalide (${mood}). Valeurs acceptées: nuit, pluie, focus.`);
      }
      await postBridge('/api/room-control', { action: 'mood', value: mood });
      return toolOk(`Ambiance basculée sur "${mood}".`);
    }

    if (name === 'set_desk_lamp') {
      if (typeof args.on !== 'boolean') {
        return toolErr('Le paramètre "on" doit être un booléen (true ou false).');
      }
      await postBridge('/api/room-control', { action: 'lamp', value: args.on ? 'on' : 'off' });
      return toolOk(`Lampe de bureau ${args.on ? 'allumée' : 'éteinte'}.`);
    }

    if (name === 'report_agent_status') {
      const agentId = String(args.agentId || '').trim();
      const state = String(args.state || '').trim();
      const message = typeof args.message === 'string' ? args.message.trim().slice(0, 120) : '';
      const target = typeof args.target === 'string' && VALID_WORKERS.has(args.target) ? args.target : null;
      if (!VALID_AGENTS.has(agentId)) {
        return toolErr(`agentId invalide (${agentId}). Valeurs: boss, worker_1, worker_2.`);
      }
      if (!VALID_STATES.has(state)) {
        return toolErr(`state invalide (${state}). Valeurs: idle, reading, editing, running, delegating, done.`);
      }
      await postBridge('/api/agent-event', { agentId, state, target, message });
      return toolOk(`Statut mis à jour: ${agentId} -> ${state}${message ? ` (${message})` : ''}.`);
    }

    if (name === 'boss_delegate_task') {
      const worker = String(args.worker || '').trim();
      const task = typeof args.task === 'string' ? args.task.trim().slice(0, 64) : '';
      if (!VALID_WORKERS.has(worker)) {
        return toolErr(`worker invalide (${worker}). Valeurs: worker_1, worker_2.`);
      }
      if (!task) {
        return toolErr('Le paramètre "task" ne peut pas être vide.');
      }
      await postBridge('/api/room-control', { action: 'assign_task', value: { worker, text: task } });
      return toolOk(`Tâche déléguée par boss à ${worker}: "${task}".`);
    }

    return toolErr(`Outil MCP inconnu: ${name}`);
  } catch (err) {
    return toolErr(err?.message || String(err));
  }
}

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  // Notifications have no id and must not receive a response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === 'initialize') {
      const proto =
        typeof params?.protocolVersion === 'string' && params.protocolVersion.trim()
          ? params.protocolVersion.trim()
          : '2024-11-05';
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: proto,
          capabilities: { tools: {} },
          serverInfo: { name: 'qg-3d-room', version: '1.0.0' },
        },
      });
      return;
    }

    if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments);
      send({ jsonrpc: '2.0', id, result });
      return;
    }

    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${String(method)}` },
    });
  } catch (err) {
    process.stderr.write(`[room-mcp] error: ${err?.message || String(err)}\n`);
    send({
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err?.message || 'Internal error' },
    });
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    send({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
    return;
  }
  void handleMessage(parsed);
});

process.on('uncaughtException', (err) => {
  process.stderr.write(`[room-mcp] uncaughtException: ${err?.message || String(err)}\n`);
});
process.on('unhandledRejection', (err) => {
  process.stderr.write(`[room-mcp] unhandledRejection: ${err?.message || String(err)}\n`);
});
