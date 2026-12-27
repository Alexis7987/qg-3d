import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.resolve(__dirname, '..', 'local-config.json');
const BASE_URL = (process.env.QG3D_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const VALID_STATES = new Set(['idle', 'reading', 'editing', 'running', 'delegating', 'done']);

const READ_TOOLS = new Set(['read_file', 'view_file', 'grep_search', 'find_by_name', 'list_dir']);
const EDIT_TOOLS = new Set([
  'edit_file',
  'write_file',
  'replace_file_content',
  'multi_replace_file_content',
  'write_to_file',
]);

function shortText(text, max = 24) {
  const s = String(text || '').trim().replace(/\s+/g, ' ');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function readBridgeToken() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return '';
    const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return typeof parsed?.bridgeToken === 'string' ? parsed.bridgeToken.trim() : '';
  } catch {
    return '';
  }
}

async function postEvent(payload, timeoutMs = 800) {
  const token = readBridgeToken();
  if (!token) return false;
  try {
    const res = await fetch(`${BASE_URL}/api/agent-event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-qg-token': token,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
    setTimeout(() => resolve(data), 400).unref?.();
  });
}

function mapHookPayload(input, defaultAgent = 'worker_1') {
  const eventName = String(input?.hookEventName || '');
  if (eventName === 'Stop') {
    return { agentId: defaultAgent, state: 'done', target: null, message: 'Terminé' };
  }

  const toolName = String(input?.toolCall?.name || '').toLowerCase();
  const args = input?.toolCall?.args || {};
  const filePath = typeof args.Path === 'string' ? args.Path : typeof args.TargetFile === 'string' ? args.TargetFile : '';
  const base = filePath ? path.basename(filePath) : '';

  if (READ_TOOLS.has(toolName)) {
    return {
      agentId: defaultAgent,
      state: 'reading',
      target: null,
      message: shortText(base ? `Lit ${base}` : 'Lit fichiers'),
    };
  }
  if (EDIT_TOOLS.has(toolName)) {
    return {
      agentId: defaultAgent,
      state: 'editing',
      target: null,
      message: shortText(base ? `Édite ${base}` : 'Édite fichier'),
    };
  }
  if (toolName === 'run_command') {
    const label = typeof args.toolSummary === 'string' && args.toolSummary.trim()
      ? args.toolSummary.trim()
      : 'Exécute commande';
    return {
      agentId: defaultAgent,
      state: 'running',
      target: null,
      message: shortText(label),
    };
  }
  return null;
}

const argv = process.argv.slice(2);
if (argv.includes('--hook')) {
  const agentIdx = argv.indexOf('--agent');
  const agentId = agentIdx >= 0 && argv[agentIdx + 1] ? argv[agentIdx + 1] : 'worker_1';
  const raw = await readStdin();
  let parsed = null;
  try {
    parsed = raw.trim() ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }

  const isPreTool = parsed?.hookEventName === 'PreToolUse';
  const ev = parsed ? mapHookPayload(parsed, agentId) : null;
  if (ev) await postEvent(ev, 700);

  // Strict protojson stdout contract for Antigravity hooks
  process.stdout.write(isPreTool ? '{"decision":"allow"}\n' : '{}\n');
  process.exit(0);
}

// Direct CLI mode: node scripts/send-event.mjs <agentId> <state> [message] [target]
const [agentId = 'worker_1', state = 'idle', message = '', target = ''] = argv;
if (!VALID_STATES.has(state)) {
  process.stderr.write(`État invalide: ${state} (idle|reading|editing|running|delegating|done)\n`);
  process.exit(1);
}
const ok = await postEvent(
  {
    agentId,
    state,
    target: target || null,
    message: shortText(message, 120),
  },
  2500
);
if (!ok) {
  process.stderr.write(`Échec d'envoi vers ${BASE_URL}/api/agent-event (Vite actif ? token présent ?).\n`);
  process.exit(1);
}
process.stdout.write(`OK ${agentId} -> ${state}${message ? ` (${message})` : ''}\n`);
