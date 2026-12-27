import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const TELEMETRY_TTL_MS = 1500;
const GIT_TTL_MS = 15000;
const GITHUB_TTL_MS = 15 * 60 * 1000;
const CMD_TIMEOUT_MS = 1500;
const GITHUB_TIMEOUT_MS = 4000;
const DEFAULT_GITHUB_USER = 'Alexis7987';
const GITHUB_USER_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

let prevCpuTimes = null;
let telemetryCache = { at: 0, data: null };
let gitCache = { at: 0, data: null };
let githubCache = { at: 0, user: null, data: null };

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
  const fallback = { gitRepos: [rootDir], githubUser: DEFAULT_GITHUB_USER };
  try {
    if (!fs.existsSync(cfgPath)) {
      fs.writeFileSync(cfgPath, JSON.stringify(fallback, null, 2) + '\n', 'utf8');
      return fallback;
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const gitRepos = Array.isArray(parsed.gitRepos)
      ? parsed.gitRepos.filter((p) => typeof p === 'string' && path.isAbsolute(p))
      : [rootDir];
    const githubUser =
      typeof parsed.githubUser === 'string' ? parsed.githubUser.trim() : DEFAULT_GITHUB_USER;
    return { gitRepos, githubUser };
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

async function fetchGhJson(url) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'qg-3d-local',
    },
    signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
  });
  if (!res.ok) {
    const err = new Error(`GitHub HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function summarizeEvent(ev) {
  const repoFull = typeof ev?.repo?.name === 'string' ? ev.repo.name : '';
  const repoShort = repoFull.includes('/') ? repoFull.split('/').slice(1).join('/') : repoFull;
  const repoUrl = repoFull ? `https://github.com/${repoFull}` : 'https://github.com';
  const type = ev?.type || 'Event';
  const payload = ev?.payload || {};

  let commits = 0;
  let creates = 0;
  let message = '';

  if (type === 'PushEvent') {
    if (Array.isArray(payload.commits) && payload.commits.length > 0) {
      commits = payload.commits.length;
      const firstMsg = payload.commits[0]?.message;
      if (typeof firstMsg === 'string') message = firstMsg.split(/\r?\n/)[0].trim();
    } else if (typeof payload.size === 'number' && payload.size >= 0) {
      commits = payload.size;
    } else {
      commits = 1;
    }
    if (!message) {
      const ref = typeof payload.ref === 'string' ? payload.ref.replace('refs/heads/', '') : '';
      message = ref ? `Push sur ${ref}` : 'Push';
    }
  } else if (type === 'CreateEvent') {
    creates = 1;
    const rt = payload.ref_type || 'branch';
    const ref = payload.ref ? ` ${payload.ref}` : '';
    message = `Création ${rt}${ref}`;
  } else if (type === 'PullRequestEvent') {
    const act = payload.action || 'update';
    message = `PR ${act}${payload.pull_request?.title ? ` · ${payload.pull_request.title}` : ''}`;
  } else if (type === 'IssuesEvent') {
    const act = payload.action || 'update';
    message = `Issue ${act}${payload.issue?.title ? ` · ${payload.issue.title}` : ''}`;
  } else if (type === 'ReleaseEvent') {
    message = `Release ${payload.release?.tag_name || ''}`.trim();
  } else if (type === 'WatchEvent') {
    message = 'Étoile ajoutée';
  } else if (type === 'ForkEvent') {
    message = 'Fork créé';
  } else {
    message = type.replace(/Event$/, '');
  }

  return {
    type,
    repo: repoShort || repoFull,
    url: repoUrl,
    message: message.length > 72 ? `${message.slice(0, 71)}…` : message,
    commits,
    creates,
  };
}

async function getGithubStats(rootDir) {
  const now = Date.now();
  const config = ensureConfig(rootDir);
  const username = config.githubUser;

  if (!GITHUB_USER_RE.test(username)) {
    return { source: 'unavailable', username, fetchedAt: now, error: 'invalid_username' };
  }

  if (
    githubCache.data &&
    githubCache.user === username &&
    now - githubCache.at < GITHUB_TTL_MS
  ) {
    return githubCache.data;
  }

  try {
    const encoded = encodeURIComponent(username);
    const [profileRaw, reposRaw, eventsRaw] = await Promise.all([
      fetchGhJson(`https://api.github.com/users/${encoded}`),
      fetchGhJson(`https://api.github.com/users/${encoded}/repos?sort=updated&per_page=8`),
      fetchGhJson(`https://api.github.com/users/${encoded}/events/public?per_page=100`),
    ]);

    const profile = {
      login: profileRaw.login,
      public_repos: Number(profileRaw.public_repos) || 0,
      followers: Number(profileRaw.followers) || 0,
      html_url: profileRaw.html_url,
    };

    const repos = Array.isArray(reposRaw)
      ? reposRaw.map((r) => ({
          name: r.name,
          description: r.description || '',
          language: r.language || '',
          updated_at: r.updated_at,
          pushed_at: r.pushed_at,
          html_url: r.html_url,
          stargazers_count: Number(r.stargazers_count) || 0,
          fork: Boolean(r.fork),
        }))
      : [];

    const events = Array.isArray(eventsRaw) ? eventsRaw : [];
    const byDate = new Map();
    const recentEvents = [];

    for (const ev of events) {
      const createdAt = typeof ev?.created_at === 'string' ? ev.created_at : '';
      const dateStr = createdAt.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;

      const s = summarizeEvent(ev);
      const bucket = byDate.get(dateStr) || { events: 0, commits: 0, creates: 0 };
      bucket.events += 1;
      bucket.commits += s.commits;
      bucket.creates += s.creates;
      byDate.set(dateStr, bucket);

      if (recentEvents.length < 5) {
        recentEvents.push({
          date: dateStr,
          type: s.type.replace(/Event$/, ''),
          repo: s.repo,
          message: s.message,
          url: s.url,
        });
      }
    }

    const buildSeries = (days) => {
      const series = [];
      let sumEvents = 0;
      let sumCommits = 0;
      let sumCreates = 0;
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setHours(12, 0, 0, 0);
        d.setDate(d.getDate() - i);
        const key = isoDate(d);
        const b = byDate.get(key) || { events: 0, commits: 0, creates: 0 };
        sumEvents += b.events;
        sumCommits += b.commits;
        sumCreates += b.creates;
        series.push({
          label: days === 7 ? shortDayLabel(d, i) : `J-${i}`,
          date: key,
          events: b.events,
          commits: b.commits,
          creates: b.creates,
          hours: b.commits > 0 ? b.commits : b.events,
        });
      }
      return { series, sumEvents, sumCommits, sumCreates };
    };

    const s7 = buildSeries(7);
    const s30 = buildSeries(30);

    const data = {
      source: 'github-live',
      stale: false,
      username: profile.login,
      fetchedAt: now,
      profile,
      repos,
      series7d: s7.series,
      series30d: s30.series,
      totals: {
        events7d: s7.sumEvents,
        events30d: s30.sumEvents,
        pushCommits7d: s7.sumCommits,
        pushCommits30d: s30.sumCommits,
        creates30d: s30.sumCreates,
        publicRepos: profile.public_repos,
      },
      recentEvents,
    };
    githubCache = { at: now, user: username, data };
    return data;
  } catch {
    if (githubCache.data && githubCache.user === username) {
      return { ...githubCache.data, stale: true };
    }
    return { source: 'unavailable', username, fetchedAt: now };
  }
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

        if (url === '/api/github') {
          try {
            const payload = await getGithubStats(rootDir);
            return sendJson(res, payload);
          } catch {
            return sendJson(res, { source: 'unavailable', fetchedAt: Date.now() });
          }
        }

        return next();
      });
    },
  };
}
