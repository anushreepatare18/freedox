/**
 * maze.js
 * Maze grid representation, CRUD MazeManager, Random Maze Generator,
 * and Stack-based DFS + Backtracking FreedoxSolver.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const stackMod = require('./stack.js');
    module.exports = factory(stackMod);
  } else {
    root.FreedoxMaze = factory(root.FreedoxStack);
  }
}(typeof self !== 'undefined' ? self : this, function (stackMod) {
  'use strict';

  const { LinkedStack } = stackMod;

  const DIRS = [
    { name: 'top', dx: 0, dy: 1, opposite: 'bottom' },
    { name: 'right', dx: 1, dy: 0, opposite: 'left' },
    { name: 'bottom', dx: 0, dy: -1, opposite: 'top' },
    { name: 'left', dx: -1, dy: 0, opposite: 'right' }
  ];

  /**
   * Square Maze using Cartesian coordinates:
   * (0,0) is bottom-left; x increases left->right; y increases bottom->top.
   */
  class Maze {
    constructor({ id, name, size, start, exit, grid, isPreset = false }) {
      this.id = id || `maze_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      this.name = name || `Maze ${size}x${size}`;
      this.size = size;
      this.start = start ? { x: start.x, y: start.y } : { x: 0, y: 0 };
      this.exit = exit ? { x: exit.x, y: exit.y } : { x: size - 1, y: size - 1 };
      this.isPreset = isPreset;
      this.grid = grid ? this._cloneGrid(grid) : this._createEmptyGrid(size);
    }

    _createEmptyGrid(size) {
      const grid = [];
      for (let y = 0; y < size; y++) {
        const row = [];
        for (let x = 0; x < size; x++) {
          row.push({
            x,
            y,
            walls: {
              top: y === size - 1,
              right: x === size - 1,
              bottom: y === 0,
              left: x === 0
            },
            visited: false,
            popped: false
          });
        }
        grid.push(row);
      }
      return grid;
    }

    _createAllWalledGrid(size) {
      const grid = [];
      for (let y = 0; y < size; y++) {
        const row = [];
        for (let x = 0; x < size; x++) {
          row.push({
            x,
            y,
            walls: { top: true, right: true, bottom: true, left: true },
            visited: false,
            popped: false
          });
        }
        grid.push(row);
      }
      return grid;
    }

    _cloneGrid(sourceGrid) {
      return sourceGrid.map((row) =>
        row.map((cell) => ({
          x: cell.x,
          y: cell.y,
          walls: { ...cell.walls },
          visited: Boolean(cell.visited),
          popped: Boolean(cell.popped)
        }))
      );
    }

    inBounds(x, y) {
      return x >= 0 && x < this.size && y >= 0 && y < this.size;
    }

    getCell(x, y) {
      if (!this.inBounds(x, y)) return null;
      return this.grid[y][x];
    }

    /**
     * Sets or clears a wall between (x,y) and its neighbor in direction `dirName`.
     * Keeps outer boundary walls intact.
     */
    setWall(x, y, dirName, hasWall) {
      const dir = DIRS.find((d) => d.name === dirName);
      if (!dir || !this.inBounds(x, y)) return false;

      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (!this.inBounds(nx, ny)) {
        // Outer boundary must remain walled
        this.grid[y][x].walls[dir.name] = true;
        return false;
      }

      this.grid[y][x].walls[dir.name] = Boolean(hasWall);
      this.grid[ny][nx].walls[dir.opposite] = Boolean(hasWall);
      return true;
    }

    toggleWall(x, y, dirName) {
      const cell = this.getCell(x, y);
      if (!cell) return false;
      return this.setWall(x, y, dirName, !cell.walls[dirName]);
    }

    clearInnerWalls() {
      this.grid = this._createEmptyGrid(this.size);
    }

    resetTraversalState() {
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          this.grid[y][x].visited = false;
          this.grid[y][x].popped = false;
        }
      }
    }

    /**
     * Returns neighbors reachable (no wall in between) from (x, y).
     */
    getPassableNeighbors(x, y) {
      const cell = this.getCell(x, y);
      if (!cell) return [];
      const neighbors = [];
      for (const dir of DIRS) {
        if (!cell.walls[dir.name]) {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          const nCell = this.getCell(nx, ny);
          if (nCell) {
            neighbors.push(nCell);
          }
        }
      }
      return neighbors;
    }

    /**
     * Returns unvisited passable neighbors from (x, y).
     */
    getUnvisitedNeighbors(x, y) {
      return this.getPassableNeighbors(x, y).filter((c) => !c.visited);
    }

    clone() {
      return new Maze({
        id: this.id,
        name: this.name,
        size: this.size,
        start: this.start,
        exit: this.exit,
        grid: this.grid,
        isPreset: this.isPreset
      });
    }

    toJSON() {
      return {
        id: this.id,
        name: this.name,
        size: this.size,
        start: this.start,
        exit: this.exit,
        isPreset: this.isPreset,
        grid: this._cloneGrid(this.grid)
      };
    }

    static fromJSON(obj) {
      return new Maze(obj);
    }
  }

  /**
   * Generates a random solvable maze with dead ends using randomized DFS carving,
   * then optionally opens 1-2 extra loops if size >= 6 for richer exploration.
   */
  function generateRandomMaze(size = 5, name = null, seed = null) {
    const maze = new Maze({
      name: name || `Random ${size}x${size}`,
      size,
      start: { x: 0, y: 0 },
      exit: { x: size - 1, y: size - 1 },
      isPreset: false
    });

    maze.grid = maze._createAllWalledGrid(size);

    // Deterministic PRNG if seed is provided, else Math.random
    let randState = seed !== null ? seed : null;
    const rand = () => {
      if (randState === null) return Math.random();
      randState = (randState * 1664525 + 1013904223) % 4294967296;
      return randState / 4294967296;
    };

    const visited = Array.from({ length: size }, () => Array(size).fill(false));
    const stack = new LinkedStack();
    stack.push({ x: 0, y: 0 });
    visited[0][0] = true;

    while (!stack.isEmpty()) {
      const curr = stack.peek();
      const unvisitedDirs = DIRS.filter((d) => {
        const nx = curr.x + d.dx;
        const ny = curr.y + d.dy;
        return maze.inBounds(nx, ny) && !visited[ny][nx];
      });

      if (unvisitedDirs.length > 0) {
        const chosen = unvisitedDirs[Math.floor(rand() * unvisitedDirs.length)];
        const nx = curr.x + chosen.dx;
        const ny = curr.y + chosen.dy;
        maze.setWall(curr.x, curr.y, chosen.name, false);
        visited[ny][nx] = true;
        stack.push({ x: nx, y: ny });
      } else {
        stack.pop();
      }
    }

    maze.resetTraversalState();
    return maze;
  }

  /**
   * Builds the classic 5x5 maze inspired by the sample UI screenshot:
   * A at (0,0), B at (4,4), with dead ends around (2,1), (1,0), (2,0) etc.
   */
  function createClassicScreenshotMaze() {
    const maze = new Maze({
      id: 'preset_classic',
      name: 'Classic Freedox (5x5)',
      size: 5,
      start: { x: 0, y: 0 },
      exit: { x: 4, y: 4 },
      isPreset: true
    });
    maze.grid = maze._createAllWalledGrid(5);

    // Carve paths so DFS from (0,0) visits (0,1)->(0,2)->(1,2)->(1,1)->(2,1) [dead end!]
    // then pops (2,1), backtracks to (1,1), and continues (1,0)->(2,0)->(3,0)->(3,1)->(3,2)->(3,3)->(4,3)->B(4,4)
    const passages = [
      // Left column up to (0,2), then right to (1,2) -> (1,1) -> (2,1) dead end
      [0, 0, 'top'],
      [0, 1, 'top'],
      [0, 2, 'right'],
      [1, 2, 'bottom'],
      [1, 1, 'right'],
      // Backtrack from (1,1) down to (1,0) and across to exit B(4,4)
      [1, 1, 'bottom'],
      [1, 0, 'right'],
      [2, 0, 'right'],
      [3, 0, 'top'],
      [3, 1, 'top'],
      [3, 2, 'top'],
      [3, 3, 'right'],
      [4, 3, 'top'],
      // Extra decorative branches
      [0, 3, 'top'],
      [0, 4, 'right'],
      [1, 4, 'right'],
      [2, 4, 'bottom'],
      [3, 0, 'right'],
      [4, 0, 'top']
    ];

    for (const [x, y, dir] of passages) {
      maze.setWall(x, y, dir, false);
    }

    maze.resetTraversalState();
    return maze;
  }

  function createPresetMazes() {
    const classic = createClassicScreenshotMaze();
    const garden = generateRandomMaze(6, 'Garden Maze (6x6)', 4242);
    garden.id = 'preset_garden';
    garden.isPreset = true;

    const labyrinth = generateRandomMaze(8, 'Grand Labyrinth (8x8)', 9001);
    labyrinth.id = 'preset_labyrinth';
    labyrinth.isPreset = true;

    return [classic, garden, labyrinth];
  }

  /**
   * CRUD Manager for Mazes (supports presets + custom user mazes).
   */
  class MazeManager {
    constructor(storage = null) {
      this.storage = storage;
      this.storageKey = 'freedox_custom_mazes_v1';
      this.mazes = new Map();
      this._loadInitial();
    }

    _loadInitial() {
      const presets = createPresetMazes();
      for (const m of presets) {
        this.mazes.set(m.id, m);
      }
      if (this.storage) {
        try {
          const raw = this.storage.getItem(this.storageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              for (const item of parsed) {
                const m = Maze.fromJSON(item);
                m.isPreset = false;
                this.mazes.set(m.id, m);
              }
            }
          }
        } catch (_) {
          // Ignore malformed localStorage
        }
      }
    }

    _persistCustom() {
      if (!this.storage) return;
      const custom = [];
      for (const m of this.mazes.values()) {
        if (!m.isPreset) {
          custom.push(m.toJSON());
        }
      }
      try {
        this.storage.setItem(this.storageKey, JSON.stringify(custom));
      } catch (_) {
        // Ignore storage quota errors
      }
    }

    // CREATE
    createMaze({ name, size = 5, randomized = true, start = null, exit = null }) {
      const clampedSize = Math.max(3, Math.min(12, Number(size) || 5));
      const maze = randomized
        ? generateRandomMaze(clampedSize, name || `Custom ${clampedSize}x${clampedSize}`)
        : new Maze({
            name: name || `Custom ${clampedSize}x${clampedSize}`,
            size: clampedSize,
            start: start || { x: 0, y: 0 },
            exit: exit || { x: clampedSize - 1, y: clampedSize - 1 },
            isPreset: false
          });
      if (start && maze.inBounds(start.x, start.y)) maze.start = { ...start };
      if (exit && maze.inBounds(exit.x, exit.y)) maze.exit = { ...exit };
      this.mazes.set(maze.id, maze);
      this._persistCustom();
      return maze.clone();
    }

    // READ
    listMazes() {
      return Array.from(this.mazes.values()).map((m) => m.clone());
    }

    getMaze(id) {
      const m = this.mazes.get(id);
      return m ? m.clone() : null;
    }

    // UPDATE
    updateMaze(id, updatedMazeOrFields) {
      const existing = this.mazes.get(id);
      if (!existing) return null;

      if (existing.isPreset) {
        // Save edited preset as a new custom maze or clone
        const updated = updatedMazeOrFields instanceof Maze
          ? updatedMazeOrFields.clone()
          : Maze.fromJSON({ ...existing.toJSON(), ...updatedMazeOrFields });
        updated.id = `custom_${Date.now()}`;
        updated.isPreset = false;
        if (!updated.name.includes('(Edited)')) {
          updated.name = `${updated.name} (Edited)`;
        }
        this.mazes.set(updated.id, updated);
        this._persistCustom();
        return updated.clone();
      }

      const next = updatedMazeOrFields instanceof Maze
        ? updatedMazeOrFields.clone()
        : Maze.fromJSON({ ...existing.toJSON(), ...updatedMazeOrFields });
      next.id = id;
      next.isPreset = false;
      this.mazes.set(id, next);
      this._persistCustom();
      return next.clone();
    }

    // DELETE
    deleteMaze(id) {
      const existing = this.mazes.get(id);
      if (!existing || existing.isPreset) {
        return { ok: false, message: 'Cannot delete built-in preset mazes.' };
      }
      this.mazes.delete(id);
      this._persistCustom();
      return { ok: true, message: `Deleted maze "${existing.name}".` };
    }
  }

  /**
   * Executes Freedox DFS & Backtracking using LinkedStack.
   */
  class FreedoxSolver {
    constructor(maze) {
      this.maze = maze.clone();
      this.stack = new LinkedStack();
      this.totalMoves = 0;
      this.deadEndsPopped = 0;
      this.status = 'idle'; // 'idle' | 'running' | 'won' | 'stuck'
      this.lastAction = {
        type: 'INIT',
        message: 'Ready to start at A',
        cell: null
      };
      this.logs = [];
      this.init();
    }

    init() {
      this.maze.resetTraversalState();
      this.stack.clear();
      this.totalMoves = 0;
      this.deadEndsPopped = 0;
      this.logs = [];

      const { x, y } = this.maze.start;
      const startCell = this.maze.getCell(x, y);
      if (!startCell) {
        this.status = 'stuck';
        return;
      }

      startCell.visited = true;
      const pushRes = this.stack.push({ x, y, label: 'A' });
      this.status = (x === this.maze.exit.x && y === this.maze.exit.y) ? 'won' : 'running';
      this.lastAction = {
        type: 'PUSH',
        message: `START: PUSH A (${x},${y})`,
        cell: { x, y }
      };
      this._log(`Rule 1: Placed spider at A (${x},${y}). ${pushRes.message}`);
    }

    _log(text) {
      this.logs.unshift({
        step: this.logs.length + 1,
        text
      });
    }

    /**
     * Performs one automatic DFS/Backtracking step according to the 5 game rules.
     */
    step() {
      if (this.status === 'won' || this.status === 'stuck') {
        return this.getState();
      }

      if (this.stack.isEmpty()) {
        this.status = 'stuck';
        this.lastAction = {
          type: 'ERROR',
          message: 'Stack empty! No path from A to B.',
          cell: null
        };
        this._log('Stack is empty — no valid path to exit B.');
        return this.getState();
      }

      const top = this.stack.peek();

      // Rule 5: Check if spider reached B
      if (top.x === this.maze.exit.x && top.y === this.maze.exit.y) {
        this.status = 'won';
        this.lastAction = {
          type: 'WIN',
          message: `FREED! Reached B (${top.x},${top.y})`,
          cell: { x: top.x, y: top.y }
        };
        this._log(`Rule 5: Spider reached exit B (${top.x},${top.y})! Freedox is free!`);
        return this.getState();
      }

      // Rule 2: Look at TOP, find an unvisited neighbor with no wall in between
      const neighbors = this.maze.getUnvisitedNeighbors(top.x, top.y);
      if (neighbors.length > 0) {
        const next = neighbors[0];
        next.visited = true;
        const isExit = next.x === this.maze.exit.x && next.y === this.maze.exit.y;
        const label = isExit ? 'B' : undefined;
        const pushRes = this.stack.push({ x: next.x, y: next.y, label });
        this.totalMoves += 1;

        if (isExit) {
          this.status = 'won';
          this.lastAction = {
            type: 'WIN',
            message: `PUSH B (${next.x},${next.y}) — SPIDER IS FREE!`,
            cell: { x: next.x, y: next.y }
          };
          this._log(`Rule 2 & 5: Moved to B (${next.x},${next.y}). ${pushRes.message}. Spider is free!`);
        } else {
          this.lastAction = {
            type: 'PUSH',
            message: `PUSH (${next.x},${next.y}): moving forward`,
            cell: { x: next.x, y: next.y }
          };
          this._log(`Rule 2: From (${top.x},${top.y}) -> (${next.x},${next.y}). ${pushRes.message}`);
        }
        return this.getState();
      }

      // Rule 3 & 4: Dead end! POP current cell and backtrack to previous cell on stack
      const popRes = this.stack.pop();
      if (popRes.ok) {
        const poppedCoord = popRes.data;
        const cell = this.maze.getCell(poppedCoord.x, poppedCoord.y);
        if (cell) cell.popped = true;
        this.deadEndsPopped += 1;
        this.totalMoves += 1;

        if (this.stack.isEmpty()) {
          this.status = 'stuck';
          this.lastAction = {
            type: 'POP',
            message: `POP (${poppedCoord.x},${poppedCoord.y}): no path to B!`,
            cell: poppedCoord
          };
          this._log(`Rule 3: ${popRes.message} (dead end). Stack empty — maze is unsolvable!`);
        } else {
          const prev = this.stack.peek();
          this.lastAction = {
            type: 'POP',
            message: `POP (${poppedCoord.x},${poppedCoord.y}): dead end`,
            cell: poppedCoord
          };
          this._log(`Rule 3 & 4: Dead end at (${poppedCoord.x},${poppedCoord.y}). ${popRes.message}. Backtracked to (${prev.x},${prev.y}).`);
        }
      }

      return this.getState();
    }

    /**
     * Manual mode: PUSH a specific adjacent unvisited cell.
     */
    pushManual(x, y) {
      if (this.status === 'won' || this.status === 'stuck') {
        return { ok: false, message: 'Game already finished. Reset to play again.' };
      }
      const top = this.stack.peek();
      if (!top) return { ok: false, message: 'Stack is empty.' };

      const validNeighbors = this.maze.getUnvisitedNeighbors(top.x, top.y);
      const target = validNeighbors.find((n) => n.x === x && n.y === y);
      if (!target) {
        return {
          ok: false,
          message: `Cannot PUSH (${x},${y}): must be an unvisited neighbor of (${top.x},${top.y}) with no wall.`
        };
      }

      target.visited = true;
      const isExit = target.x === this.maze.exit.x && target.y === this.maze.exit.y;
      const pushRes = this.stack.push({ x: target.x, y: target.y, label: isExit ? 'B' : undefined });
      this.totalMoves += 1;

      if (isExit) {
        this.status = 'won';
        this.lastAction = {
          type: 'WIN',
          message: `PUSH B (${x},${y}) — SPIDER IS FREE!`,
          cell: { x, y }
        };
        this._log(`Manual PUSH B (${x},${y}). Spider is free!`);
      } else {
        this.lastAction = {
          type: 'PUSH',
          message: `PUSH (${x},${y}): entered cell`,
          cell: { x, y }
        };
        this._log(`Manual ${pushRes.message}`);
      }
      return { ok: true, message: this.lastAction.message };
    }

    /**
     * Manual mode: POP the top cell (backtrack).
     */
    popManual() {
      if (this.status === 'won') {
        return { ok: false, message: 'Spider is already free!' };
      }
      if (this.stack.size() <= 1) {
        return { ok: false, message: 'Cannot POP start cell A (0,0)!' };
      }
      const popRes = this.stack.pop();
      const poppedCoord = popRes.data;
      const cell = this.maze.getCell(poppedCoord.x, poppedCoord.y);
      if (cell) cell.popped = true;
      this.deadEndsPopped += 1;
      this.totalMoves += 1;
      const prev = this.stack.peek();

      this.lastAction = {
        type: 'POP',
        message: `POP (${poppedCoord.x},${poppedCoord.y}): backtracked to (${prev.x},${prev.y})`,
        cell: poppedCoord
      };
      this._log(`Manual ${popRes.message}. Backtracked to (${prev.x},${prev.y}).`);
      return { ok: true, message: this.lastAction.message };
    }

    /**
     * Solves the entire maze synchronously (useful for tests & instant validation).
     */
    solveAll(maxSteps = 5000) {
      let steps = 0;
      while (this.status === 'running' && steps < maxSteps) {
        this.step();
        steps += 1;
      }
      return this.getState();
    }

    getState() {
      const path = this.stack.toArrayBottomToTop();
      const top = this.stack.peek();
      const validMoves = top && this.status === 'running'
        ? this.maze.getUnvisitedNeighbors(top.x, top.y).map((c) => ({ x: c.x, y: c.y }))
        : [];

      return {
        status: this.status,
        spiderPos: top ? { x: top.x, y: top.y } : null,
        stackBottomToTop: path,
        stackTopToBottom: this.stack.toArrayTopToBottom(),
        stackSize: this.stack.size(),
        totalMoves: this.totalMoves,
        deadEndsPopped: this.deadEndsPopped,
        lastAction: this.lastAction,
        validMoves,
        logs: this.logs
      };
    }
  }

  return {
    DIRS,
    Maze,
    MazeManager,
    FreedoxSolver,
    generateRandomMaze,
    createClassicScreenshotMaze
  };
}));
