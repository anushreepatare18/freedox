#include "maze.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static int clampSize(int size) {
    if (size < 3) return 3;
    if (size > MAX_MAZE_SIZE) return MAX_MAZE_SIZE;
    return size;
}

static bool inBounds(const Maze *m, int r, int c) {
    return r >= 0 && r < m->size && c >= 0 && c < m->size;
}

/* Directions: 0=Top, 1=Right, 2=Bottom, 3=Left */
static const int DR[4] = {-1, 0, 1, 0};
static const int DC[4] = {0, 1, 0, -1};
static const unsigned char DIR_WALL[4] = {WALL_TOP, WALL_RIGHT, WALL_BOTTOM, WALL_LEFT};
static const unsigned char OPP_WALL[4] = {WALL_BOTTOM, WALL_LEFT, WALL_TOP, WALL_RIGHT};

void createEmptyMaze(Maze *m, int size, bool allWalled) {
    memset(m, 0, sizeof(Maze));
    m->size = clampSize(size);
    for (int r = 0; r < m->size; r++) {
        for (int c = 0; c < m->size; c++) {
            if (allWalled) {
                m->walls[r][c] = WALL_ALL;
            } else {
                unsigned char w = 0;
                if (r == 0) w |= WALL_TOP;
                if (r == m->size - 1) w |= WALL_BOTTOM;
                if (c == 0) w |= WALL_LEFT;
                if (c == m->size - 1) w |= WALL_RIGHT;
                m->walls[r][c] = w;
            }
        }
    }
    m->start = (CellCoord){m->size - 1, 0};
    m->exit  = (CellCoord){0, m->size - 1};
    m->spider = m->start;
}

void generateRandomMaze(Maze *m, int size, unsigned int seed) {
    createEmptyMaze(m, size, true);
    if (seed == 0) {
        seed = (unsigned int)time(NULL);
    }
    srand(seed);

    bool genVisited[MAX_MAZE_SIZE][MAX_MAZE_SIZE];
    memset(genVisited, 0, sizeof(genVisited));

    Stack genStack;
    initStack(&genStack);

    CellCoord start = m->start;
    genVisited[start.row][start.col] = true;
    push(&genStack, start);

    while (!isStackEmpty(&genStack)) {
        CellCoord cur;
        peek(&genStack, &cur);

        int dirs[4] = {0, 1, 2, 3};
        /* Fisher-Yates shuffle */
        for (int i = 3; i > 0; i--) {
            int j = rand() % (i + 1);
            int tmp = dirs[i];
            dirs[i] = dirs[j];
            dirs[j] = tmp;
        }

        bool moved = false;
        for (int i = 0; i < 4; i++) {
            int d = dirs[i];
            int nr = cur.row + DR[d];
            int nc = cur.col + DC[d];
            if (inBounds(m, nr, nc) && !genVisited[nr][nc]) {
                m->walls[cur.row][cur.col] &= (unsigned char)(~DIR_WALL[d]);
                m->walls[nr][nc] &= (unsigned char)(~OPP_WALL[d]);
                genVisited[nr][nc] = true;
                push(&genStack, (CellCoord){nr, nc});
                moved = true;
                break;
            }
        }
        if (!moved) {
            pop(&genStack, NULL);
        }
    }

    /* Add a couple extra loops on larger mazes for interesting paths */
    if (m->size >= 6) {
        int extra = m->size / 2;
        for (int k = 0; k < extra; k++) {
            int r = rand() % (m->size - 1);
            int c = rand() % (m->size - 1);
            int d = (rand() % 2) ? 1 : 2; /* Right or Bottom */
            int nr = r + DR[d];
            int nc = c + DC[d];
            if (inBounds(m, nr, nc)) {
                m->walls[r][c] &= (unsigned char)(~DIR_WALL[d]);
                m->walls[nr][nc] &= (unsigned char)(~OPP_WALL[d]);
            }
        }
    }
}

void loadPresetMaze(Maze *m, int presetId) {
    if (presetId == 1) {
        /* 5x5 Classic Freedox Maze with dead ends */
        createEmptyMaze(m, 5, true);
        int passages[][4] = {
            {4,0, 3,0}, {3,0, 2,0}, {2,0, 1,0}, {1,0, 0,0},
            {0,0, 0,1}, {0,1, 0,2}, {0,2, 1,2},
            {1,2, 1,3}, /* Dead end at (1,3) */
            {1,2, 2,2}, {2,2, 2,1}, {2,1, 1,1}, /* Secondary branch */
            {2,2, 3,2}, {3,2, 3,3}, {3,3, 2,3}, {2,3, 2,4}, {2,4, 1,4}, {1,4, 0,4}
        };
        int n = (int)(sizeof(passages) / sizeof(passages[0]));
        for (int i = 0; i < n; i++) {
            int r1 = passages[i][0], c1 = passages[i][1];
            int r2 = passages[i][2], c2 = passages[i][3];
            for (int d = 0; d < 4; d++) {
                if (r1 + DR[d] == r2 && c1 + DC[d] == c2) {
                    setWall(m, r1, c1, DIR_WALL[d], false);
                    break;
                }
            }
        }
        m->start = (CellCoord){4, 0};
        m->exit  = (CellCoord){0, 4};
        m->spider = m->start;
    } else if (presetId == 2) {
        /* 4x4 Simple Maze */
        generateRandomMaze(m, 4, 42);
    } else {
        /* 7x7 Challenge Maze */
        generateRandomMaze(m, 7, 1337);
    }
}

bool hasWall(const Maze *m, int r, int c, unsigned char wallDir) {
    if (!inBounds(m, r, c)) return true;
    return (m->walls[r][c] & wallDir) != 0;
}

bool setWall(Maze *m, int r, int c, unsigned char wallDir, bool present) {
    if (!inBounds(m, r, c)) return false;

    int dirIdx = -1;
    for (int d = 0; d < 4; d++) {
        if (DIR_WALL[d] == wallDir) {
            dirIdx = d;
            break;
        }
    }
    if (dirIdx == -1) return false;

    int nr = r + DR[dirIdx];
    int nc = c + DC[dirIdx];

    /* Keep outer border intact */
    if (!inBounds(m, nr, nc)) {
        m->walls[r][c] |= wallDir;
        return false;
    }

    if (present) {
        m->walls[r][c] |= DIR_WALL[dirIdx];
        m->walls[nr][nc] |= OPP_WALL[dirIdx];
    } else {
        m->walls[r][c] &= (unsigned char)(~DIR_WALL[dirIdx]);
        m->walls[nr][nc] &= (unsigned char)(~OPP_WALL[dirIdx]);
    }
    return true;
}

bool toggleWall(Maze *m, int r, int c, unsigned char wallDir) {
    if (!inBounds(m, r, c)) return false;
    bool cur = hasWall(m, r, c, wallDir);
    return setWall(m, r, c, wallDir, !cur);
}

bool setStartCell(Maze *m, int r, int c) {
    if (!inBounds(m, r, c)) return false;
    if (r == m->exit.row && c == m->exit.col) return false;
    m->start = (CellCoord){r, c};
    m->spider = m->start;
    return true;
}

bool setExitCell(Maze *m, int r, int c) {
    if (!inBounds(m, r, c)) return false;
    if (r == m->start.row && c == m->start.col) return false;
    m->exit = (CellCoord){r, c};
    return true;
}

void resetMazeRun(Maze *m, Stack *s) {
    memset(m->visited, 0, sizeof(m->visited));
    memset(m->popped, 0, sizeof(m->popped));
    m->spider = m->start;
    m->moves = 0;
    m->deadEnds = 0;
    m->initialized = false;
    m->finished = false;
    m->solved = false;
    if (s != NULL) {
        initStack(s);
    }
}

void clearAllWalls(Maze *m) {
    int sz = m->size;
    CellCoord st = m->start;
    CellCoord ex = m->exit;
    createEmptyMaze(m, sz, false);
    m->start = st;
    m->exit = ex;
    m->spider = st;
}

void initSolver(Maze *m, Stack *s) {
    resetMazeRun(m, s);
    m->initialized = true;
    m->visited[m->start.row][m->start.col] = true;
    push(s, m->start);
    m->spider = m->start;

    if (m->start.row == m->exit.row && m->start.col == m->exit.col) {
        m->finished = true;
        m->solved = true;
    }
}

StepResult stepSolver(Maze *m, Stack *s) {
    StepResult res;
    memset(&res, 0, sizeof(res));

    if (!m->initialized) {
        initSolver(m, s);
        res.status = STEP_INIT;
        res.affected = m->start;
        res.spiderPos = m->spider;
        snprintf(res.message, sizeof(res.message),
                 "PUSH A (%d,%d): Spider entered start cell", m->start.row, m->start.col);
        return res;
    }

    if (m->finished) {
        res.status = m->solved ? STEP_SOLVED : STEP_NO_PATH;
        res.spiderPos = m->spider;
        snprintf(res.message, sizeof(res.message),
                 m->solved ? "Spider is already free at B!" : "No path exists from A to B.");
        return res;
    }

    CellCoord topCell;
    if (!peek(s, &topCell)) {
        m->finished = true;
        m->solved = false;
        res.status = STEP_NO_PATH;
        snprintf(res.message, sizeof(res.message), "Stack empty: No path found from A to B!");
        return res;
    }

    if (topCell.row == m->exit.row && topCell.col == m->exit.col) {
        m->finished = true;
        m->solved = true;
        res.status = STEP_SOLVED;
        res.affected = topCell;
        res.spiderPos = topCell;
        snprintf(res.message, sizeof(res.message),
                 "FREEDOX! Spider reached B (%d,%d)!", topCell.row, topCell.col);
        return res;
    }

    /* Check neighbors: Top, Right, Bottom, Left */
    for (int d = 0; d < 4; d++) {
        if (!hasWall(m, topCell.row, topCell.col, DIR_WALL[d])) {
            int nr = topCell.row + DR[d];
            int nc = topCell.col + DC[d];
            if (inBounds(m, nr, nc) && !m->visited[nr][nc]) {
                CellCoord next = {nr, nc};
                m->visited[nr][nc] = true;
                push(s, next);
                m->spider = next;
                m->moves++;

                if (nr == m->exit.row && nc == m->exit.col) {
                    m->finished = true;
                    m->solved = true;
                    res.status = STEP_SOLVED;
                    res.affected = next;
                    res.spiderPos = next;
                    snprintf(res.message, sizeof(res.message),
                             "PUSH (%d,%d) -> Reached Exit B! Spider is FREE!", nr, nc);
                } else {
                    res.status = STEP_PUSHED;
                    res.affected = next;
                    res.spiderPos = next;
                    snprintf(res.message, sizeof(res.message),
                             "PUSH (%d,%d): Moving forward", nr, nc);
                }
                return res;
            }
        }
    }

    /* No unvisited open neighbors -> dead end -> POP */
    CellCoord poppedCell;
    pop(s, &poppedCell);
    m->popped[poppedCell.row][poppedCell.col] = true;
    m->deadEnds++;
    m->moves++;

    CellCoord newTop;
    if (peek(s, &newTop)) {
        m->spider = newTop;
        res.status = STEP_POPPED;
        res.affected = poppedCell;
        res.spiderPos = newTop;
        snprintf(res.message, sizeof(res.message),
                 "POP (%d,%d): dead end -> Backtrack to (%d,%d)",
                 poppedCell.row, poppedCell.col, newTop.row, newTop.col);
    } else {
        m->finished = true;
        m->solved = false;
        res.status = STEP_NO_PATH;
        res.affected = poppedCell;
        snprintf(res.message, sizeof(res.message),
                 "POP (%d,%d): dead end -> Stack empty, no path!", poppedCell.row, poppedCell.col);
    }
    return res;
}

StepResult manualPopStep(Maze *m, Stack *s) {
    StepResult res;
    memset(&res, 0, sizeof(res));

    CellCoord poppedCell;
    if (!pop(s, &poppedCell)) {
        res.status = STEP_NO_PATH;
        res.spiderPos = m->spider;
        snprintf(res.message, sizeof(res.message), "POP failed: Stack is empty!");
        return res;
    }

    m->popped[poppedCell.row][poppedCell.col] = true;
    m->deadEnds++;
    m->moves++;
    m->finished = false;
    m->solved = false;

    CellCoord newTop;
    if (peek(s, &newTop)) {
        m->spider = newTop;
        res.status = STEP_POPPED;
        res.affected = poppedCell;
        res.spiderPos = newTop;
        snprintf(res.message, sizeof(res.message),
                 "POP (%d,%d): dead end -> Backtrack to (%d,%d)",
                 poppedCell.row, poppedCell.col, newTop.row, newTop.col);
    } else {
        m->initialized = false;
        m->spider = m->start;
        res.status = STEP_POPPED;
        res.affected = poppedCell;
        res.spiderPos = m->start;
        snprintf(res.message, sizeof(res.message),
                 "POP (%d,%d): Stack is now empty", poppedCell.row, poppedCell.col);
    }
    return res;
}

StepResult solveAll(Maze *m, Stack *s, int maxSteps) {
    StepResult last;
    if (!m->initialized) {
        initSolver(m, s);
    }
    int steps = 0;
    while (!m->finished && steps < maxSteps) {
        last = stepSolver(m, s);
        steps++;
    }
    if (!m->finished && steps >= maxSteps) {
        last.status = STEP_NO_PATH;
        snprintf(last.message, sizeof(last.message), "Max step limit (%d) reached.", maxSteps);
    }
    return last;
}

static bool isOnStack(const Stack *s, int r, int c) {
    if (s == NULL) return false;
    for (int i = 0; i <= s->top; i++) {
        if (s->items[i].row == r && s->items[i].col == c) return true;
    }
    return false;
}

void printMazeASCII(const Maze *m, const Stack *s) {
    printf("   ");
    for (int c = 0; c < m->size; c++) {
        printf(" %d  ", c);
    }
    printf("\n");

    for (int r = 0; r < m->size; r++) {
        /* Top wall row */
        printf("   ");
        for (int c = 0; c < m->size; c++) {
            printf("+%s", hasWall(m, r, c, WALL_TOP) ? "---" : "   ");
        }
        printf("+\n");

        /* Cell content row */
        printf("%2d ", r);
        for (int c = 0; c < m->size; c++) {
            printf("%s", hasWall(m, r, c, WALL_LEFT) ? "|" : " ");
            char ch = ' ';
            if (m->initialized && m->spider.row == r && m->spider.col == c) {
                ch = 'S'; /* Spider */
            } else if (m->start.row == r && m->start.col == c) {
                ch = 'A';
            } else if (m->exit.row == r && m->exit.col == c) {
                ch = 'B';
            } else if (m->popped[r][c]) {
                ch = 'X'; /* Popped dead end */
            } else if (isOnStack(s, r, c)) {
                ch = '.'; /* Active stack path */
            }
            printf(" %c ", ch);
        }
        printf("%s\n", hasWall(m, r, m->size - 1, WALL_RIGHT) ? "|" : " ");
    }

    /* Bottom wall of last row */
    printf("   ");
    for (int c = 0; c < m->size; c++) {
        printf("+%s", hasWall(m, m->size - 1, c, WALL_BOTTOM) ? "---" : "   ");
    }
    printf("+\n");
    printf("Legend: A=Start, B=Exit, S=Spider, .=Stack Path, X=Popped Dead End\n");
}
