import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const TELEMETRY_TTL_MS = 1500;
const GIT_TTL_MS = 15000;
const CMD_TIMEOUT_MS = 1500;

let prevCpuTimes = null;
let telemetryCache = { at: 0, data: null };
let gitCache = { at: 0, data: null };

function sampleCpuTotals() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (let i = 0; i < cpus.length; i++) {
    const t = cpus[i].times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total };
}

function getCpuPercent() {
  const cur = sampleCpuTotals();
  if (!prevCpuTimes) {
    prevCpuTimes = cur;
    return null;
  }
  const totalDiff = cur.total - prevCpuTimes.total;
  const idleDiff = cur.idle - prevCpuTimes.idle;
  prevCpuTimes = cur;
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((totalDiff - idleDiff) / totalDiff) * 100)));
}

function execFileAsync(bin, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      { timeout: CMD_TIMEOUT_MS, windowsHide: true, maxBuffer: 512 * 1024, ...opts },
      (err, stdout) => {
        if (err) reject(err);
        else resolve(stdout);
      }
    );
  });
}

async function queryGpu() {
  try {
    const out = await execFileAsync('nvidia-smi', [
      '--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total,name',
      '--format=csv,noheader,nounits',
    ]);
    const line = String(out).trim().split(/\r?\n/)[0];
    if (!line) return null;
    const parts = line.split(',').map((s) => s.trim());
    if (parts.length < 5) return null;
    const util = parseFloat(parts[0]);
    const temp = parseFloat(parts[1]);
    const memUsed = parseFloat(parts[2]);
    const memTotal = parseFloat(parts[3]);
    const name = parts.slice(4).join(', ');
    if (Number.isNaN(util) || Number.isNaN(temp)) return null;
    return {
      util: Math.max(0, Math.min(100, Math.round(util))),
      temp: Math.round(temp * 10) / 10,
      memUsedMB: Number.isNaN(memUsed) ? 0 : Math.round(memUsed),
      memTotalMB: Number.isNaN(memTotal) ? 0 : Math.round(memTotal),
      name,
    };
  } catch {
    return null;
  }
}

async function getTelemetry() {
  const now = Date.now();
  if (telemetryCache.data && now - telemetryCache.at < TELEMETRY_TTL_MS) {
    return telemetryCache.data;
  }

  let cpu = getCpuPercent();
  if (cpu === null) {
    await new Promise((r) => setTimeout(r, 120));
    cpu = getCpuPercent() ?? 0;
  }

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = Math.max(0, totalMem - freeMem);
  const ram = {
    percent: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0,
    usedGB: Math.round((usedMem / 1024 ** 3) * 10) / 10,
    totalGB: Math.round((totalMem / 1024 ** 3) * 10) / 10,
  };

  const gpu = await queryGpu();
  const data = {
    source: 'live',
    timestamp: now,
    cpu,
    ram,
    gpu,
  };
  telemetryCache = { at: now, data };
  return data;
}

function ensureConfig(rootDir) {
  const cfgPath = path.join(rootDir, 'local-config.json');
  const fallback = { gitRepos: [rootDir] };
  try {
    if (!fs.existsSync(cfgPath)) {
      fs.writeFileSync(cfgPath, JSON.stringify(fallback, null, 2) + '\n', 'utf8');
      return fallback;
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    if (Array.isArray(parsed.gitRepos)) {
      return {
        gitRepos: parsed.gitRepos.filter((p) => typeof p === 'string' && path.isAbsolute(p)),
      };
    }
  } catch {
    // ignore corrupt config and fall back safely
  }
  return fallback;
}

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortDayLabel(d, daysAgo) {
  if (daysAgo <= 6) {
    const names = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
    return names[d.getDay()];
  }
  return `J-${daysAgo}`;
}

async function getGitStats(rootDir) {
  const now = Date.now();
  if (gitCache.data && now - gitCache.at < GIT_TTL_MS) {
    return gitCache.data;
  }

  const config = ensureConfig(rootDir);
  const byDate = new Map();
  const repos = [];
  const recent = [];
  let activeRepos = 0;

  for (const repoPath of config.gitRepos) {
    const name = path.basename(repoPath) || repoPath;
    if (!fs.existsSync(repoPath)) {
      repos.push({ name, path: repoPath, ok: false, commits30d: 0 });
      continue;
    }
    try {
      const out = await execFileAsync('git', [
        '-C',
        repoPath,
        'log',
        '--since=30 days ago',
        '--pretty=format:%ad|%s',
        '--date=short',
      ]);
      const lines = String(out)
        .trim()
        .split(/\r?\n/)
        .filter(Boolean);

      activeRepos += 1;
      for (const line of lines) {
        const sep = line.indexOf('|');
        const dateStr = sep >= 0 ? line.slice(0, sep).trim() : line.trim();
        const msg = sep >= 0 ? line.slice(sep + 1).trim() : '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          byDate.set(dateStr, (byDate.get(dateStr) || 0) + 1);
          if (recent.length < 8 && msg) {
            recent.push({ repo: name, date: dateStr, message: msg });
          }
        }
      }
      repos.push({ name, path: repoPath, ok: true, commits30d: lines.length });
    } catch {
      repos.push({ name, path: repoPath, ok: false, commits30d: 0 });
    }
  }

  const buildWindow = (days) => {
    const pts = [];
    let total = 0;
    let activeDays = 0;
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = isoDate(d);
      const commits = byDate.get(key) || 0;
      total += commits;
      if (commits > 0) activeDays += 1;
      pts.push({
        label: days === 7 ? shortDayLabel(d, i) : `J-${i}`,
        date: key,
        commits,
        // Value plotted on chart (commits directly when git data is live)
        hours: commits,
      });
    }
    return {
      kpis: [
        { label: 'Dépôts', value: String(activeRepos) },
        { label: 'Commits', value: String(total) },
        { label: 'Jours actifs', value: `${activeDays}/${days}` },
      ],
      points: pts,
      totalCommits: total,
    };
  };

  const data = {
    source: activeRepos > 0 ? 'live' : 'empty',
    timestamp: now,
    repos,
    recent,
    '7J': buildWindow(7),
    '30J': buildWindow(30),
  };
  gitCache = { at: now, data };
  return data;
}

function sendJson(res, payload) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export default function localBridgePlugin() {
  return {
    name: 'qg3d-local-bridge',
    configureServer(server) {
      const rootDir = server.config.root || process.cwd();
      // Prime CPU sample & ensure local-config.json exists on server start
      prevCpuTimes = sampleCpuTotals();
      ensureConfig(rootDir);

      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (req.method !== 'GET') return next();

        if (url === '/api/telemetry') {
          try {
            const payload = await getTelemetry();
            return sendJson(res, payload);
          } catch {
            return sendJson(res, { source: 'error', timestamp: Date.now(), cpu: null, ram: null, gpu: null });
          }
        }

        if (url === '/api/git') {
          try {
            const payload = await getGitStats(rootDir);
            return sendJson(res, payload);
          } catch {
            return sendJson(res, { source: 'error', timestamp: Date.now(), repos: [], recent: [] });
          }
        }

        return next();
      });
    },
  };
}
