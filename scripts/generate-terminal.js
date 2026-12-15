#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

// Environment variables and file paths
const LOGIN = process.env.GH_LOGIN || "rolan-r-n-r";
const TOKEN = process.env.GITHUB_TOKEN || process.env.METRICS_TOKEN || "";
const ART_FILE = path.join(__dirname, "..", "assets", "ascii-art.txt");
const OUT_FILE = path.join(__dirname, "..", "assets", "terminal-intro.svg");

// Curated single-line terminal descriptions for pinned repositories
const PROJECT_SUMMARIES = {
  NetPlus: "Rust + Tauri v2 packet decoding & network analysis platform",
  InvisioVault: "steganography vault hiding payloads in images, PDFs & QR",
  InvisioVault_R: "offline AES-256 + LSB image steganography desktop app",
  BAR_RYY: "burn-after-reading privacy chat & encrypted file sharing",
  BAR: "offline encrypted file vault with self-destruction",
  BuildWise_AI: "AI civil-engineering feasibility engine & blueprint planner",
  Sortify: "automated rule & AI-assisted local file organizer",
  RNR: "personal developer portfolio (95+ Lighthouse)",
  YT_Download: "cross-platform media downloader built with Rust, Tauri v2 & React",
};

const DEFAULT_PROJECTS = ["InvisioVault", "BAR_RYY", "NetPlus", "BuildWise_AI"];

// Fetch live GitHub profile data via GraphQL API
async function fetchGitHub(login = LOGIN, token = TOKEN) {
  const query = `query($login:String!){
    user(login:$login){
      createdAt
      followers{ totalCount }
      repositories(first:100, ownerAffiliations:OWNER, isFork:false, orderBy:{field:STARGAZERS,direction:DESC}){
        totalCount
        nodes{ stargazerCount languages(first:10, orderBy:{field:SIZE, direction:DESC}){ edges{ size node{ name color } } } }
      }
      pinnedItems(first:6, types:REPOSITORY){
        nodes{ ... on Repository { name description } }
      }
      contributionsCollection{
        totalCommitContributions
        restrictedContributionsCount
        contributionCalendar{
          totalContributions
          weeks{ contributionDays{ date contributionCount contributionLevel } }
        }
      }
    }
  }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`GraphQL HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
  }
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  const u = json.data.user;

  const stars = u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0);
  const langBytes = {};
  for (const r of u.repositories.nodes) {
    for (const e of r.languages.edges) {
      langBytes[e.node.name] = langBytes[e.node.name] || { size: 0, color: e.node.color };
      langBytes[e.node.name].size += e.size;
    }
  }
  const totalBytes = Object.values(langBytes).reduce((s, l) => s + l.size, 0) || 1;
  const langs = Object.entries(langBytes)
    .map(([name, v]) => ({ name, pct: (v.size / totalBytes) * 100, color: v.color || "#8b949e" }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 6);

  const pinned = (u.pinnedItems?.nodes || [])
    .filter(n => n && n.name)
    .map(n => ({ name: n.name, description: n.description || "" }));

  const cc = u.contributionsCollection;
  return {
    stars,
    createdAt: u.createdAt,
    sinceYear: new Date(u.createdAt).getUTCFullYear(),
    repos: u.repositories.totalCount,
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    followers: u.followers.totalCount,
    langs,
    pinned,
    weeks: cc.contributionCalendar.weeks,
    totalContrib: cc.contributionCalendar.totalContributions,
  };
}

// Fallback sample data for local preview without a token
function sampleData() {
  const weeks = [];
  let seed = 42;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const levels = ["NONE", "FIRST_QUARTILE", "SECOND_QUARTILE", "THIRD_QUARTILE", "FOURTH_QUARTILE"];
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - 364 - start.getUTCDay());
  let total = 0;
  for (let w = 0; w < 53; w++) {
    const days = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start);
      date.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (date > now) continue;
      const r = rnd();
      const li = r < 0.44 ? 0 : r < 0.68 ? 1 : r < 0.85 ? 2 : r < 0.95 ? 3 : 4;
      const count = li === 0 ? 0 : Math.ceil(r * 10 * li);
      total += count;
      days.push({ date: date.toISOString().slice(0, 10), contributionCount: count, contributionLevel: levels[li] });
    }
    weeks.push({ contributionDays: days });
  }
  return {
    stars: 36,
    repos: 24,
    commits: 812,
    followers: 14,
    createdAt: "2021-06-14T15:40:59Z",
    sinceYear: 2021,
    langs: [
      { name: "Python", pct: 46.9, color: "#3572A5" },
      { name: "TypeScript", pct: 29.5, color: "#3178c6" },
      { name: "Rust", pct: 9.2, color: "#dea584" },
      { name: "JavaScript", pct: 8.2, color: "#f1e05a" },
      { name: "CSS", pct: 2.7, color: "#663399" },
      { name: "Dart", pct: 1.1, color: "#00B4AB" },
    ],
    pinned: DEFAULT_PROJECTS.map(name => ({ name, description: PROJECT_SUMMARIES[name] })),
    weeks,
    totalContrib: total,
  };
}

// Helper formatting utilities
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmt = n => (n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, "") + "k" : String(n));
const r1 = n => Number(n.toFixed(1));
const r2 = n => Number(n.toFixed(2));

function calcUptimeYears(data, now = new Date()) {
  if (!data.createdAt) return Math.max(0, now.getUTCFullYear() - data.sinceYear);
  const created = new Date(data.createdAt);
  let years = now.getUTCFullYear() - created.getUTCFullYear();
  const beforeAnniv =
    now.getUTCMonth() < created.getUTCMonth() ||
    (now.getUTCMonth() === created.getUTCMonth() && now.getUTCDate() < created.getUTCDate());
  if (beforeAnniv) years--;
  return Math.max(0, years);
}

function selectProjects(pinned) {
  const source = (pinned && pinned.length)
    ? pinned
    : DEFAULT_PROJECTS.map(name => ({ name, description: "" }));
  // Prefer flagship engineering repos over portfolio meta-repo when selecting 4
  const nonPortfolio = source.filter(p => p.name !== "RNR" && p.name !== "rolan-r-n-r");
  const chosen = (nonPortfolio.length >= 4 ? nonPortfolio : source).slice(0, 4);
  return chosen.map(p => {
    const raw = PROJECT_SUMMARIES[p.name] || p.description || "";
    const summary = raw.length > 62 ? `${raw.slice(0, 59).trimEnd()}...` : raw;
    return { name: p.name, summary };
  });
}

// Contribution level colors
const LEVEL_FILL = {
  NONE: "#161b22",
  FIRST_QUARTILE: "#0e4429",
  SECOND_QUARTILE: "#006d32",
  THIRD_QUARTILE: "#26a641",
  FOURTH_QUARTILE: "#39d353",
};

function loadAsciiArt(artFile = ART_FILE) {
  const raw = fs.readFileSync(artFile, "utf8").split(/\r?\n/);
  let firstL = -1, lastL = -1, minStart = Infinity;
  raw.forEach((l, i) => {
    if (l.trim().length) {
      if (firstL < 0) firstL = i;
      lastL = i;
      const s = l.search(/\S/);
      if (s < minStart) minStart = s;
    }
  });
  const art = raw.slice(firstL, lastL + 1).map(l => l.slice(minStart).replace(/\s+$/, ""));
  const artCols = Math.max(...art.map(l => l.length));
  return { art, artCols };
}

function buildSvg(data, artFile = ART_FILE) {
  const { art, artCols } = loadAsciiArt(artFile);

  // Layout constants and dimensions
  const PAD_X = 26;
  const HEADER_H = 36;
  const BAR_H = 26;
  const ART_FS = 4.8, ART_LH = ART_FS * 1.162, ART_CW = ART_FS * 0.602;
  const BODY_FS = 12.5, BODY_LH = 20;
  const CW = BODY_FS * 0.602;
  const W = Math.max(Math.ceil(artCols * ART_CW) + PAD_X * 2, 800);

  // Terminal color scheme
  const colors = {
    bg: "#0d1117", border: "#30363d", header: "#161b22",
    txt: "#e6edf3", dim: "#8b949e", grn: "#3fb950", ylw: "#d29922",
    cyn: "#58a6ff", mag: "#bc8cff", red: "#f85149", prompt: "#3fb950",
  };

  const ART_STEP = 0.015;
  let t = 0.1;

  const elems = [];
  let y = 0;

  // Terminal output line builders
  function cmdLine(text, dur) {
    const start = t + 0.05;
    const chars = [...text];
    const per = dur / chars.length;
    const spans = chars.map((c, i) =>
      `<tspan class="tw" style="animation-delay:${r2(start + i * per)}s">${esc(c)}</tspan>`).join("");
    elems.push(`<text xml:space="preserve" class="b txt" x="${PAD_X}" y="${r1(y)}"><tspan class="tw pr" style="animation-delay:${r2(start)}s">❯ </tspan>${spans}</text>`);
    const xs = chars.map((_, i) => r1(PAD_X + (2 + i) * CW));
    xs.push(r1(PAD_X + (2 + chars.length) * CW));
    elems.push(`<rect class="tw-cur" x="${xs[0]}" y="${r1(y - BODY_FS + 1)}" width="${r1(CW + 1)}" height="${BODY_FS + 2}" fill="${colors.grn}" opacity="0">` +
      `<set attributeName="opacity" to="0.85" begin="${r2(start)}s" end="${r2(start + dur + 0.12)}s"/>` +
      `<animate attributeName="x" values="${xs.join(";")}" calcMode="discrete" begin="${r2(start)}s" dur="${r2(dur + per)}s" fill="freeze"/>` +
      `</rect>`);
    t = start + dur + 0.04;
    y += BODY_LH;
  }
  function outLine(parts) {
    const spans = parts.map(([cls, txt]) => `<tspan class="${cls}">${esc(txt)}</tspan>`).join("");
    elems.push(`<text xml:space="preserve" class="b out" x="${PAD_X}" y="${r1(y)}" style="animation-delay:${r2(t)}s">${spans}</text>`);
    t += 0.03;
    y += BODY_LH;
  }
  function gap(h = 0.45) { y += BODY_LH * h; t += 0.02; }

  const artH = art.length * ART_LH;
  y = HEADER_H + 28 + BODY_FS;

  // Identity section
  cmdLine("./identify --user rolan", 0.28);
  y += 6;
  const artTop = y;
  const artW = Math.ceil(artCols * ART_CW);
  const artStart = t + 0.04;

  const infoX = PAD_X + artW + 36;
  const INFO_LH = 18.5;
  let iy = artTop + BODY_FS + 2;
  function infoLine(parts) {
    const spans = parts.map(([cls, txt]) => `<tspan class="${cls}">${esc(txt)}</tspan>`).join("");
    elems.push(`<text xml:space="preserve" class="b out" x="${infoX}" y="${r1(iy)}" style="animation-delay:${r2(t)}s">${spans}</text>`);
    t += 0.03;
    iy += INFO_LH;
  }
  infoLine([["grn", "rolan"], ["dim", "@"], ["grn", "rnr"]]);
  elems.push(`<rect class="out" x="${infoX}" y="${r1(iy - INFO_LH + 7)}" width="96" height="1.5" fill="${colors.dim}" style="animation-delay:${r2(t)}s"/>`);
  iy += 4;
  infoLine([["dim", "name       "], ["txt", "Rolan Lobo"]]);
  infoLine([["dim", "alias      "], ["grn", "RNR"]]);
  infoLine([["dim", "role       "], ["txt", "Full-Stack, Systems"]]);
  infoLine([["dim", "           "], ["txt", "& Security Developer"]]);
  infoLine([["dim", "focus      "], ["ylw", "Systems · Security · Web"]]);
  infoLine([["dim", "status     "], ["grn pulse", "● "], ["grn", "ACTIVE"]]);

  t = Math.max(t, artStart + art.length * ART_STEP) + 0.05;
  y = artTop + Math.max(artH, iy - artTop) + BODY_LH * 0.8 + BODY_FS;
  gap(0.2);

  // Skills section
  cmdLine("which --all skills", 0.22);
  outLine([
    ["cyn", "  Python "], ["dim", "• "],
    ["cyn", "TypeScript "], ["dim", "• "],
    ["red", "Rust "], ["dim", "• "],
    ["ylw", "React "], ["dim", "• "],
    ["mag", "Tauri"],
  ]);
  outLine([
    ["grn", "  FastAPI "], ["dim", "• "],
    ["grn", "Flask "], ["dim", "• "],
    ["cyn", "PostgreSQL "], ["dim", "• "],
    ["cyn", "Docker "], ["dim", "• "],
    ["txt", "Linux "], ["dim", "• "],
    ["mag", "Git"],
  ]);
  gap();

  // Git statistics
  cmdLine("git stats", 0.16);
  outLine([
    ["ylw", "  ★ "], ["txt", `${fmt(data.stars)} stars`], ["dim", "    "],
    ["cyn", "⎇ "], ["txt", `${fmt(data.repos)} repos`], ["dim", "    "],
    ["grn", "✎ "], ["txt", `${fmt(data.commits)} commits (1y)`], ["dim", "    "],
    ["mag", "⚑ "], ["txt", `${fmt(data.followers)} followers`],
  ]);
  gap(0.35);

  // 30-day activity sparkline
  {
    const days = data.weeks.flatMap(w => w.contributionDays).slice(-30);
    const maxC = Math.max(1, ...days.map(d => d.contributionCount));
    const SP_W = 5, SP_G = 2, SP_H = 14;
    const spX = r1(PAD_X + 14 * CW);
    const base = y + 2;
    const bars = days.map((d, i) => {
      const h = d.contributionCount === 0 ? 1.5 : Math.max(2.5, (d.contributionCount / maxC) * SP_H);
      const fill = d.contributionCount === 0 ? "#21262d" : colors.grn;
      const op = d.contributionCount === 0 ? 1 : r2(0.45 + 0.55 * (d.contributionCount / maxC));
      return `<rect x="${r1(spX + i * (SP_W + SP_G))}" y="${r1(base - h)}" width="${SP_W}" height="${r1(h)}" rx="1" fill="${fill}" opacity="${op}"/>`;
    }).join("");
    elems.push(`<text xml:space="preserve" class="b out" x="${PAD_X}" y="${r1(y)}" style="animation-delay:${r2(t)}s"><tspan class="dim">  activity</tspan></text>`);
    elems.push(`<g class="out" style="animation-delay:${r2(t + 0.02)}s">${bars}</g>`);
    const spEnd = r1(spX + days.length * (SP_W + SP_G) + 6);
    elems.push(`<text class="b out dim" x="${spEnd}" y="${r1(y)}" style="animation-delay:${r2(t + 0.04)}s">30d</text>`);
    t += 0.06;
    y += BODY_LH;
  }
  gap(0.35);

  // Language distribution bars rendered as SVG rects for cross-platform consistency
  const BAR_W = 192;
  const barX = r1(PAD_X + 14 * CW);
  const pctX = r1(barX + BAR_W + 8);
  for (const l of data.langs) {
    const rawName = l.name.toLowerCase();
    const clamped = rawName.length > 11 ? `${rawName.slice(0, 10)}…` : rawName;
    const name = clamped.padEnd(12, " ");
    const fillW = Math.max(4, Math.round((l.pct / 100) * BAR_W));
    const pct = l.pct.toFixed(1).padStart(5, " ") + "%";
    const barY = r1(y - 9);
    const delay = r2(t);
    elems.push(
      `<g class="out" style="animation-delay:${delay}s">` +
      `<text xml:space="preserve" class="b dim" x="${PAD_X}" y="${r1(y)}">  ${esc(name)}</text>` +
      `<rect x="${barX}" y="${barY}" width="${BAR_W}" height="9" rx="2" fill="#21262d"/>` +
      `<rect x="${barX}" y="${barY}" width="${fillW}" height="9" rx="2" fill="${esc(l.color)}"/>` +
      `<text xml:space="preserve" class="b dim" x="${pctX}" y="${r1(y)}">${pct}</text>` +
      `</g>`
    );
    t += 0.03;
    y += BODY_LH;
  }
  gap();

  // Contribution graph (horizontally centered inside terminal frame)
  cmdLine("git log --graph --contributions", 0.28);
  outLine([["dim", "  last 12 months · "], ["grn", `${fmt(data.totalContrib)} contributions`]]);
  y += 4;

  const CELL = 10, GAP = 3, STEP = CELL + GAP;
  const calW = data.weeks.length * STEP - GAP;
  const calX = Math.round((W - calW) / 2);
  const calTop = y;

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let lastMonth = -1;
  data.weeks.forEach((w, wi) => {
    const d0 = w.contributionDays[0];
    if (!d0) return;
    const m = new Date(d0.date + "T00:00:00Z").getUTCMonth();
    if (m !== lastMonth) {
      if (wi * STEP < calW - 30) {
        elems.push(`<text class="cal-lbl out" x="${calX + wi * STEP}" y="${r1(calTop)}" style="animation-delay:${r2(t + wi * 0.004)}s">${monthNames[m]}</text>`);
      }
      lastMonth = m;
    }
  });
  y = calTop + 8;

  ["Mon", "Wed", "Fri"].forEach((lbl, i) => {
    elems.push(`<text class="cal-lbl out" x="${calX - 24}" y="${r1(y + (1 + i * 2) * STEP + CELL - 2)}" style="animation-delay:${r2(t)}s">${lbl}</text>`);
  });

  data.weeks.forEach((w, wi) => {
    const d = r2(t + 0.05 + wi * 0.005);
    const cells = w.contributionDays.map(day => {
      const dow = new Date(day.date + "T00:00:00Z").getUTCDay();
      return `<rect x="${calX + wi * STEP}" y="${r1(y + dow * STEP)}" width="${CELL}" height="${CELL}" rx="2" fill="${LEVEL_FILL[day.contributionLevel] || LEVEL_FILL.NONE}"/>`;
    }).join("");
    elems.push(`<g class="out" style="animation-delay:${d}s">${cells}</g>`);
  });
  t += 0.05 + data.weeks.length * 0.005 + 0.05;
  y += 7 * STEP + 6;

  elems.push(`<g class="out" style="animation-delay:${r2(t)}s">` +
    `<text class="cal-lbl" x="${calX + calW - 118}" y="${r1(y + 8)}">less</text>` +
    Object.values(LEVEL_FILL).map((c, i) =>
      `<rect x="${calX + calW - 88 + i * 13}" y="${r1(y)}" width="${CELL}" height="${CELL}" rx="2" fill="${c}"/>`).join("") +
    `<text class="cal-lbl" x="${calX + calW - 88 + 5 * 13 + 2}" y="${r1(y + 8)}">more</text></g>`);
  t += 0.04;
  y += STEP + BODY_LH * 0.8 + BODY_FS;

  // Featured projects
  const projects = selectProjects(data.pinned);
  const nameColW = Math.max(14, ...projects.map(p => p.name.length)) + 2;
  cmdLine("ls ./projects", 0.18);
  for (const p of projects) {
    outLine([
      ["cyn", `  ► ${p.name.padEnd(nameColW, " ")}`],
      ["dim", p.summary],
    ]);
  }
  gap();

  // Status / mission section
  cmdLine("cat mission.txt", 0.18);
  outLine([["txt", "  Building secure desktop applications, web apps & open-source tools..."]]);
  gap(0.4);

  // Blinking terminal cursor (active session)
  const curT = r2(t + 0.06);
  elems.push(`<text xml:space="preserve" class="b" x="${PAD_X}" y="${r1(y)}"><tspan class="tw pr" style="animation-delay:${curT}s">❯ </tspan><tspan class="grn cur" style="animation-delay:${curT}s">█</tspan></text>`);
  y += BODY_LH;

  const H = Math.ceil(y + 10) + BAR_H;

  // Tmux status bar (month granularity avoids redundant daily zero-diff commits)
  const barY = H - BAR_H;
  const monthTag = new Date().toISOString().slice(0, 7);
  const uptimeY = calcUptimeYears(data);
  const barEls = [
    `<rect x=".5" y="${barY}" width="${W - 1}" height="${BAR_H - 0.5}" rx="10" fill="${colors.header}"/>`,
    `<rect x=".5" y="${barY}" width="${W - 1}" height="${BAR_H / 2}" fill="${colors.header}"/>`,
    `<path d="M .5 ${barY} h ${W - 1}" stroke="${colors.border}" stroke-width="1"/>`,
    `<rect x="${PAD_X - 8}" y="${barY + 5.5}" width="46" height="15" rx="3" fill="${colors.grn}"/>`,
    `<text x="${PAD_X + 15}" y="${barY + 17}" text-anchor="middle" font-size="11" font-weight="bold" fill="${colors.bg}">rnr</text>`,
    `<text xml:space="preserve" x="${PAD_X + 46}" y="${barY + 17}" font-size="11" fill="${colors.grn}">0:profile*</text>`,
    `<text xml:space="preserve" x="${W - PAD_X + 8}" y="${barY + 17}" text-anchor="end" font-size="11"><tspan fill="#c9d1d9">RNR · ${monthTag} · </tspan><tspan fill="${colors.grn}">uptime ${uptimeY}y</tspan></text>`,
  ];

  // Window titlebar and chrome
  const chrome = [
    `<defs>
    <linearGradient id="logograd" gradientUnits="userSpaceOnUse" x1="${PAD_X}" y1="0" x2="${PAD_X + artW}" y2="0">
      <stop offset="0" stop-color="#58a6ff">
        <animate attributeName="stop-color" values="#58a6ff;#bc8cff;#3fb950;#58a6ff" dur="9s" repeatCount="indefinite"/>
      </stop>
      <stop offset=".5" stop-color="#bc8cff">
        <animate attributeName="stop-color" values="#bc8cff;#3fb950;#58a6ff;#bc8cff" dur="9s" repeatCount="indefinite"/>
      </stop>
      <stop offset="1" stop-color="#3fb950">
        <animate attributeName="stop-color" values="#3fb950;#58a6ff;#bc8cff;#3fb950" dur="9s" repeatCount="indefinite"/>
      </stop>
    </linearGradient>
  </defs>`,
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="${colors.bg}" stroke="${colors.border}"/>`,
    `<rect x=".5" y=".5" width="${W - 1}" height="${HEADER_H - 0.5}" rx="10" fill="${colors.header}"/>`,
    `<rect x=".5" y="${HEADER_H / 2}" width="${W - 1}" height="${HEADER_H / 2}" fill="${colors.header}"/>`,
    `<path d="M .5 ${HEADER_H} h ${W - 1}" stroke="${colors.border}" stroke-width="1"/>`,
    `<circle cx="22" cy="${HEADER_H / 2}" r="6" fill="#ff5f57"/>`,
    `<circle cx="42" cy="${HEADER_H / 2}" r="6" fill="#febc2e"/>`,
    `<circle cx="62" cy="${HEADER_H / 2}" r="6" fill="#28c840"/>`,
    `<text x="${W / 2}" y="${HEADER_H / 2 + 4}" text-anchor="middle" font-size="12" fill="#c9d1d9">rolan@rnr: ~/profile</text>`,
  ];

  // Render ASCII art using SVG rect elements
  const SHADE = { "█": 1, "▓": 0.78, "▒": 0.52, "░": 0.28 };
  const artX = PAD_X;
  const artEls = art.map((line, i) => {
    const d = r2(artStart + i * ART_STEP);
    const ly = artTop + i * ART_LH;
    const rects = [];
    let run = null;
    const flush = () => {
      if (!run) return;
      rects.push(`<rect x="${r1(artX + run.start * ART_CW)}" y="${r1(ly)}" width="${r2(run.len * ART_CW + 0.25)}" height="${r2(ART_LH + 0.25)}"${run.op < 1 ? ` opacity="${run.op}"` : ""}/>`);
      run = null;
    };
    [...line].forEach((ch, col) => {
      const op = SHADE[ch];
      if (op === undefined) { flush(); return; }
      if (run && run.op === op) { run.len++; return; }
      flush();
      run = { start: col, len: 1, op };
    });
    flush();
    return `<g class="art" fill="url(#logograd)" style="animation-delay:${d}s">${rects.join("")}</g>`;
  });

  // SVG stylesheet
  const style = `
  <style>
    text { font-family: 'Cascadia Code','JetBrains Mono','Fira Code',Consolas,'Courier New',monospace; }
    .art  { opacity: 0; animation: reveal .15s ease-out forwards; }
    .b    { font-size: ${BODY_FS}px; white-space: pre; }
    .cal-lbl { font-size: 9px; fill: ${colors.dim}; }
    .txt { fill: ${colors.txt}; } .dim { fill: ${colors.dim}; }
    .grn { fill: ${colors.grn}; } .ylw { fill: ${colors.ylw}; }
    .cyn { fill: ${colors.cyn}; } .mag { fill: ${colors.mag}; }
    .red { fill: ${colors.red}; }
    .pr  { fill: ${colors.prompt}; font-weight: bold; }
    .pulse { animation: pulse 2.2s ease-in-out infinite; }
    .cur   { opacity: 0; animation: blink 1.1s step-end infinite; }
    @keyframes pulse  { 0%,100% { opacity: 1; } 50% { opacity: 0.25; } }
    .out { opacity: 0; animation: reveal .2s ease-out forwards; }
    .tw  { opacity: 0; animation: show 0s forwards; }
    @keyframes reveal { to { opacity: 1; } }
    @keyframes show   { to { opacity: 1; } }
    @keyframes blink  { 0%,49% { opacity: 1; } 50%,100% { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) {
      .art, .out, .tw, .pulse, .cur { animation: none !important; opacity: 1 !important; }
      .tw-cur { display: none; }
    }
  </style>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Rolan Lobo — RNR terminal profile">
  <title>Rolan Lobo (RNR) — Terminal Profile</title>
  <desc>Full-Stack, Systems &amp; Security Developer. Live GitHub stats, language distribution, 12-month contribution calendar, and featured projects.</desc>
${style}
${chrome.join("\n")}
${artEls.join("\n")}
${elems.join("\n")}
${barEls.join("\n")}
</svg>`;

  return { svg, width: W, height: H };
}

async function main() {
  let data;
  try {
    if (!TOKEN) throw new Error("no token");
    data = await fetchGitHub();
    console.log(`fetched live data for ${LOGIN}`);
  } catch (e) {
    if (process.env.CI) {
      console.error(`refusing to use sample data in CI: ${e.message}`);
      process.exit(1);
    }
    data = sampleData();
    console.log(`using sample data (${e.message})`);
  }

  const { svg, width, height } = buildSvg(data);
  fs.writeFileSync(OUT_FILE, svg, "utf8");
  console.log(`written ${OUT_FILE} (${(svg.length / 1024).toFixed(1)} KB, ${width}x${height})`);
}

if (require.main === module) {
  main();
}

module.exports = { buildSvg, sampleData, fetchGitHub, calcUptimeYears, selectProjects };
