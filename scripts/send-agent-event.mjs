import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONFIG_PATH = path.resolve(__dirname, "..", "local-config.json");
const DEFAULT_ENDPOINT = "http://127.0.0.1:5173/api/agent-event";

const VALID_AGENTS = new Set(["boss", "worker_1", "worker_2"]);
const VALID_STATES = new Set([
  "idle",
  "reading",
  "editing",
  "running",
  "delegating",
  "done",
]);

function parseArgs(argv) {
  const opts = {
    agent: process.env.QG_AGENT_ID || "worker_1",
    state: "",
    target: "",
    message: "",
    cli: "auto",
    config: process.env.QG_CONFIG_PATH || DEFAULT_CONFIG_PATH,
    url: process.env.QG_BRIDGE_URL || DEFAULT_ENDPOINT,
    resetOnPost: false,
    verbose: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--agent" && next) {
      opts.agent = next;
      i++;
    } else if (arg === "--state" && next) {
      opts.state = next;
      i++;
    } else if (arg === "--target" && next) {
      opts.target = next;
      i++;
    } else if (arg === "--message" && next) {
      opts.message = next;
      i++;
    } else if (arg === "--cli" && next) {
      opts.cli = next.toLowerCase();
      i++;
    } else if (arg === "--config" && next) {
      opts.config = next;
      i++;
    } else if (arg === "--url" && next) {
      opts.url = next;
      i++;
    } else if (arg === "--reset-on-post") {
      opts.resetOnPost = true;
    } else if (arg === "--verbose") {
      opts.verbose = true;
    }
  }
  return opts;
}

function logDebug(verbose, msg) {
  if (verbose) process.stderr.write(`[qg-event] ${msg}\n`);
}

function truncate(text, max = 24) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const chars = Array.from(clean);
  if (chars.length <= max) return clean;
  return `${chars.slice(0, max - 1).join("")}…`;
}

function shortName(input) {
  if (!input) return "";
  const parts = String(input).split(/[\\/]/).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : String(input);
}

function shortCommand(cmd) {
  if (!cmd) return "commande";
  const first = String(cmd).trim().split(/\s+/).slice(0, 2).join(" ");
  return truncate(first, 18);
}

function readToken(configPath, verbose) {
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const json = JSON.parse(raw);
    return typeof json.bridgeToken === "string" && json.bridgeToken.trim()
      ? json.bridgeToken.trim()
      : null;
  } catch (err) {
    logDebug(verbose, `Impossible de lire bridgeToken : ${err.message}`);
    return null;
  }
}

function isLocalUrl(urlString) {
  try {
    const u = new URL(urlString);
    return (
      u.protocol === "http:" &&
      (u.hostname === "127.0.0.1" || u.hostname === "localhost")
    );
  } catch {
    return false;
  }
}

async function readStdinJson(timeoutMs = 250) {
  if (process.stdin.isTTY) return null;

  return new Promise((resolve) => {
    let data = "";
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdin.pause();
      process.stdin.unref();
      if (!data.trim()) return resolve(null);
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve(null);
      }
    };

    const timer = setTimeout(finish, timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
      if (data.length > 5 * 1024 * 1024) finish();
    });
    process.stdin.on("end", finish);
    process.stdin.on("error", finish);
  });
}

function mapToolEvent(payload, opts) {
  const defaultAgent = VALID_AGENTS.has(opts.agent) ? opts.agent : "worker_1";
  const eventLower = String(
    payload.hook_event_name || payload.event || ""
  )
    .trim()
    .toLowerCase();

  // Fin de tour ou de session
  if (
    eventLower === "stop" ||
    eventLower === "subagentstop" ||
    eventLower === "afteragent" ||
    eventLower === "sessionend"
  ) {
    return {
      agentId: defaultAgent,
      state: "done",
      target: "",
      message: "Tâche terminée",
    };
  }

  // Retour au calme après un outil uniquement si --reset-on-post est activé
  if (eventLower === "posttooluse" || eventLower === "aftertool") {
    if (!opts.resetOnPost) return null;
    return {
      agentId: defaultAgent,
      state: "idle",
      target: "",
      message: "",
    };
  }

  const toolRaw = String(payload.tool_name || payload.tool || "").trim();
  const tool = toolRaw.toLowerCase();
  const input = payload.tool_input || payload.input || {};
  const filePath =
    input.file_path || input.path || input.filepath || input.target_file || "";
  const file = shortName(filePath);
  const pattern = input.pattern || input.query || "";
  const cmd = input.command || input.cmd || "";

  let agentId = defaultAgent;
  let state = "running";
  let target = file || shortName(payload.cwd || "");
  let message = toolRaw ? `Action ${toolRaw}` : "En cours…";

  if (
    [
      "read",
      "read_file",
      "read_many_files",
      "grep",
      "search_file_content",
      "glob",
      "ls",
      "list_directory",
      "webfetch",
      "websearch",
    ].includes(tool)
  ) {
    state = "reading";
    target = file || pattern || "fichiers";
    message = file
      ? `Lit ${file}`
      : pattern
        ? `Cherche ${pattern}`
        : "Lit le projet";
  } else if (
    [
      "edit",
      "multiedit",
      "write",
      "write_file",
      "replace",
      "notebookedit",
    ].includes(tool)
  ) {
    state = "editing";
    target = file || "fichier";
    message = file ? `Édite ${file}` : "Édite du code";
  } else if (["bash", "shell", "run_shell_command"].includes(tool)) {
    state = "running";
    const cmdLabel = shortCommand(cmd);
    target = cmdLabel;
    message = `Lance ${cmdLabel}`;
  } else if (["task", "agent", "delegate"].includes(tool)) {
    agentId = "boss";
    state = "delegating";
    target = "worker_2";
    message = input.description
      ? `Délègue: ${input.description}`
      : "Délègue une tâche";
  } else if (!toolRaw) {
    return null;
  }

  return {
    agentId,
    state,
    target: truncate(target, 48),
    message: truncate(message, 24),
  };
}

function buildEvent(opts, stdinPayload) {
  if (opts.state) {
    return {
      agentId: VALID_AGENTS.has(opts.agent) ? opts.agent : "worker_1",
      state: VALID_STATES.has(opts.state) ? opts.state : "idle",
      target: truncate(opts.target, 48),
      message: truncate(opts.message, 24),
    };
  }

  if (stdinPayload && typeof stdinPayload === "object") {
    return mapToolEvent(stdinPayload, opts);
  }

  return null;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const stdinPayload = opts.state ? null : await readStdinJson();
  const event = buildEvent(opts, stdinPayload);

  if (event) {
    const token = readToken(opts.config, opts.verbose);
    if (!token) {
      logDebug(opts.verbose, "bridgeToken absent dans local-config.json.");
    } else if (!isLocalUrl(opts.url)) {
      logDebug(opts.verbose, "URL refusée (uniquement 127.0.0.1 / localhost).");
    } else {
      try {
        const res = await fetch(opts.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-qg-token": token,
          },
          body: JSON.stringify(event),
          signal: AbortSignal.timeout(1200),
        });
        logDebug(opts.verbose, `HTTP ${res.status} -> ${JSON.stringify(event)}`);
      } catch (err) {
        logDebug(opts.verbose, `Serveur QG injoignable : ${err.message}`);
      }
    }
  } else {
    logDebug(opts.verbose, "Aucun événement mappé.");
  }

  // Certains hooks (ex. Gemini CLI) attendent un JSON valide sur stdout
  if (opts.cli === "gemini") {
    process.stdout.write("{}\n");
  }
}

main().catch(() => {
  process.exitCode = 0;
});
