/**
 * app.js
 * Interactive UI controller for FREEDOX (Free the Spider).
 * Connects LinkedStack + MazeManager (CRUD) + FreedoxSolver to the DOM.
 */

(function () {
  'use strict';

  const { MazeManager, FreedoxSolver, generateRandomMaze } = window.FreedoxMaze;

  const manager = new MazeManager(window.localStorage);

  // App state
  let currentMaze = manager.getMaze('preset_classic');
  let solver = new FreedoxSolver(currentMaze);
  let gameMode = 'auto'; // 'auto' | 'manual' | 'edit'
  let editTool = 'wall'; // 'wall' | 'start' | 'exit'
  let autoTimer = null;
  let speedMs = 380;

  // DOM Elements
  const homeScreen = document.getElementById('home-screen');
  const gameScreen = document.getElementById('game-screen');
  const mazeListEl = document.getElementById('maze-list');
  const createForm = document.getElementById('create-maze-form');
  const newMazeName = document.getElementById('new-maze-name');
  const newMazeSize = document.getElementById('new-maze-size');
  const newMazeType = document.getElementById('new-maze-type');
  const crudFeedback = document.getElementById('crud-feedback');

  const currentMazeNameEl = document.getElementById('current-maze-name');
  const mazeGridEl = document.getElementById('maze-grid');
  const pathSvgEl = document.getElementById('path-svg');
  const spiderEl = document.getElementById('spider-actor');
  const editToolbar = document.getElementById('edit-toolbar');

  const statusBanner = document.getElementById('stack-status-banner');
  const stackItemsEl = document.getElementById('stack-items');
  const stackEmptyMsg = document.getElementById('stack-empty-msg');
  const btnPush = document.getElementById('btn-push');
  const btnPop = document.getElementById('btn-pop');
  const btnAutoplay = document.getElementById('btn-autoplay');
  const speedSlider = document.getElementById('speed-slider');

  const statMoves = document.getElementById('stat-moves');
  const statPopped = document.getElementById('stat-popped');
  const statSize = document.getElementById('stat-size');
  const logEl = document.getElementById('operation-log');

  const winModal = document.getElementById('win-modal');
  const winMoves = document.getElementById('win-moves');
  const winPopped = document.getElementById('win-popped');
  const winPathLen = document.getElementById('win-path-len');
  const winPathText = document.getElementById('win-path-text');

  // ==================== NAVIGATION ====================
  function showScreen(screenName) {
    stopAutoplay();
    winModal.classList.add('hidden');
    if (screenName === 'home') {
      homeScreen.classList.add('active');
      gameScreen.classList.remove('active');
      renderMazeList();
    } else {
      homeScreen.classList.remove('active');
      gameScreen.classList.add('active');
      renderAll();
    }
  }

  function loadMazeIntoGame(maze, initialMode = 'auto') {
    stopAutoplay();
    currentMaze = maze.clone();
    solver = new FreedoxSolver(currentMaze);
    setMode(initialMode);
    showScreen('game');
  }

  // ==================== HOME SCREEN CRUD ====================
  function setCrudFeedback(msg, isError = false) {
    crudFeedback.textContent = msg;
    crudFeedback.style.color = isError ? 'var(--red)' : 'var(--green-dark)';
  }

  function renderMazeList() {
    const mazes = manager.listMazes();
    mazeListEl.innerHTML = '';

    for (const m of mazes) {
      const row = document.createElement('div');
      row.className = 'maze-item';

      const info = document.createElement('div');
      info.className = 'maze-item-info';

      const title = document.createElement('div');
      title.className = 'maze-item-title';
      title.innerHTML = `
        <span>${escapeHtml(m.name)}</span>
        <span class="${m.isPreset ? 'tag-preset' : 'tag-custom'}">
          ${m.isPreset ? 'PRESET' : 'CUSTOM'}
        </span>
      `;

      const meta = document.createElement('div');
      meta.className = 'maze-item-meta';
      meta.textContent = `${m.size}×${m.size} | A(${m.start.x},${m.start.y}) → B(${m.exit.x},${m.exit.y})`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'maze-item-actions';

      const playBtn = document.createElement('button');
      playBtn.className = 'btn btn-sm btn-green';
      playBtn.textContent = '▶ Play';
      playBtn.addEventListener('click', () => loadMazeIntoGame(m, 'auto'));

      const editBtn = document.createElement('button');
      editBtn.className = 'btn btn-sm btn-secondary';
      editBtn.textContent = '✎ Edit';
      editBtn.addEventListener('click', () => loadMazeIntoGame(m, 'edit'));

      actions.appendChild(playBtn);
      actions.appendChild(editBtn);

      if (!m.isPreset) {
        const delBtn = document.createElement('button');
        delBtn.className = 'btn btn-sm btn-red';
        delBtn.textContent = '🗑';
        delBtn.title = 'Delete maze';
        delBtn.addEventListener('click', () => {
          const res = manager.deleteMaze(m.id);
          setCrudFeedback(res.message, !res.ok);
          renderMazeList();
        });
        actions.appendChild(delBtn);
      }

      row.appendChild(info);
      row.appendChild(actions);
      mazeListEl.appendChild(row);
    }
  }

  createForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = newMazeName.value.trim();
    const size = Number(newMazeSize.value);
    const randomized = newMazeType.value === 'random';

    const created = manager.createMaze({ name, size, randomized });
    newMazeName.value = '';
    setCrudFeedback(`Created "${created.name}" (${created.size}×${created.size}).`);
    renderMazeList();
  });

  document.getElementById('btn-quick-play').addEventListener('click', () => {
    const classic = manager.getMaze('preset_classic');
    loadMazeIntoGame(classic, 'auto');
  });

  document.getElementById('btn-quick-random').addEventListener('click', () => {
    const rnd = generateRandomMaze(6, 'Quick Random (6×6)');
    loadMazeIntoGame(rnd, 'auto');
  });

  // ==================== GAME MODE & CONTROLS ====================
  function setMode(mode) {
    gameMode = mode;
    stopAutoplay();

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    editToolbar.classList.toggle('hidden', mode !== 'edit');
    mazeGridEl.classList.toggle('edit-walls', mode === 'edit' && editTool === 'wall');

    if (mode === 'edit') {
      solver = new FreedoxSolver(currentMaze);
      btnAutoplay.disabled = true;
    } else {
      btnAutoplay.disabled = false;
    }
    renderAll();
  }

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  document.querySelectorAll('.edit-tool').forEach((btn) => {
    btn.addEventListener('click', () => {
      editTool = btn.dataset.tool;
      document.querySelectorAll('.edit-tool').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      mazeGridEl.classList.toggle('edit-walls', gameMode === 'edit' && editTool === 'wall');
    });
  });

  document.getElementById('btn-clear-walls').addEventListener('click', () => {
    currentMaze.clearInnerWalls();
    solver = new FreedoxSolver(currentMaze);
    renderAll();
  });

  document.getElementById('btn-save-maze').addEventListener('click', () => {
    const saved = manager.updateMaze(currentMaze.id, currentMaze);
    if (saved) {
      currentMaze = saved;
      solver = new FreedoxSolver(currentMaze);
      statusBanner.className = 'status-banner push';
      statusBanner.textContent = `SAVED "${saved.name}"`;
      renderAll();
    }
  });

  document.getElementById('btn-home').addEventListener('click', () => showScreen('home'));

  document.getElementById('btn-reset').addEventListener('click', () => {
    stopAutoplay();
    winModal.classList.add('hidden');
    solver = new FreedoxSolver(currentMaze);
    renderAll();
  });

  document.getElementById('btn-new-random').addEventListener('click', () => {
    const rnd = generateRandomMaze(currentMaze.size, `Random (${currentMaze.size}×${currentMaze.size})`);
    loadMazeIntoGame(rnd, gameMode === 'edit' ? 'auto' : gameMode);
  });

  // ==================== STACK STEP / PLAYBACK ====================
  function stopAutoplay() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    btnAutoplay.textContent = '▶ Auto-Solve (DFS)';
    spiderEl.classList.remove('walking');
  }

  function startAutoplay() {
    if (gameMode === 'edit') return;
    if (solver.status === 'won' || solver.status === 'stuck') {
      solver = new FreedoxSolver(currentMaze);
      renderAll();
    }
    spiderEl.classList.add('walking');
    btnAutoplay.textContent = '⏸ Pause';

    autoTimer = setInterval(() => {
      const state = solver.step();
      renderAll();
      if (state.status === 'won' || state.status === 'stuck') {
        stopAutoplay();
        if (state.status === 'won') {
          showWinModal(state);
        }
      }
    }, speedMs);
  }

  btnAutoplay.addEventListener('click', () => {
    if (autoTimer) {
      stopAutoplay();
    } else {
      startAutoplay();
    }
  });

  speedSlider.addEventListener('input', (e) => {
    // Invert so right = faster
    const val = Number(e.target.value);
    speedMs = 980 - val;
    if (autoTimer) {
      stopAutoplay();
      startAutoplay();
    }
  });

  btnPush.addEventListener('click', () => {
    if (gameMode === 'edit') return;
    stopAutoplay();
    const state = solver.getState();

    if (gameMode === 'manual') {
      if (state.validMoves.length === 0) {
        statusBanner.className = 'status-banner pop';
        statusBanner.textContent = 'Dead end! Click POP to backtrack.';
        return;
      }
      const next = state.validMoves[0];
      solver.pushManual(next.x, next.y);
    } else {
      solver.step();
    }

    const updated = solver.getState();
    renderAll();
    if (updated.status === 'won') showWinModal(updated);
  });

  btnPop.addEventListener('click', () => {
    if (gameMode === 'edit') return;
    stopAutoplay();
    const res = solver.popManual();
    if (!res.ok) {
      statusBanner.className = 'status-banner pop';
      statusBanner.textContent = res.message;
      return;
    }
    renderAll();
  });

  // ==================== RENDERING ====================
  function renderAll() {
    const state = solver.getState();
    currentMazeNameEl.textContent = currentMaze.name;

    renderGrid(state);
    renderPathSvg(state);
    renderSpider(state);
    renderStackPanel(state);
  }

  function renderGrid(state) {
    const size = solver.maze.size;
    mazeGridEl.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    mazeGridEl.style.gridTemplateRows = `repeat(${size}, 1fr)`;
    mazeGridEl.innerHTML = '';

    const validSet = new Set(state.validMoves.map((m) => `${m.x},${m.y}`));
    const stackSet = new Set(state.stackBottomToTop.map((c) => `${c.x},${c.y}`));

    // Render top row (y = size - 1) down to bottom row (y = 0)
    for (let y = size - 1; y >= 0; y--) {
      for (let x = 0; x < size; x++) {
        const cell = solver.maze.getCell(x, y);
        const div = document.createElement('div');
        div.className = 'maze-cell';

        if (cell.walls.top) div.classList.add('wall-top');
        if (cell.walls.right) div.classList.add('wall-right');
        if (cell.walls.bottom) div.classList.add('wall-bottom');
        if (cell.walls.left) div.classList.add('wall-left');

        const key = `${x},${y}`;
        if (cell.popped) {
          div.classList.add('popped');
        } else if (stackSet.has(key)) {
          div.classList.add('in-stack');
        } else if (cell.visited) {
          div.classList.add('visited');
        }

        if (gameMode === 'manual' && validSet.has(key)) {
          div.classList.add('valid-move');
          div.title = `Click to PUSH (${x},${y})`;
          div.addEventListener('click', () => {
            solver.pushManual(x, y);
            const updated = solver.getState();
            renderAll();
            if (updated.status === 'won') showWinModal(updated);
          });
        }

        if (gameMode === 'edit') {
          div.addEventListener('click', (ev) => handleEditCellClick(ev, div, x, y));
        }

        // Start A / Exit B / Popped X
        const isStart = x === solver.maze.start.x && y === solver.maze.start.y;
        const isExit = x === solver.maze.exit.x && y === solver.maze.exit.y;

        if (isStart) {
          const badgeA = document.createElement('div');
          badgeA.className = 'marker-a';
          badgeA.textContent = 'A';
          div.appendChild(badgeA);
        } else if (isExit) {
          const badgeB = document.createElement('div');
          badgeB.className = 'marker-b';
          badgeB.textContent = 'B';
          div.appendChild(badgeB);
        } else if (cell.popped) {
          const popMark = document.createElement('div');
          popMark.className = 'popped-mark';
          popMark.innerHTML = `<span class="popped-x">✕</span><span class="popped-lbl">POPPED</span>`;
          div.appendChild(popMark);
        }

        if (size <= 7) {
          const coord = document.createElement('span');
          coord.className = 'coord-tag';
          coord.textContent = `(${x},${y})`;
          div.appendChild(coord);
        }

        mazeGridEl.appendChild(div);
      }
    }
  }

  function handleEditCellClick(ev, cellEl, x, y) {
    if (editTool === 'start') {
      if (x === currentMaze.exit.x && y === currentMaze.exit.y) return;
      currentMaze.start = { x, y };
      solver = new FreedoxSolver(currentMaze);
      renderAll();
      return;
    }

    if (editTool === 'exit') {
      if (x === currentMaze.start.x && y === currentMaze.start.y) return;
      currentMaze.exit = { x, y };
      solver = new FreedoxSolver(currentMaze);
      renderAll();
      return;
    }

    // Wall tool: find closest edge of the clicked cell
    const rect = cellEl.getBoundingClientRect();
    const rx = (ev.clientX - rect.left) / rect.width;
    const ry = (ev.clientY - rect.top) / rect.height;

    const dists = [
      { dir: 'top', d: ry },
      { dir: 'bottom', d: 1 - ry },
      { dir: 'left', d: rx },
      { dir: 'right', d: 1 - rx }
    ];
    dists.sort((a, b) => a.d - b.d);
    currentMaze.toggleWall(x, y, dists[0].dir);
    solver = new FreedoxSolver(currentMaze);
    renderAll();
  }

  function renderPathSvg(state) {
    const size = solver.maze.size;
    pathSvgEl.setAttribute('viewBox', '0 0 100 100');
    pathSvgEl.innerHTML = '';

    const pts = state.stackBottomToTop;
    if (pts.length < 2) return;

    const polyPoints = pts
      .map((p) => {
        const cx = ((p.x + 0.5) / size) * 100;
        const cy = (((size - 1 - p.y) + 0.5) / size) * 100;
        return `${cx.toFixed(2)},${cy.toFixed(2)}`;
      })
      .join(' ');

    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    polyline.setAttribute('points', polyPoints);
    polyline.setAttribute('class', state.status === 'won' ? 'path-line won' : 'path-line');
    pathSvgEl.appendChild(polyline);
  }

  function renderSpider(state) {
    const size = solver.maze.size;
    const pos = state.spiderPos || solver.maze.start;
    const cellPct = 100 / size;

    spiderEl.style.width = `${cellPct}%`;
    spiderEl.style.height = `${cellPct}%`;
    spiderEl.style.left = `${pos.x * cellPct}%`;
    spiderEl.style.top = `${(size - 1 - pos.y) * cellPct}%`;

    spiderEl.classList.toggle('celebrating', state.status === 'won');
  }

  function renderStackPanel(state) {
    // Status banner
    const actionType = state.lastAction.type;
    statusBanner.className = 'status-banner ' + (
      actionType === 'WIN' ? 'win' :
      actionType === 'POP' || actionType === 'ERROR' ? 'pop' :
      actionType === 'PUSH' ? 'push' : 'info'
    );
    statusBanner.textContent = state.lastAction.message;

    // Stack items (bottom-to-top rendered with column-reverse so TOP is at top)
    stackItemsEl.innerHTML = '';
    if (state.stackBottomToTop.length === 0) {
      stackEmptyMsg.classList.remove('hidden');
    } else {
      stackEmptyMsg.classList.add('hidden');
      state.stackBottomToTop.forEach((item, index) => {
        const isTop = index === state.stackBottomToTop.length - 1;
        const row = document.createElement('div');
        row.className = `stack-node-row ${isTop ? 'is-top' : ''}`;

        const block = document.createElement('div');
        block.className = 'stack-block';
        const prefix = item.label ? `${item.label} ` : '';
        block.textContent = `${prefix}(${item.x},${item.y})`;

        const ptr = document.createElement('div');
        ptr.className = 'top-pointer';
        ptr.textContent = isTop ? 'TOP' : '';

        row.appendChild(block);
        row.appendChild(ptr);
        stackItemsEl.appendChild(row);
      });
    }

    // Buttons state
    const finished = state.status === 'won' || state.status === 'stuck' || gameMode === 'edit';
    btnPush.disabled = finished;
    btnPop.disabled = finished || state.stackSize <= 1;

    // Stats
    statMoves.textContent = state.totalMoves;
    statPopped.textContent = state.deadEndsPopped;
    statSize.textContent = state.stackSize;

    // Logs
    logEl.innerHTML = '';
    for (const entry of state.logs.slice(0, 30)) {
      const li = document.createElement('li');
      li.textContent = `#${entry.step} ${entry.text}`;
      logEl.appendChild(li);
    }
  }

  // ==================== WIN MODAL ====================
  function showWinModal(state) {
    winMoves.textContent = state.totalMoves;
    winPopped.textContent = state.deadEndsPopped;
    winPathLen.textContent = state.stackSize;
    winPathText.textContent = state.stackBottomToTop
      .map((c) => `${c.label ? c.label + ' ' : ''}(${c.x},${c.y})`)
      .join(' → ');
    winModal.classList.remove('hidden');
  }

  document.getElementById('btn-win-replay').addEventListener('click', () => {
    winModal.classList.add('hidden');
    solver = new FreedoxSolver(currentMaze);
    renderAll();
  });

  document.getElementById('btn-win-random').addEventListener('click', () => {
    winModal.classList.add('hidden');
    const rnd = generateRandomMaze(currentMaze.size, `Random (${currentMaze.size}×${currentMaze.size})`);
    loadMazeIntoGame(rnd, 'auto');
  });

  document.getElementById('btn-win-home').addEventListener('click', () => {
    showScreen('home');
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Initial render
  renderMazeList();
})();
