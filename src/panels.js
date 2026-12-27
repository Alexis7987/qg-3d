import * as d3 from 'd3';
import { ACTIVITY_DATA, PROJECTS_DATA, SIDE_TASKS } from './data.js';

const TASKS_STORAGE_KEY = 'qg3d.tasks.v1';

function loadTasks() {
  try {
    const raw = window.localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return SIDE_TASKS.map((t) => ({ ...t }));
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return SIDE_TASKS.map((t) => ({ ...t }));
    const valid = parsed
      .filter((t) => t && typeof t.title === 'string' && t.title.trim())
      .map((t, i) => ({
        id: typeof t.id === 'string' ? t.id : `t_${Date.now()}_${i}`,
        title: t.title.trim(),
        tag: typeof t.tag === 'string' && t.tag.trim() ? t.tag.trim() : 'Note',
        done: Boolean(t.done),
      }));
    return valid;
  } catch {
    return SIDE_TASKS.map((t) => ({ ...t }));
  }
}

function saveTasks(tasks) {
  try {
    window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
  } catch {
    // ignore quota / private mode failures
  }
}

export function createPanelController({
  drawerEl,
  titleEl,
  subtitleEl,
  bodyEl,
  closeBtn,
  onClose,
  onPcModeChange,
  getPcMode,
  onTasksChange,
  onTelemetrySample,
  onMainScreenUpdate,
}) {
  let activeZone = null;
  let activeRange = '7J';
  let mainSource = 'github'; // 'local' | 'github'
  let taskFilter = 'all';
  let tasksState = loadTasks();
  let gitState = null;
  let githubState = null;
  let pcDataSource = 'live'; // 'live' | 'demo'

  // Notify 3D Monitor_Side immediately with persisted tasks
  onTasksChange?.(tasksState);

  // Buffers temps réel pour PC_Case
  const SAMPLE_LEN = 36;
  const telemetry = {
    cpu: Array.from({ length: SAMPLE_LEN }, () => 0),
    gpu: Array.from({ length: SAMPLE_LEN }, () => 0),
    ram: Array.from({ length: SAMPLE_LEN }, () => 0),
    temp: Array.from({ length: SAMPLE_LEN }, () => 0),
  };
  let telemetryBooted = false;
  let pcTimer = null;
  let pcAbort = null;
  let gitAbort = null;
  let githubAbort = null;
  let chartTooltipEl = null;

  closeBtn.addEventListener('click', () => {
    onClose?.();
  });

  function stopTimers() {
    if (pcTimer) {
      clearInterval(pcTimer);
      pcTimer = null;
    }
    if (pcAbort) {
      pcAbort.abort();
      pcAbort = null;
    }
    if (gitAbort) {
      gitAbort.abort();
      gitAbort = null;
    }
    if (githubAbort) {
      githubAbort.abort();
      githubAbort = null;
    }
  }

  function pushSample(arr, val, min = 0, max = 100) {
    const v = Math.max(min, Math.min(max, Number(val) || 0));
    if (!telemetryBooted) {
      arr.fill(v);
    } else {
      arr.push(v);
      if (arr.length > SAMPLE_LEN) arr.shift();
    }
  }

  function stepDemoTelemetry() {
    const isBoost = getPcMode() === 'boost';
    const next = (arr, target, spread, min, max) => {
      const prev = telemetryBooted ? arr[arr.length - 1] : target;
      const v = prev + (target - prev) * 0.25 + (Math.random() - 0.5) * spread;
      pushSample(arr, v, min, max);
    };
    next(telemetry.cpu, isBoost ? 74 : 29, isBoost ? 10 : 5, 8, 96);
    next(telemetry.gpu, isBoost ? 82 : 24, isBoost ? 12 : 4, 6, 98);
    next(telemetry.ram, isBoost ? 69 : 55, 2.2, 25, 94);
    next(telemetry.temp, isBoost ? 72 : 47, isBoost ? 2.4 : 1.1, 32, 90);
    telemetryBooted = true;
  }

  function commitTasks() {
    saveTasks(tasksState);
    onTasksChange?.(tasksState);
  }

  // -------------------------------------------------------------------------
  // 1. Monitor_Main : Local (/api/git) vs GitHub (/api/github) + 7J / 30J
  // -------------------------------------------------------------------------
  async function fetchGitData() {
    if (gitAbort) gitAbort.abort();
    gitAbort = new AbortController();
    try {
      const res = await fetch('/api/git', { signal: gitAbort.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('git api error');
      gitState = await res.json();
      if (activeZone === 'Monitor_Main' && mainSource === 'local') renderMonitorMain(false);
    } catch {
      // silent fallback
    }
  }

  async function fetchGithubData(rerenderZone) {
    if (githubAbort) githubAbort.abort();
    githubAbort = new AbortController();
    try {
      const res = await fetch('/api/github', { signal: githubAbort.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('github api error');
      githubState = await res.json();
      if (rerenderZone === 'Monitor_Main' && activeZone === 'Monitor_Main' && mainSource === 'github') {
        renderMonitorMain(false);
      } else if (
        (rerenderZone === 'Wall_Frame' || rerenderZone === 'Shelf') &&
        (activeZone === 'Wall_Frame' || activeZone === 'Shelf')
      ) {
        renderProjects(false);
      }
    } catch {
      // silent fallback
    }
  }

  function renderMonitorMain(shouldFetch = true) {
    const isGithub = mainSource === 'github';
    const hasLiveGithub =
      isGithub &&
      githubState &&
      githubState.source === 'github-live' &&
      Array.isArray(githubState.series7d);

    const hasLiveLocal =
      !isGithub &&
      gitState &&
      gitState.source === 'live' &&
      gitState[activeRange] &&
      gitState[activeRange].totalCommits > 0;

    let dataset;
    let badgeText = 'Mode démo';
    let badgeLive = false;
    let chartCaption = 'Heures focus / jour';

    if (hasLiveGithub) {
      const series = activeRange === '7J' ? githubState.series7d : githubState.series30d;
      const t = githubState.totals || {};
      dataset = {
        kpis: [
          {
            label: 'Events',
            value: String(activeRange === '7J' ? t.events7d ?? 0 : t.events30d ?? 0),
          },
          {
            label: 'Push/Commits',
            value: String(activeRange === '7J' ? t.pushCommits7d ?? 0 : t.pushCommits30d ?? 0),
          },
          { label: 'Dépôts', value: String(t.publicRepos ?? 0) },
        ],
        points: series,
      };
      badgeText = githubState.stale ? 'GitHub (cache)' : 'GitHub public · 30j';
      badgeLive = true;
      chartCaption = `Activité publique · ${githubState.username}`;
    } else if (hasLiveLocal) {
      dataset = gitState[activeRange];
      badgeText = 'Git local';
      badgeLive = true;
      chartCaption = 'Commits locaux / jour';
    } else {
      dataset = ACTIVITY_DATA[activeRange];
      badgeText =
        !isGithub && gitState && gitState.source === 'empty'
          ? 'Mode démo · aucun dépôt'
          : isGithub && githubState && githubState.source === 'unavailable'
            ? 'Mode démo · GitHub hors ligne'
            : 'Mode démo';
    }

    onMainScreenUpdate?.({
      tag: hasLiveGithub ? 'GITHUB' : hasLiveLocal ? 'GIT LOCAL' : 'DÉMO',
      range: activeRange,
      points: dataset.points.map((p) => Number(p.hours ?? p.commits ?? 0)),
    });

    bodyEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'panel-row-between';

    const leftCtrls = document.createElement('div');
    leftCtrls.className = 'controls-left';

    const srcGroup = document.createElement('div');
    srcGroup.className = 'seg-group';
    [
      { id: 'local', label: 'Local' },
      { id: 'github', label: 'GitHub' },
    ].forEach((s) => {
      const btn = document.createElement('button');
      btn.className = `seg-btn${mainSource === s.id ? ' is-active' : ''}`;
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        if (mainSource === s.id) return;
        mainSource = s.id;
        renderMonitorMain(true);
      });
      srcGroup.appendChild(btn);
    });

    const rangeGroup = document.createElement('div');
    rangeGroup.className = 'seg-group';
    ['7J', '30J'].forEach((r) => {
      const btn = document.createElement('button');
      btn.className = `seg-btn${activeRange === r ? ' is-active' : ''}`;
      btn.textContent = r;
      btn.addEventListener('click', () => {
        if (activeRange === r) return;
        activeRange = r;
        renderMonitorMain(false);
      });
      rangeGroup.appendChild(btn);
    });

    leftCtrls.append(srcGroup, rangeGroup);
    topRow.appendChild(leftCtrls);
    bodyEl.appendChild(topRow);

    const metaRow = document.createElement('div');
    metaRow.className = 'panel-row-between';
    const chartNote = document.createElement('span');
    chartNote.className = 'panel-meta';
    chartNote.textContent = chartCaption;
    const sourceBadge = document.createElement('span');
    sourceBadge.className = `source-badge${badgeLive ? ' is-live' : ''}`;
    sourceBadge.textContent = badgeText;
    metaRow.append(chartNote, sourceBadge);
    bodyEl.appendChild(metaRow);

    // 3 KPIs max (tabular-nums)
    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'kpi-grid';
    dataset.kpis.slice(0, 3).forEach((k, idx) => {
      const card = document.createElement('div');
      card.className = 'kpi-card';
      card.style.animationDelay = `${idx * 70}ms`;
      card.innerHTML = `<span class="kpi-label">${k.label}</span><span class="kpi-value">${k.value}</span>`;
      kpiGrid.appendChild(card);
    });
    bodyEl.appendChild(kpiGrid);

    const wrap = document.createElement('div');
    wrap.className = 'chart-wrap';
    bodyEl.appendChild(wrap);

    chartTooltipEl = document.createElement('div');
    chartTooltipEl.className = 'chart-tooltip';
    wrap.appendChild(chartTooltipEl);

    const W = 298;
    const H = 186;
    const M = { top: 14, right: 8, bottom: 26, left: 26 };
    const iw = W - M.left - M.right;
    const ih = H - M.top - M.bottom;

    const svg = d3
      .select(wrap)
      .append('svg')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('width', '100%')
      .attr('height', H);

    const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);
    const pts = dataset.points;
    const maxV = Math.max(2, Math.ceil((d3.max(pts, (d) => d.hours) || 1) + 1));

    const x = d3.scaleBand().domain(pts.map((d) => d.label)).range([0, iw]).padding(0.28);
    const xLine = (d) => x(d.label) + x.bandwidth() * 0.5;
    const y = d3.scaleLinear().domain([0, maxV]).nice(4).range([ih, 0]);

    g.append('g')
      .attr('class', 'chart-grid')
      .call(d3.axisLeft(y).ticks(4).tickSize(-iw).tickFormat(''))
      .call((s) => s.select('.domain').remove());

    g.append('g')
      .attr('class', 'chart-axis')
      .call(d3.axisLeft(y).ticks(4).tickSize(0).tickPadding(6))
      .call((s) => s.select('.domain').remove());

    const tickVals =
      activeRange === '7J'
        ? pts.map((d) => d.label)
        : pts.filter((_, i) => i % 7 === 0 || i === pts.length - 1).map((d) => d.label);

    g.append('g')
      .attr('class', 'chart-axis')
      .attr('transform', `translate(0,${ih})`)
      .call(d3.axisBottom(x).tickValues(tickVals).tickSize(0).tickPadding(8))
      .call((s) => s.select('.domain').remove());

    const bars = g
      .selectAll('.bar')
      .data(pts)
      .enter()
      .append('rect')
      .attr('class', 'chart-bar')
      .attr('x', (d) => x(d.label))
      .attr('width', x.bandwidth())
      .attr('y', ih)
      .attr('height', 0)
      .attr('rx', 2);

    bars
      .transition()
      .duration(620)
      .delay((_, i) => (activeRange === '7J' ? i * 45 : i * 10))
      .ease(d3.easeCubicOut)
      .attr('y', (d) => y(d.hours))
      .attr('height', (d) => Math.max(0, ih - y(d.hours)));

    const areaGen = d3.area().x(xLine).y0(ih).y1((d) => y(d.hours)).curve(d3.curveMonotoneX);
    const lineGen = d3.line().x(xLine).y((d) => y(d.hours)).curve(d3.curveMonotoneX);

    const defs = svg.append('defs');
    const grad = defs
      .append('linearGradient')
      .attr('id', 'qg-area-grad')
      .attr('x1', '0').attr('y1', '0').attr('x2', '0').attr('y2', '1');
    grad.append('stop').attr('offset', '0%').attr('stop-color', '#6BA4E8').attr('stop-opacity', 0.24);
    grad.append('stop').attr('offset', '100%').attr('stop-color', '#6BA4E8').attr('stop-opacity', 0);

    g.append('path')
      .datum(pts)
      .attr('fill', 'url(#qg-area-grad)')
      .attr('d', areaGen)
      .attr('opacity', 0)
      .transition()
      .duration(580)
      .ease(d3.easeCubicOut)
      .attr('opacity', 1);

    const linePath = g
      .append('path')
      .datum(pts)
      .attr('fill', 'none')
      .attr('stroke', '#6BA4E8')
      .attr('stroke-width', 1.8)
      .attr('d', lineGen);

    const len = linePath.node().getTotalLength();
    linePath
      .attr('stroke-dasharray', `${len} ${len}`)
      .attr('stroke-dashoffset', len)
      .transition()
      .duration(680)
      .ease(d3.easeCubicOut)
      .attr('stroke-dashoffset', 0);

    const focusLine = g
      .append('line')
      .attr('stroke', 'rgba(255,255,255,0.18)')
      .attr('stroke-width', 1)
      .attr('y1', 0).attr('y2', ih)
      .style('opacity', 0);

    const focusDot = g
      .append('circle')
      .attr('r', 3.5)
      .attr('fill', '#6BA4E8')
      .attr('stroke', '#12161C')
      .attr('stroke-width', 1.5)
      .style('opacity', 0);

    g.append('rect')
      .attr('width', iw)
      .attr('height', ih)
      .attr('fill', 'transparent')
      .on('mousemove', (event) => {
        const [mx] = d3.pointer(event);
        let best = pts[0];
        let bestDist = Infinity;
        for (const p of pts) {
          const dist = Math.abs(xLine(p) - mx);
          if (dist < bestDist) {
            bestDist = dist;
            best = p;
          }
        }
        const bx = xLine(best);
        const by = y(best.hours);
        focusLine.attr('x1', bx).attr('x2', bx).style('opacity', 1);
        focusDot.attr('cx', bx).attr('cy', by).style('opacity', 1);
        bars.classed('is-hovered', (d) => d === best);
        if (hasLiveGithub) {
          chartTooltipEl.innerHTML = `<strong>${best.date}</strong> · ${best.commits} commit${best.commits > 1 ? 's' : ''} · ${best.events} evt`;
        } else if (hasLiveLocal) {
          chartTooltipEl.innerHTML = `<strong>${best.date || best.label}</strong> · ${best.commits} commit${best.commits > 1 ? 's' : ''}`;
        } else {
          chartTooltipEl.innerHTML = `<strong>${best.label}</strong> · ${best.hours.toFixed(1).replace('.', ',')} h · ${best.commits} commits`;
        }
        chartTooltipEl.style.opacity = '1';
        const tx = Math.max(8, Math.min(wrap.clientWidth - 156, M.left + bx - 68));
        chartTooltipEl.style.transform = `translate(${tx}px, ${Math.max(2, by - 14)}px)`;
      })
      .on('mouseleave', () => {
        focusLine.style('opacity', 0);
        focusDot.style('opacity', 0);
        bars.classed('is-hovered', false);
        chartTooltipEl.style.opacity = '0';
      });

    // Recent public GitHub actions list (3-5 clickable links)
    if (hasLiveGithub && Array.isArray(githubState.recentEvents) && githubState.recentEvents.length > 0) {
      const evTitle = document.createElement('div');
      evTitle.className = 'panel-meta';
      evTitle.textContent = 'Dernières actions publiques';
      bodyEl.appendChild(evTitle);

      const evList = document.createElement('div');
      evList.className = 'event-list';
      githubState.recentEvents.slice(0, 5).forEach((ev) => {
        const a = document.createElement('a');
        a.className = 'event-item';
        a.href = ev.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        const dateShort = ev.date ? ev.date.slice(5) : '';
        a.innerHTML = `
          <div class="event-top">
            <span class="event-repo"></span>
            <span class="event-date"></span>
          </div>
          <div class="event-msg"></div>
        `;
        a.querySelector('.event-repo').textContent = ev.repo;
        a.querySelector('.event-date').textContent = dateShort;
        a.querySelector('.event-msg').textContent = ev.message;
        evList.appendChild(a);
      });
      bodyEl.appendChild(evList);
    }

    if (shouldFetch) {
      if (isGithub) fetchGithubData('Monitor_Main');
      else fetchGitData();
    }
  }

  // -------------------------------------------------------------------------
  // 2. PC_Case : Sparklines D3 live (/api/telemetry) + fallback démo
  // -------------------------------------------------------------------------
  function renderPcCase() {
    stopTimers();
    bodyEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'panel-row-between';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'seg-group';
    const currentMode = getPcMode();
    [
      { id: 'auto', label: 'Auto' },
      { id: 'silent', label: 'Silent' },
      { id: 'boost', label: 'Boost' },
    ].forEach((m) => {
      const btn = document.createElement('button');
      btn.className = `seg-btn${currentMode === m.id ? ' is-active' : ''}`;
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        onPcModeChange?.(m.id);
        renderPcCase();
      });
      modeGroup.appendChild(btn);
    });

    const srcToggle = document.createElement('button');
    srcToggle.type = 'button';
    srcToggle.className = `micro-pill${pcDataSource === 'live' ? ' is-active' : ''}`;
    srcToggle.textContent = pcDataSource === 'live' ? 'Live' : 'Démo';
    srcToggle.title = 'Basculer Live / Démo';
    srcToggle.addEventListener('click', () => {
      pcDataSource = pcDataSource === 'live' ? 'demo' : 'live';
      renderPcCase();
    });

    topRow.append(modeGroup, srcToggle);
    bodyEl.appendChild(topRow);

    const statusRow = document.createElement('div');
    statusRow.className = 'panel-row-between';
    const badge = document.createElement('span');
    badge.className = 'source-badge';
    badge.textContent = pcDataSource === 'live' ? 'Connexion…' : 'Mode démo — données simulées';
    const gpuMetaEl = document.createElement('span');
    gpuMetaEl.className = 'gpu-meta';
    gpuMetaEl.style.marginTop = '0';
    statusRow.append(badge, gpuMetaEl);
    bodyEl.appendChild(statusRow);

    const metrics = [
      { key: 'cpu', label: 'CPU', unit: '%', max: 100 },
      { key: 'gpu', label: 'GPU', unit: '%', max: 100 },
      { key: 'ram', label: 'RAM', unit: '%', max: 100 },
      { key: 'temp', label: 'Température GPU', unit: '°C', max: 95 },
    ];

    const list = document.createElement('div');
    list.className = 'spark-list';
    bodyEl.appendChild(list);

    const refs = metrics.map((m) => {
      const row = document.createElement('div');
      row.className = 'spark-row';
      row.innerHTML = `
        <div class="spark-head">
          <span class="spark-label">${m.label}</span>
          <span class="spark-val">—</span>
        </div>
        <div class="spark-svg"></div>
      `;
      list.appendChild(row);
      const valEl = row.querySelector('.spark-val');
      const W = 274;
      const H = 38;
      const svg = d3
        .select(row.querySelector('.spark-svg'))
        .append('svg')
        .attr('viewBox', `0 0 ${W} ${H}`)
        .attr('width', '100%')
        .attr('height', H);

      const x = d3.scaleLinear().domain([0, SAMPLE_LEN - 1]).range([0, W]);
      const y = d3.scaleLinear().domain([0, m.max]).range([H - 3, 3]);
      const area = d3.area().x((_, i) => x(i)).y0(H).y1((d) => y(d)).curve(d3.curveMonotoneX);
      const line = d3.line().x((_, i) => x(i)).y((d) => y(d)).curve(d3.curveMonotoneX);

      const areaPath = svg.append('path').attr('fill', 'rgba(107, 164, 232, 0.14)');
      const linePath = svg
        .append('path')
        .attr('fill', 'none')
        .attr('stroke', '#6BA4E8')
        .attr('stroke-width', 1.6);

      return { m, valEl, area, line, areaPath, linePath };
    });

    function paint(livePayload = null) {
      refs.forEach(({ m, valEl, area, line, areaPath, linePath }) => {
        const arr = telemetry[m.key];
        const latest = arr[arr.length - 1];
        if (m.key === 'ram' && livePayload?.ram) {
          valEl.textContent = `${Math.round(latest)}% · ${livePayload.ram.usedGB}/${livePayload.ram.totalGB} Go`;
        } else if ((m.key === 'gpu' || m.key === 'temp') && livePayload && !livePayload.gpu) {
          valEl.textContent = 'n/a';
        } else {
          valEl.textContent = `${Math.round(latest)}${m.unit}`;
        }
        areaPath.datum(arr).attr('d', area);
        linePath.datum(arr).attr('d', line);
      });
    }

    async function poll() {
      if (pcDataSource === 'demo') {
        stepDemoTelemetry();
        const cpu = telemetry.cpu[telemetry.cpu.length - 1];
        const gpu = telemetry.gpu[telemetry.gpu.length - 1];
        const temp = telemetry.temp[telemetry.temp.length - 1];
        onTelemetrySample?.({ cpu, gpu, temp });
        badge.textContent = 'Mode démo — données simulées';
        badge.classList.remove('is-live');
        gpuMetaEl.textContent = '';
        paint(null);
        return;
      }

      if (pcAbort) pcAbort.abort();
      pcAbort = new AbortController();
      try {
        const res = await fetch('/api/telemetry', { signal: pcAbort.signal, cache: 'no-store' });
        if (!res.ok) throw new Error('telemetry error');
        const data = await res.json();
        if (data.source !== 'live' || data.cpu === null || !data.ram) throw new Error('invalid');

        pushSample(telemetry.cpu, data.cpu, 0, 100);
        pushSample(telemetry.ram, data.ram.percent, 0, 100);
        if (data.gpu) {
          pushSample(telemetry.gpu, data.gpu.util, 0, 100);
          pushSample(telemetry.temp, data.gpu.temp, 20, 95);
          const vramU = (data.gpu.memUsedMB / 1024).toFixed(1);
          const vramT = (data.gpu.memTotalMB / 1024).toFixed(1);
          gpuMetaEl.textContent = `VRAM ${vramU}/${vramT} Go`;
          badge.textContent = `Live · ${data.gpu.name}`;
        } else {
          pushSample(telemetry.gpu, 0, 0, 100);
          pushSample(telemetry.temp, 0, 0, 95);
          gpuMetaEl.textContent = 'GPU n/a';
          badge.textContent = 'Live · PC local';
        }
        telemetryBooted = true;
        badge.classList.add('is-live');
        onTelemetrySample?.({
          cpu: data.cpu,
          gpu: data.gpu ? data.gpu.util : null,
          temp: data.gpu ? data.gpu.temp : null,
        });
        paint(data);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        stepDemoTelemetry();
        const cpu = telemetry.cpu[telemetry.cpu.length - 1];
        const gpu = telemetry.gpu[telemetry.gpu.length - 1];
        const temp = telemetry.temp[telemetry.temp.length - 1];
        onTelemetrySample?.({ cpu, gpu, temp });
        badge.textContent = 'Mode démo — données simulées';
        badge.classList.remove('is-live');
        gpuMetaEl.textContent = '';
        paint(null);
      }
    }

    poll();
    pcTimer = setInterval(poll, 1500);
  }

  // -------------------------------------------------------------------------
  // 3. Monitor_Side : Tâches persistantes (localStorage + ajout/suppression)
  // -------------------------------------------------------------------------
  function renderMonitorSide() {
    bodyEl.innerHTML = '';

    const doneCount = tasksState.filter((t) => t.done).length;
    const header = document.createElement('div');
    header.className = 'panel-row-between';

    const filters = document.createElement('div');
    filters.className = 'seg-group';
    [
      { id: 'all', label: 'Tout' },
      { id: 'open', label: 'En cours' },
      { id: 'done', label: 'Fait' },
    ].forEach((f) => {
      const btn = document.createElement('button');
      btn.className = `seg-btn${taskFilter === f.id ? ' is-active' : ''}`;
      btn.textContent = f.label;
      btn.addEventListener('click', () => {
        taskFilter = f.id;
        renderMonitorSide();
      });
      filters.appendChild(btn);
    });

    const counter = document.createElement('span');
    counter.className = 'panel-counter';
    counter.textContent = `${doneCount}/${tasksState.length}`;
    header.append(filters, counter);
    bodyEl.appendChild(header);

    // Quick add input (Entrée)
    const addRow = document.createElement('div');
    addRow.className = 'task-add-row';
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'task-input';
    input.placeholder = 'Ajouter une tâche… (Entrée)';
    input.maxLength = 64;
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const val = input.value.trim();
      if (!val) return;
      tasksState.unshift({
        id: `t_${Date.now()}`,
        title: val,
        tag: 'Note',
        done: false,
      });
      commitTasks();
      renderMonitorSide();
      const nextInput = bodyEl.querySelector('.task-input');
      if (nextInput) nextInput.focus();
    });
    addRow.appendChild(input);
    bodyEl.appendChild(addRow);

    const list = document.createElement('div');
    list.className = 'task-list';
    const filtered = tasksState.filter((t) => {
      if (taskFilter === 'open') return !t.done;
      if (taskFilter === 'done') return t.done;
      return true;
    });

    filtered.forEach((task) => {
      const row = document.createElement('div');
      row.className = `task-item${task.done ? ' is-done' : ''}`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = task.done;
      cb.addEventListener('change', () => {
        task.done = cb.checked;
        commitTasks();
        renderMonitorSide();
      });

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;
      title.addEventListener('click', () => {
        task.done = !task.done;
        commitTasks();
        renderMonitorSide();
      });

      const tag = document.createElement('span');
      tag.className = 'task-tag';
      tag.textContent = task.tag;

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'task-del';
      del.setAttribute('aria-label', 'Supprimer');
      del.textContent = '×';
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        tasksState = tasksState.filter((item) => item.id !== task.id);
        commitTasks();
        renderMonitorSide();
      });

      row.append(cb, title, tag, del);
      list.appendChild(row);
    });

    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'panel-meta';
      empty.textContent = 'Aucune tâche dans ce filtre.';
      list.appendChild(empty);
    }

    bodyEl.appendChild(list);

    const footer = document.createElement('div');
    footer.className = 'task-footer';
    const savedNote = document.createElement('span');
    savedNote.textContent = 'Sauvegardé localement';
    const resetLink = document.createElement('button');
    resetLink.type = 'button';
    resetLink.className = 'link-reset';
    resetLink.textContent = 'Réinitialiser';
    resetLink.addEventListener('click', () => {
      tasksState = SIDE_TASKS.map((t) => ({ ...t }));
      taskFilter = 'all';
      commitTasks();
      renderMonitorSide();
    });
    footer.append(savedNote, resetLink);
    bodyEl.appendChild(footer);
  }

  // -------------------------------------------------------------------------
  // 4. Wall_Frame / Shelf : QG 3D épinglé + vrais dépôts GitHub (ou fallback)
  // -------------------------------------------------------------------------
  function renderProjects(shouldFetch = true) {
    bodyEl.innerHTML = '';

    const hasRepos =
      githubState &&
      githubState.source === 'github-live' &&
      Array.isArray(githubState.repos) &&
      githubState.repos.length > 0;

    if (!hasRepos) {
      const list = document.createElement('div');
      list.className = 'project-list';
      PROJECTS_DATA.forEach((p, idx) => {
        const card = document.createElement('a');
        card.className = 'project-card';
        card.href = p.href;
        card.style.animationDelay = `${idx * 70}ms`;
        card.addEventListener('click', (e) => e.preventDefault());
        card.innerHTML = `
          <div class="project-top">
            <span class="project-title">${p.title}</span>
            <span class="project-tag">${p.tag}</span>
          </div>
          <div class="project-bottom">
            <span class="project-meta">${p.meta}</span>
            <span class="project-status">${p.status}</span>
          </div>
        `;
        list.appendChild(card);
      });
      bodyEl.appendChild(list);
      if (shouldFetch) fetchGithubData(activeZone);
      return;
    }

    const headRow = document.createElement('div');
    headRow.className = 'panel-row-between';
    const note = document.createElement('span');
    note.className = 'panel-meta';
    note.textContent = `Dépôts publics · ${githubState.username}`;
    const badge = document.createElement('span');
    badge.className = 'source-badge is-live';
    badge.textContent = githubState.stale ? 'Cache' : 'GitHub live';
    headRow.append(note, badge);
    bodyEl.appendChild(headRow);

    const list = document.createElement('div');
    list.className = 'project-list';

    // Always pin QG 3D first
    const pinned = PROJECTS_DATA[0];
    const pinCard = document.createElement('div');
    pinCard.className = 'project-card';
    pinCard.style.animationDelay = '0ms';
    pinCard.innerHTML = `
      <div class="project-top">
        <span class="project-title"></span>
        <span class="project-tag"></span>
      </div>
      <div class="project-bottom">
        <span class="project-meta"></span>
        <span class="project-status">Épinglé</span>
      </div>
    `;
    pinCard.querySelector('.project-title').textContent = pinned.title;
    pinCard.querySelector('.project-tag').textContent = pinned.tag;
    pinCard.querySelector('.project-meta').textContent = pinned.meta;
    list.appendChild(pinCard);

    // Follow with 5 most recently updated public GitHub repositories
    githubState.repos.slice(0, 5).forEach((repo, idx) => {
      const card = document.createElement('a');
      card.className = 'project-card';
      card.href = repo.html_url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
      card.style.animationDelay = `${(idx + 1) * 60}ms`;
      const updated = typeof repo.updated_at === 'string' ? repo.updated_at.slice(0, 10) : '';
      const desc = repo.description
        ? repo.description.length > 56
          ? `${repo.description.slice(0, 55)}…`
          : repo.description
        : updated
          ? `Mis à jour · ${updated}`
          : '';
      card.innerHTML = `
        <div class="project-top">
          <span class="project-title"></span>
          <span class="project-tag"></span>
        </div>
        <div class="project-bottom">
          <span class="project-meta"></span>
          <span class="project-status"></span>
        </div>
      `;
      card.querySelector('.project-title').textContent = repo.name;
      card.querySelector('.project-tag').textContent = repo.language || (repo.fork ? 'Fork' : 'Repo');
      card.querySelector('.project-meta').textContent = desc;
      card.querySelector('.project-status').textContent = updated.slice(5);
      list.appendChild(card);
    });

    bodyEl.appendChild(list);
    if (shouldFetch) fetchGithubData(activeZone);
  }

  function open(meta) {
    activeZone = meta.id;
    titleEl.textContent = meta.label;
    subtitleEl.textContent = meta.subtitle;
    stopTimers();

    if (meta.id === 'Monitor_Main') renderMonitorMain(true);
    else if (meta.id === 'PC_Case') renderPcCase();
    else if (meta.id === 'Monitor_Side') renderMonitorSide();
    else if (meta.id === 'Shelf' || meta.id === 'Wall_Frame') renderProjects(true);

    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
  }

  function close() {
    activeZone = null;
    stopTimers();
    drawerEl.classList.remove('is-open');
    drawerEl.setAttribute('aria-hidden', 'true');
  }

  function addTask(title, tag = 'Agent') {
    const clean = typeof title === 'string' ? title.trim().slice(0, 64) : '';
    if (!clean) return;
    tasksState.unshift({
      id: `t_${Date.now()}`,
      title: clean,
      tag: typeof tag === 'string' && tag.trim() ? tag.trim().slice(0, 12) : 'Agent',
      done: false,
    });
    commitTasks();
    if (activeZone === 'Monitor_Side') renderMonitorSide();
  }

  return {
    open,
    close,
    addTask,
    getActiveZone: () => activeZone,
  };
}
