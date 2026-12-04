/**
 * test.js
 * Automated test suite for Freedox (LinkedStack, MazeManager CRUD, FreedoxSolver DFS).
 * Run with: node test.js
 */

'use strict';

const assert = require('assert');
const { LinkedStack } = require('./stack.js');
const { Maze, MazeManager, FreedoxSolver, generateRandomMaze } = require('./maze.js');

let passed = 0;

function runTest(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. LinkedStack Tests
runTest('LinkedStack push, peek, pop, size, isEmpty (LIFO)', () => {
  const stack = new LinkedStack();
  assert.strictEqual(stack.isEmpty(), true);
  assert.strictEqual(stack.size(), 0);
  assert.strictEqual(stack.peek(), null);

  stack.push({ x: 0, y: 0 });
  stack.push({ x: 0, y: 1 });
  stack.push({ x: 0, y: 2 });

  assert.strictEqual(stack.isEmpty(), false);
  assert.strictEqual(stack.size(), 3);
  assert.deepStrictEqual(stack.peek(), { x: 0, y: 2 });
  assert.deepStrictEqual(stack.toArrayBottomToTop(), [
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: 2 }
  ]);

  const p1 = stack.pop();
  assert.strictEqual(p1.ok, true);
  assert.deepStrictEqual(p1.data, { x: 0, y: 2 });
  assert.strictEqual(stack.size(), 2);
});

runTest('LinkedStack handles underflow and overflow cleanly', () => {
  const stack = new LinkedStack(2);
  assert.strictEqual(stack.pop().ok, false);

  assert.strictEqual(stack.push({ x: 0, y: 0 }).ok, true);
  assert.strictEqual(stack.push({ x: 1, y: 0 }).ok, true);
  const overflow = stack.push({ x: 2, y: 0 });
  assert.strictEqual(overflow.ok, false);
  assert.match(overflow.message, /Overflow/i);
});

// 2. MazeManager CRUD Tests
runTest('MazeManager CRUD (Create, Read, Update, Delete)', () => {
  const manager = new MazeManager(null);
  const initial = manager.listMazes();
  assert.ok(initial.length >= 3, 'Should have at least 3 preset mazes');

  // Create
  const created = manager.createMaze({ name: 'Test Den', size: 5, randomized: true });
  assert.strictEqual(created.name, 'Test Den');
  assert.strictEqual(created.size, 5);

  // Read
  const fetched = manager.getMaze(created.id);
  assert.ok(fetched !== null);
  assert.strictEqual(fetched.name, 'Test Den');

  // Update
  fetched.name = 'Updated Den';
  const updated = manager.updateMaze(created.id, fetched);
  assert.strictEqual(updated.name, 'Updated Den');

  // Delete custom
  const delRes = manager.deleteMaze(created.id);
  assert.strictEqual(delRes.ok, true);
  assert.strictEqual(manager.getMaze(created.id), null);

  // Preset delete protection
  const presetDel = manager.deleteMaze('preset_classic');
  assert.strictEqual(presetDel.ok, false);
});

// 3. FreedoxSolver DFS & Backtracking Tests
runTest('FreedoxSolver solves Classic 5x5 maze and pops dead ends', () => {
  const manager = new MazeManager(null);
  const classic = manager.getMaze('preset_classic');
  const solver = new FreedoxSolver(classic);
  const finalState = solver.solveAll();

  assert.strictEqual(finalState.status, 'won');
  assert.ok(finalState.deadEndsPopped > 0, 'Classic maze should pop at least one dead end');
  const path = finalState.stackBottomToTop;
  assert.deepStrictEqual({ x: path[0].x, y: path[0].y }, classic.start);
  assert.deepStrictEqual({ x: path[path.length - 1].x, y: path[path.length - 1].y }, classic.exit);

  // Verify every step in final stack is adjacent and has no wall between cells
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    assert.strictEqual(dist, 1, 'Consecutive stack cells must be adjacent');
    const neighbors = classic.getPassableNeighbors(a.x, a.y);
    assert.ok(neighbors.some((n) => n.x === b.x && n.y === b.y), 'No wall allowed between path cells');
  }
});

runTest('FreedoxSolver solves random 6x6 and 8x8 mazes', () => {
  for (const size of [6, 8]) {
    const rnd = generateRandomMaze(size, `Test ${size}x${size}`, size * 101);
    const solver = new FreedoxSolver(rnd);
    const res = solver.solveAll();
    assert.strictEqual(res.status, 'won', `Random ${size}x${size} maze must be solvable`);
  }
});

runTest('FreedoxSolver Manual PUSH/POP and Unsolvable detection', () => {
  const walled = new Maze({ name: 'Trapped', size: 3, start: { x: 0, y: 0 }, exit: { x: 2, y: 2 } });
  walled.grid = walled._createAllWalledGrid(3);
  const solver = new FreedoxSolver(walled);

  // Manual invalid push should fail
  const badPush = solver.pushManual(1, 0);
  assert.strictEqual(badPush.ok, false);

  // Step on completely walled maze should pop (0,0) and become stuck
  const state = solver.step();
  assert.strictEqual(state.status, 'stuck');
  assert.strictEqual(state.stackSize, 0);
});

console.log(`\nAll ${passed} tests passed!`);
