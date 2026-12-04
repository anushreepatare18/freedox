#ifndef MAZE_H
#define MAZE_H

#include "stack.h"
#include <stdbool.h>

#define MAX_MAZE_SIZE 15

/* Wall bitmasks for each cell */
#define WALL_TOP    0x01
#define WALL_RIGHT  0x02
#define WALL_BOTTOM 0x04
#define WALL_LEFT   0x08
#define WALL_ALL    0x0F

typedef enum {
    STEP_INIT = 0,
    STEP_PUSHED,
    STEP_POPPED,
    STEP_SOLVED,
    STEP_NO_PATH
} StepStatus;

typedef struct {
    int size; /* N x N square maze */
    unsigned char walls[MAX_MAZE_SIZE][MAX_MAZE_SIZE];
    bool visited[MAX_MAZE_SIZE][MAX_MAZE_SIZE];
    bool popped[MAX_MAZE_SIZE][MAX_MAZE_SIZE];
    CellCoord start; /* A */
    CellCoord exit;  /* B */
    CellCoord spider;
    int moves;
    int deadEnds;
    bool initialized;
    bool finished;
    bool solved;
} Maze;

typedef struct {
    StepStatus status;
    CellCoord affected;
    CellCoord spiderPos;
    char message[128];
} StepResult;

/* Create / Initialize */
void createEmptyMaze(Maze *m, int size, bool allWalled);
void generateRandomMaze(Maze *m, int size, unsigned int seed);
void loadPresetMaze(Maze *m, int presetId);

/* Read / Display */
void printMazeASCII(const Maze *m, const Stack *s);
bool hasWall(const Maze *m, int r, int c, unsigned char wallDir);

/* Update */
bool toggleWall(Maze *m, int r, int c, unsigned char wallDir);
bool setWall(Maze *m, int r, int c, unsigned char wallDir, bool present);
bool setStartCell(Maze *m, int r, int c);
bool setExitCell(Maze *m, int r, int c);

/* Delete / Reset */
void resetMazeRun(Maze *m, Stack *s);
void clearAllWalls(Maze *m);

/* DFS + Backtracking Solver */
void initSolver(Maze *m, Stack *s);
StepResult stepSolver(Maze *m, Stack *s);
StepResult manualPopStep(Maze *m, Stack *s);
StepResult solveAll(Maze *m, Stack *s, int maxSteps);

#endif /* MAZE_H */
