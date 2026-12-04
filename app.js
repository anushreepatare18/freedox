/* Freedox Frontend Controller
 * Connects to C HTTP Server (/api/*) when served by server.exe,
 * and seamlessly falls back to local Stack DFS engine if opened via file://.
 */

const WALL_TOP = 1;
const WALL_RIGHT = 2;
const WALL_BOTTOM = 4;
const WALL_LEFT = 8;

const DR = [-1, 0, 1, 0];
const DC = [0, 1, 0, -1];
const DIR_WALL = [WALL_TOP, WALL_RIGHT, WALL_BOTTOM, WALL_LEFT];
const OPP_WALL = [WALL_BOTTOM, WALL_LEFT, WALL_TOP, WALL_RIGHT];

let useCBackend = true;
let state = null;
let autoTimer = null;
let editMode = null; // null | 'wall' | 'start' | 'exit'
let modalShownForFinish = false;

// --- Local JS Fallback Engine (mirrors stack.c / maze.c) ---
const LocalEngine = {
  size: 5,
  walls: [],
  visited: [],
  popped: [],
  start: [4, 0],
  exit: [0, 4],
  spider: [4, 0],
  stack: [],
  moves: 0,
  deadEnds: 0,
  initialized: false,
  finished: false,
  solved: false,
  lastStatus: 0,
  lastMessage: "Ready! Click Step or Auto Play.",

  createEmpty(sz, allWalled) {
    this.size = sz;
    this.walls = Array.from({ length: sz }, (_, r) =>
      Array.from({ length: sz }, (_, c) => {
        if (allWalled) return 15;
        let w = 0;
        if (r === 0) w |= WALL_TOP;
        if (r === sz - 1) w |= WALL_BOTTOM;
        if (c === 0) w |= WALL_LEFT;
        if (c === sz - 1) w |= WALL_RIGHT;
        return w;
      })
    );
    this.start = [sz - 1, 0];
    this.exit = [0, sz - 1];
    this.resetRun();
  },

  setWall(r, c, wallDir, present) {
    const idx = DIR_WALL.indexOf(wallDir);
    if (idx < 0) return;
    const nr = r + DR[idx], nc = c + DC[idx];
    if (nr < 0 || nr >= this.size || nc < 0 || nc >= this.size) return;
    if (present) {
      this.walls[r][c] |= wallDir;
      this.walls[nr][nc] |= OPP_WALL[idx];
    } else {
      this.walls[r][c] &= ~wallDir;
      this.walls[nr][nc] &= ~OPP_WALL[idx];
    }
  },

  generate(sz) {
    this.createEmpty(sz, true);
    const vis = Array.from({ length: sz }, () => Array(sz).fill(false));
    const stk = [[...this.start]];
    vis[this.start[0]][this.start[1]] = true;
    while (stk.length > 0) {
      const [r, c] = stk[stk.length - 1];
      const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
      let moved = false;
      for (const d of dirs) {
        const nr = r + DR[d], nc = c + DC[d];
        if (nr >= 0 && nr < sz && nc >= 0 && nc < sz && !vis[nr][nc]) {
          this.setWall(r, c, DIR_WALL[d], false);
          vis[nr][nc] = true;
          stk.push([nr, nc]);
          moved = true;
          break;
        }
      }
      if (!moved) stk.pop();
    }
    this.resetRun();
    this.lastMessage = `Generated ${sz}x${sz} maze`;
  },

  loadPreset() {
    this.createEmpty(5, true);
    const passages = [
      [4,0,3,0],[3,0,2,0],[2,0,1,0],[1,0,0,0],
      [0,0,0,1],[0,1,0,2],[0,2,1,2],
      [1,2,1,3],
      [1,2,2,2],[2,2,2,1],[2,1,1,1],
      [2,2,3,2],[3,2,3,3],[3,3,2,3],[2,3,2,4],[2,4,1,4],[1,4,0,4]
    ];
    for (const [r1, c1, r2, c2] of passages) {
      for (let d = 0; d < 4; d++) {
        if (r1 + DR[d] === r2 && c1 + DC[d] === c2) this.setWall(r1, c1, DIR_WALL[d], false);
      }
    }
    this.start = [4, 0];
    this.exit = [0, 4];
    this.resetRun();
    this.lastMessage = "Loaded Classic 5x5 Freedox Maze";
  },

  resetRun() {
    this.visited = Array.from({ length: this.size }, () => Array(this.size).fill(false));
    this.popped = Array.from({ length: this.size }, () => Array(this.size).fill(false));
    this.spider = [...this.start];
    this.stack = [];
    this.moves = 0;
    this.deadEnds = 0;
    this.initialized = false;
    this.finished = false;
    this.solved = false;
    this.lastStatus = 0;
    this.lastMessage = "Ready! Click Step or Auto Play.";
  },

  step() {
    if (!this.initialized) {
      this.resetRun();
      this.initialized = true;
      this.visited[this.start[0]][this.start[1]] = true;
      this.stack.push([...this.start]);
      this.lastStatus = 1;
      this.lastMessage = `PUSH A (${this.start[0]},${this.start[1]}): Spider entered start`;
      return this.snapshot();
    }
    if (this.finished) return this.snapshot();
    if (this.stack.length === 0) {
      this.finished = true;
      this.lastStatus = 4;
      this.lastMessage = "Stack empty: No path found!";
      return this.snapshot();
    }
    const [r, c] = this.stack[this.stack.length - 1];
    if (r === this.exit[0] && c === this.exit[1]) {
      this.finished = true;
      this.solved = true;
      this.lastStatus = 3;
      this.lastMessage = `FREEDOX! Spider reached B (${r},${c})!`;
      return this.snapshot();
    }
    for (let d = 0; d < 4; d++) {
      if ((this.walls[r][c] & DIR_WALL[d]) === 0) {
        const nr = r + DR[d], nc = c + DC[d];
        if (nr >= 0 && nr < this.size && nc >= 0 && nc < this.size && !this.visited[nr][nc]) {
          this.visited[nr][nc] = true;
          this.stack.push([nr, nc]);
          this.spider = [nr, nc];
          this.moves++;
          if (nr === this.exit[0] && nc === this.exit[1]) {
            this.finished = true;
            this.solved = true;
            this.lastStatus = 3;
            this.lastMessage = `PUSH (${nr},${nc}) -> Reached Exit B! Spider is FREE!`;
          } else {
            this.lastStatus = 1;
            this.lastMessage = `PUSH (${nr},${nc}): Moving forward`;
          }
          return this.snapshot();
        }
      }
    }
    const popped = this.stack.pop();
    this.popped[popped[0]][popped[1]] = true;
    this.deadEnds++;
    this.moves++;
    if (this.stack.length > 0) {
      this.spider = [...this.stack[this.stack.length - 1]];
      this.lastStatus = 2;
      this.lastMessage = `POP (${popped[0]},${popped[1]}): dead end -> Backtrack to (${this.spider[0]},${this.spider[1]})`;
    } else {
      this.finished = true;
      this.lastStatus = 4;
      this.lastMessage = `POP (${popped[0]},${popped[1]}): dead end -> No path!`;
    }
    return this.snapshot();
  },

  popManual() {
    if (this.stack.length === 0) {
      this.lastStatus = 4;
      this.lastMessage = "POP failed: Stack is empty!";
      return this.snapshot();
    }
    const popped = this.stack.pop();
    this.popped[popped[0]][popped[1]] = true;
    this.deadEnds++;
    this.moves++;
    this.finished = false;
    this.solved = false;
    if (this.stack.length > 0) {
      this.spider = [...this.stack[this.stack.length - 1]];
      this.lastStatus = 2;
      this.lastMessage = `POP (${popped[0]},${popped[1]}): dead end -> Backtrack to (${this.spider[0]},${this.spider[1]})`;
    } else {
      this.initialized = false;
      this.spider = [...this.start];
      this.lastStatus = 2;
      this.lastMessage = `POP (${popped[0]},${popped[1]}): Stack is now empty`;
    }
    return this.snapshot();
  },

  snapshot() {
    return {
      size: this.size,
      start: this.start,
      exit: this.exit,
      spider: this.spider,
      moves: this.moves,
      deadEnds: this.deadEnds,
      initialized: this.initialized,
      finished: this.finished,
      solved: this.solved,
      lastStatus: this.lastStatus,
      lastMessage: this.lastMessage,
      walls: this.walls,
      visited: this.visited,
      popped: this.popped,
      stack: this.stack
    };
  }
};

// --- API Wrapper ---
async function apiCall(endpoint) {
  if (useCBackend && location.protocol !== "file:") {
    try {
      const res = await fetch(endpoint, { method: endpoint === "/api/state" ? "GET" : "POST" });
      if (res.ok) {
        state = await res.json();
        updateEngineBadge(true);
        return state;
      }
    } catch (_) {
      useCBackend = false;
    }
  }
  useCBackend = false;
  updateEngineBadge(false);

  // Local fallback routing
  const [path, qs] = endpoint.split("?");
  const params = new URLSearchParams(qs || "");
  if (path === "/api/generate") LocalEngine.generate(parseInt(params.get("size") || "6", 10));
  else if (path === "/api/preset") LocalEngine.loadPreset();
  else if (path === "/api/step") LocalEngine.step();
  else if (path === "/api/pop") LocalEngine.popManual();
  else if (path === "/api/reset") LocalEngine.resetRun();
  else if (path === "/api/wall") {
    const r = +params.get("r"), c = +params.get("c"), dir = +params.get("dir");
    const cur = (LocalEngine.walls[r][c] & dir) !== 0;
    LocalEngine.setWall(r, c, dir, !cur);
    LocalEngine.resetRun();
  } else if (path === "/api/start") {
    const r = +params.get("r"), c = +params.get("c");
    if (r !== LocalEngine.exit[0] || c !== LocalEngine.exit[1]) {
      LocalEngine.start = [r, c];
      LocalEngine.resetRun();
    }
  } else if (path === "/api/exit") {
    const r = +params.get("r"), c = +params.get("c");
    if (r !== LocalEngine.start[0] || c !== LocalEngine.start[1]) {
      LocalEngine.exit = [r, c];
      LocalEngine.resetRun();
    }
  } else if (path === "/api/clearwalls") {
    LocalEngine.createEmpty(LocalEngine.size, false);
  }
  state = LocalEngine.snapshot();
  return state;
}

function updateEngineBadge(isC) {
  const badge = document.getElementById("engineBadge");
  const text = document.getElementById("engineText");
  if (isC) {
    badge.classList.remove("js-mode");
    text.textContent = "C Stack Engine";
  } else {
    badge.classList.add("js-mode");
    text.textContent = "Browser Mode";
  }
}

// --- Rendering ---
function renderAll() {
  if (!state) return;
  renderMazeSVG();
  renderStackPanel();
  renderStats();

  if (state.finished && !modalShownForFinish) {
    modalShownForFinish = true;
    stopAutoPlay();
    setTimeout(showResultModal, 350);
  }
}

function renderMazeSVG() {
  const svg = document.getElementById("mazeSvg");
  const N = state.size;
  const pad = 20;
  const board = 500 - pad * 2;
  const cell = board / N;

  let html = "";

  // 1. Cell backgrounds (popped dead ends in red, visited in subtle tint)
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = pad + c * cell;
      const y = pad + r * cell;
      if (state.popped[r][c]) {
        html += `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="8" fill="#fecaca" />`;
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        const s = cell * 0.22;
        html += `<g stroke="#ef4444" stroke-width="${Math.max(3, cell * 0.08)}" stroke-linecap="round">
          <line x1="${cx - s}" y1="${cy - s}" x2="${cx + s}" y2="${cy + s}" />
          <line x1="${cx + s}" y1="${cy - s}" x2="${cx - s}" y2="${cy + s}" />
        </g>`;
        if (cell >= 45) {
          html += `<text x="${cx}" y="${y + cell - 6}" text-anchor="middle" font-size="${Math.max(8, cell * 0.14)}" font-weight="700" fill="#dc2626">POPPED</text>`;
        }
      } else if (state.visited[r][c]) {
        html += `<rect x="${x + 2}" y="${y + 2}" width="${cell - 4}" height="${cell - 4}" rx="8" fill="#fef08a" opacity="0.45" />`;
      }

      // Clickable cell overlay for CRUD modes
      if (editMode === "start" || editMode === "exit") {
        html += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="transparent" style="cursor:pointer" onclick="onCellClick(${r},${c})" />`;
      }
    }
  }

  // 2. Dashed orange path connecting stack cells
  if (state.stack.length > 1) {
    const pts = state.stack.map(([r, c]) => `${pad + c * cell + cell / 2},${pad + r * cell + cell / 2}`).join(" ");
    html += `<polyline points="${pts}" fill="none" stroke="#ff7a1a" stroke-width="${Math.max(4, cell * 0.1)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="10 8" />`;
  }

  // 3. Maze Walls
  const wallStroke = Math.max(4, Math.min(8, cell * 0.11));
  html += `<g stroke="#6a320c" stroke-width="${wallStroke}" stroke-linecap="round">`;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = pad + c * cell;
      const y = pad + r * cell;
      const w = state.walls[r][c];
      if (w & WALL_TOP)    html += `<line x1="${x}" y1="${y}" x2="${x + cell}" y2="${y}" />`;
      if (w & WALL_LEFT)   html += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + cell}" />`;
      if (r === N - 1 && (w & WALL_BOTTOM)) html += `<line x1="${x}" y1="${y + cell}" x2="${x + cell}" y2="${y + cell}" />`;
      if (c === N - 1 && (w & WALL_RIGHT))  html += `<line x1="${x + cell}" y1="${y}" x2="${x + cell}" y2="${y + cell}" />`;
    }
  }
  html += `</g>`;

  // Wall Edit Hitboxes
  if (editMode === "wall") {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const x = pad + c * cell;
        const y = pad + r * cell;
        if (r > 0) html += `<line x1="${x + 6}" y1="${y}" x2="${x + cell - 6}" y2="${y}" stroke="rgba(56,189,248,0.45)" stroke-width="10" style="cursor:pointer" onclick="onWallClick(${r},${c},${WALL_TOP})" />`;
        if (c > 0) html += `<line x1="${x}" y1="${y + 6}" x2="${x}" y2="${y + cell - 6}" stroke="rgba(56,189,248,0.45)" stroke-width="10" style="cursor:pointer" onclick="onWallClick(${r},${c},${WALL_LEFT})" />`;
      }
    }
  }

  // 4. Start A & Exit B Markers
  const [ar, ac] = state.start;
  const ax = pad + ac * cell + cell / 2;
  const ay = pad + ar * cell + cell / 2;
  const rad = Math.min(18, cell * 0.3);
  html += `<g>
    <circle cx="${ax}" cy="${ay}" r="${rad}" fill="#ef4444" stroke="#18203c" stroke-width="3" />
    <text x="${ax}" y="${ay + rad * 0.36}" text-anchor="middle" font-size="${rad * 1.15}" font-weight="700" fill="#fff">A</text>
  </g>`;

  const [br, bc] = state.exit;
  const bx = pad + bc * cell + cell / 2;
  const by = pad + br * cell + cell / 2;
  html += `<g>
    <circle cx="${bx}" cy="${by}" r="${rad}" fill="#22c55e" stroke="#18203c" stroke-width="3" />
    <text x="${bx}" y="${by + rad * 0.36}" text-anchor="middle" font-size="${rad * 1.15}" font-weight="700" fill="#fff">B</text>
    <text x="${bx + rad * 0.9}" y="${by - rad * 0.65}" font-size="${rad * 0.95}">⭐</text>
  </g>`;

  // 5. Animated Spider
  const [sr, sc] = state.spider;
  const sx = pad + sc * cell + cell / 2;
  const sy = pad + sr * cell + cell / 2;
  const spScale = Math.min(1, (cell * 0.72) / 56);
  html += `<g transform="translate(${sx}, ${sy}) scale(${spScale})">
    <g stroke="#18203c" stroke-width="3.5" stroke-linecap="round" fill="none">
      <path d="M-12 -6 C-22 -14, -26 -16, -28 -22" />
      <path d="M-14 0 C-24 -2, -28 -2, -32 -8" />
      <path d="M-13 6 C-24 10, -28 14, -30 22" />
      <path d="M-9 11 C-18 20, -20 24, -22 30" />
      <path d="M12 -6 C22 -14, 26 -16, 28 -22" />
      <path d="M14 0 C24 -2, 28 -2, 32 -8" />
      <path d="M13 6 C24 10, 28 14, 30 22" />
      <path d="M9 11 C18 20, 20 24, 22 30" />
    </g>
    <circle cx="0" cy="4" r="14" fill="#18203c" />
    <circle cx="0" cy="-9" r="10" fill="#252f56" stroke="#18203c" stroke-width="2.5" />
    <circle cx="-4" cy="-11" r="3.2" fill="#fff" />
    <circle cx="4" cy="-11" r="3.2" fill="#fff" />
    <circle cx="-3.5" cy="-11" r="1.5" fill="#18203c" />
    <circle cx="4.5" cy="-11" r="1.5" fill="#18203c" />
  </g>`;

  svg.innerHTML = html;
}

function renderStackPanel() {
  const banner = document.getElementById("opBanner");
  banner.textContent = state.lastMessage || "Ready";
  banner.className = "op-banner " + (
    state.lastStatus === 3 ? "solved" :
    state.lastStatus === 2 || state.lastStatus === 4 ? "pop" :
    state.lastStatus === 1 ? "push" : "neutral"
  );

  const list = document.getElementById("stackList");
  if (!state.stack || state.stack.length === 0) {
    list.innerHTML = `<div class="stack-empty">Stack is empty<br/><small>Press Step or PUSH to start at A</small></div>`;
    return;
  }

  list.innerHTML = state.stack.map(([r, c], idx) => {
    const isTop = idx === state.stack.length - 1;
    const isStart = idx === 0;
    const label = isStart ? `A (${r},${c})` : `(${r},${c})`;
    return `<div class="stack-slot ${isTop ? "is-top" : ""} ${isStart ? "is-start" : ""}">${label}</div>`;
  }).join("");
}

function renderStats() {
  document.getElementById("statMoves").textContent = state.moves;
  document.getElementById("statDeadEnds").textContent = state.deadEnds;
  document.getElementById("statStackSize").textContent = state.stack.length;
}

function showResultModal() {
  const modal = document.getElementById("resultModal");
  document.getElementById("modalEmoji").textContent = state.solved ? "🎉🕷️" : "🕸️😢";
  document.getElementById("modalTitle").textContent = state.solved ? "Spider is Free!" : "No Path Found";
  document.getElementById("modalSubtitle").textContent = state.solved
    ? "The spider escaped from A to B using Stack DFS & Backtracking."
    : "All reachable paths were dead ends. Try opening a wall!";
  document.getElementById("mMoves").textContent = state.moves;
  document.getElementById("mDeadEnds").textContent = state.deadEnds;
  document.getElementById("mPathLen").textContent = state.stack.length;
  document.getElementById("mFinalPath").textContent = state.stack.length
    ? state.stack.map(([r, c]) => `(${r},${c})`).join(" → ")
    : "None";
  modal.classList.remove("hidden");
}

// --- Playback & Controls ---
function stopAutoPlay() {
  if (autoTimer) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
  const btn = document.getElementById("btnPlayPause");
  btn.textContent = "▶ Auto Play";
  btn.classList.remove("paused");
}

function startAutoPlay() {
  if (state && state.finished) return;
  stopAutoPlay();
  const speed = parseInt(document.getElementById("speedSlider").value, 10);
  const btn = document.getElementById("btnPlayPause");
  btn.textContent = "⏸ Pause";
  btn.classList.add("paused");
  autoTimer = setInterval(async () => {
    await apiCall("/api/step");
    renderAll();
    if (state.finished) stopAutoPlay();
  }, speed);
}

function setEditMode(mode) {
  editMode = editMode === mode ? null : mode;
  document.getElementById("btnEditWalls").classList.toggle("active", editMode === "wall");
  document.getElementById("btnSetA").classList.toggle("active", editMode === "start");
  document.getElementById("btnSetB").classList.toggle("active", editMode === "exit");
  renderMazeSVG();
}

window.onWallClick = async (r, c, dir) => {
  stopAutoPlay();
  modalShownForFinish = false;
  await apiCall(`/api/wall?r=${r}&c=${c}&dir=${dir}`);
  renderAll();
};

window.onCellClick = async (r, c) => {
  stopAutoPlay();
  modalShownForFinish = false;
  if (editMode === "start") await apiCall(`/api/start?r=${r}&c=${c}`);
  if (editMode === "exit") await apiCall(`/api/exit?r=${r}&c=${c}`);
  renderAll();
};

function showGameScreen() {
  document.getElementById("homeScreen").classList.add("hidden");
  document.getElementById("gameScreen").classList.remove("hidden");
}

function showHomeScreen() {
  stopAutoPlay();
  document.getElementById("gameScreen").classList.add("hidden");
  document.getElementById("homeScreen").classList.remove("hidden");
}

// --- Event Wiring ---
document.getElementById("btnHome").addEventListener("click", showHomeScreen);

document.querySelectorAll(".mode-card").forEach(card => {
  card.addEventListener("click", async () => {
    stopAutoPlay();
    modalShownForFinish = false;
    if (card.dataset.preset) {
      await apiCall(`/api/preset?id=${card.dataset.preset}`);
      document.getElementById("sizeSelect").value = "5";
    } else if (card.dataset.size) {
      const sz = card.dataset.size;
      await apiCall(`/api/generate?size=${sz}`);
      document.getElementById("sizeSelect").value = sz;
    }
    showGameScreen();
    renderAll();
  });
});

document.getElementById("btnNewMaze").addEventListener("click", async () => {
  stopAutoPlay();
  modalShownForFinish = false;
  const sz = document.getElementById("sizeSelect").value;
  await apiCall(`/api/generate?size=${sz}`);
  renderAll();
});

document.getElementById("btnClassic").addEventListener("click", async () => {
  stopAutoPlay();
  modalShownForFinish = false;
  await apiCall("/api/preset?id=1");
  document.getElementById("sizeSelect").value = "5";
  renderAll();
});

document.getElementById("btnEditWalls").addEventListener("click", () => setEditMode("wall"));
document.getElementById("btnSetA").addEventListener("click", () => setEditMode("start"));
document.getElementById("btnSetB").addEventListener("click", () => setEditMode("exit"));

document.getElementById("btnClearWalls").addEventListener("click", async () => {
  stopAutoPlay();
  modalShownForFinish = false;
  await apiCall("/api/clearwalls");
  renderAll();
});

document.getElementById("btnStep").addEventListener("click", async () => {
  stopAutoPlay();
  await apiCall("/api/step");
  renderAll();
});

document.getElementById("btnVisualPush").addEventListener("click", async () => {
  stopAutoPlay();
  await apiCall("/api/step");
  renderAll();
});

document.getElementById("btnReset").addEventListener("click", async () => {
  stopAutoPlay();
  modalShownForFinish = false;
  await apiCall("/api/reset");
  renderAll();
});

document.getElementById("btnVisualPop").addEventListener("click", async () => {
  stopAutoPlay();
  modalShownForFinish = false;
  await apiCall("/api/pop");
  renderAll();
});

document.getElementById("btnPlayPause").addEventListener("click", () => {
  if (autoTimer) stopAutoPlay();
  else startAutoPlay();
});

document.getElementById("speedSlider").addEventListener("input", () => {
  if (autoTimer) startAutoPlay();
});

document.getElementById("btnModalClose").addEventListener("click", () => {
  document.getElementById("resultModal").classList.add("hidden");
});

document.getElementById("btnModalReplay").addEventListener("click", async () => {
  document.getElementById("resultModal").classList.add("hidden");
  modalShownForFinish = false;
  await apiCall("/api/reset");
  renderAll();
  startAutoPlay();
});

document.getElementById("btnModalNew").addEventListener("click", async () => {
  document.getElementById("resultModal").classList.add("hidden");
  modalShownForFinish = false;
  const sz = document.getElementById("sizeSelect").value;
  await apiCall(`/api/generate?size=${sz}`);
  renderAll();
});

// Init
LocalEngine.loadPreset();
apiCall("/api/state").then(() => renderAll());
