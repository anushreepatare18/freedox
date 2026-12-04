#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <assert.h>
#include "stack.h"
#include "maze.h"

/* Saved maze slots for CRUD demonstration */
#define MAX_SAVED_MAZES 5
typedef struct {
    bool used;
    char name[32];
    Maze maze;
} SavedMazeSlot;

static SavedMazeSlot savedSlots[MAX_SAVED_MAZES];

static void printBanner(void) {
    printf("\n====================================================\n");
    printf("   FREEDOX (Free the Spider) - Stack DFS in C\n");
    printf("====================================================\n");
}

static void printFinalSummary(const Maze *m, const Stack *s) {
    printf("\n--- FREEDOX RUN SUMMARY ---\n");
    printf("Status      : %s\n", m->solved ? "SPIDER IS FREE! (Solved)" : "No Path Found");
    printf("Total Moves : %d\n", m->moves);
    printf("Dead Ends   : %d (Popped cells)\n", m->deadEnds);
    printf("Path Length : %d cells\n", getStackSize(s));
    if (m->solved && !isStackEmpty(s)) {
        printf("Final Path  : ");
        for (int i = 0; i <= s->top; i++) {
            printf("(%d,%d)%s", s->items[i].row, s->items[i].col,
                   (i < s->top) ? " -> " : "");
        }
        printf("\n");
    }
    printf("---------------------------\n");
}

/* Automated Test Suite demonstrating different inputs & CRUD */
static int runAutomatedTests(void) {
    printf("\n=== RUNNING FREEDOX AUTOMATED TEST SUITE ===\n");

    /* Test 1: Stack Operations (Push, Peek, Pop, Empty, Overflow) */
    Stack s;
    initStack(&s);
    assert(isStackEmpty(&s));
    assert(getStackSize(&s) == 0);

    assert(push(&s, (CellCoord){0, 0}));
    assert(push(&s, (CellCoord){0, 1}));
    assert(push(&s, (CellCoord){1, 1}));
    assert(getStackSize(&s) == 3);

    CellCoord top;
    assert(peek(&s, &top) && top.row == 1 && top.col == 1);

    CellCoord popped;
    assert(pop(&s, &popped) && popped.row == 1 && popped.col == 1);
    assert(getStackSize(&s) == 2);

    clearStack(&s);
    assert(isStackEmpty(&s));
    assert(!pop(&s, &popped));
    printf("[PASS] Test 1: Stack Push/Pop/Peek/Clear/Underflow\n");

    /* Test 2: Preset 5x5 Classic Maze with Dead Ends */
    Maze m;
    loadPresetMaze(&m, 1);
    initSolver(&m, &s);
    StepResult res = solveAll(&m, &s, 500);
    assert(res.status == STEP_SOLVED);
    assert(m.solved == true);
    assert(m.deadEnds > 0); /* Classic maze has dead ends like (2,1) */
    printf("[PASS] Test 2: 5x5 Classic Maze Solved! Moves=%d, DeadEnds=%d, PathLen=%d\n",
           m.moves, m.deadEnds, getStackSize(&s));

    /* Test 3: Random 8x8 Generated Maze */
    generateRandomMaze(&m, 8, 2026);
    initSolver(&m, &s);
    res = solveAll(&m, &s, 1000);
    assert(res.status == STEP_SOLVED);
    assert(m.solved == true);
    printf("[PASS] Test 3: 8x8 Random Maze Solved! Moves=%d, DeadEnds=%d, PathLen=%d\n",
           m.moves, m.deadEnds, getStackSize(&s));

    /* Test 4: Maze CRUD (Create empty, Update walls to block exit -> NO_PATH, Update wall to open -> SOLVED) */
    createEmptyMaze(&m, 4, true); /* All walls closed */
    setStartCell(&m, 3, 0);
    setExitCell(&m, 0, 3);
    initSolver(&m, &s);
    res = solveAll(&m, &s, 200);
    assert(res.status == STEP_NO_PATH);
    assert(m.solved == false);

    /* Now clear walls (Delete walls) and verify solvable */
    clearAllWalls(&m);
    initSolver(&m, &s);
    res = solveAll(&m, &s, 200);
    assert(res.status == STEP_SOLVED);
    assert(m.solved == true);
    printf("[PASS] Test 4: Maze CRUD (Blocked vs Open) verified!\n");

    printf("=== ALL 4 TEST SUITES PASSED ===\n\n");
    return 0;
}

static unsigned char parseWallDir(int choice) {
    switch (choice) {
        case 1: return WALL_TOP;
        case 2: return WALL_RIGHT;
        case 3: return WALL_BOTTOM;
        case 4: return WALL_LEFT;
        default: return 0;
    }
}

static void stackOperationsMenu(Maze *m, Stack *s) {
    int ch = -1;
    while (ch != 0) {
        printf("\n--- Stack Operations Submenu ---\n");
        printf("1. PUSH cell (r, c)\n");
        printf("2. POP top cell\n");
        printf("3. PEEK top cell\n");
        printf("4. Display Stack\n");
        printf("5. Clear Stack\n");
        printf("0. Back to Main Menu\n");
        printf("Choice: ");
        if (scanf("%d", &ch) != 1) { while (getchar() != '\n'); continue; }

        if (ch == 1) {
            int r, c;
            printf("Enter row and col (0 to %d): ", m->size - 1);
            if (scanf("%d %d", &r, &c) == 2 && r >= 0 && r < m->size && c >= 0 && c < m->size) {
                if (push(s, (CellCoord){r, c})) {
                    printf("PUSH (%d, %d) succeeded. Stack size = %d\n", r, c, getStackSize(s));
                } else {
                    printf("Stack Overflow!\n");
                }
            } else {
                printf("Invalid coordinates.\n");
            }
        } else if (ch == 2) {
            CellCoord out;
            if (pop(s, &out)) {
                printf("POP (%d, %d) succeeded. Stack size = %d\n", out.row, out.col, getStackSize(s));
            } else {
                printf("Stack Underflow! Stack is empty.\n");
            }
        } else if (ch == 3) {
            CellCoord out;
            if (peek(s, &out)) {
                printf("PEEK -> TOP is (%d, %d)\n", out.row, out.col);
            } else {
                printf("Stack is empty.\n");
            }
        } else if (ch == 4) {
            printStack(s);
        } else if (ch == 5) {
            clearStack(s);
            printf("Stack cleared.\n");
        }
    }
}

static void savedMazeCRUDMenu(Maze *m, Stack *s) {
    int ch = -1;
    while (ch != 0) {
        printf("\n--- Saved Maze Slots (CRUD) ---\n");
        for (int i = 0; i < MAX_SAVED_MAZES; i++) {
            printf("Slot %d: %s\n", i + 1, savedSlots[i].used ? savedSlots[i].name : "[Empty]");
        }
        printf("1. CREATE / Save current maze to slot\n");
        printf("2. READ / Load maze from slot\n");
        printf("3. UPDATE / Rename slot\n");
        printf("4. DELETE slot\n");
        printf("0. Back\n");
        printf("Choice: ");
        if (scanf("%d", &ch) != 1) { while (getchar() != '\n'); continue; }

        if (ch >= 1 && ch <= 4) {
            int slot;
            printf("Enter slot number (1-%d): ", MAX_SAVED_MAZES);
            if (scanf("%d", &slot) != 1 || slot < 1 || slot > MAX_SAVED_MAZES) {
                printf("Invalid slot.\n");
                continue;
            }
            slot--;
            if (ch == 1) {
                printf("Enter name (no spaces): ");
                scanf("%31s", savedSlots[slot].name);
                savedSlots[slot].maze = *m;
                savedSlots[slot].used = true;
                printf("Saved maze to slot %d (%s).\n", slot + 1, savedSlots[slot].name);
            } else if (ch == 2) {
                if (!savedSlots[slot].used) {
                    printf("Slot is empty.\n");
                } else {
                    *m = savedSlots[slot].maze;
                    resetMazeRun(m, s);
                    printf("Loaded maze '%s' from slot %d.\n", savedSlots[slot].name, slot + 1);
                }
            } else if (ch == 3) {
                if (!savedSlots[slot].used) {
                    printf("Slot is empty.\n");
                } else {
                    printf("Enter new name (no spaces): ");
                    scanf("%31s", savedSlots[slot].name);
                    printf("Renamed slot %d.\n", slot + 1);
                }
            } else if (ch == 4) {
                savedSlots[slot].used = false;
                savedSlots[slot].name[0] = '\0';
                printf("Deleted slot %d.\n", slot + 1);
            }
        }
    }
}

int main(int argc, char **argv) {
    if (argc > 1 && strcmp(argv[1], "--test") == 0) {
        return runAutomatedTests();
    }

    Maze maze;
    Stack stack;
    loadPresetMaze(&maze, 1);
    initStack(&stack);

    printBanner();

    int choice = -1;
    while (choice != 0) {
        printf("\n=== MAIN MENU ===\n");
        printf("1. CREATE: Generate Random Maze (NxN) or Load Preset\n");
        printf("2. READ:   Display Current Maze & Stack\n");
        printf("3. UPDATE: Toggle Wall / Set Start A / Set Exit B\n");
        printf("4. DELETE: Reset Run / Clear All Walls\n");
        printf("5. STACK:  Manual Stack Operations (Push/Pop/Peek)\n");
        printf("6. SOLVE:  Step-by-Step DFS Solver\n");
        printf("7. SOLVE:  Auto-Solve Full Maze with Trace\n");
        printf("8. SLOTS:  Saved Maze Slots (CRUD)\n");
        printf("9. TEST:   Run Automated Test Suite\n");
        printf("0. Exit\n");
        printf("Enter choice: ");

        if (scanf("%d", &choice) != 1) {
            while (getchar() != '\n');
            printf("Invalid input. Please enter a number.\n");
            continue;
        }

        switch (choice) {
            case 1: {
                int sub;
                printf("1=Random Maze, 2=Preset Classic 5x5, 3=Preset 4x4, 4=Preset 7x7: ");
                if (scanf("%d", &sub) == 1) {
                    if (sub == 1) {
                        int sz;
                        printf("Enter grid size (3 to %d): ", MAX_MAZE_SIZE);
                        if (scanf("%d", &sz) == 1) {
                            generateRandomMaze(&maze, sz, 0);
                            initStack(&stack);
                            printf("Generated %dx%d random solvable maze.\n", maze.size, maze.size);
                        }
                    } else {
                        loadPresetMaze(&maze, sub - 1);
                        initStack(&stack);
                        printf("Loaded preset maze.\n");
                    }
                    printMazeASCII(&maze, &stack);
                }
                break;
            }
            case 2:
                printMazeASCII(&maze, &stack);
                printStack(&stack);
                break;
            case 3: {
                int sub;
                printf("1=Toggle Wall, 2=Set Start A, 3=Set Exit B: ");
                if (scanf("%d", &sub) == 1) {
                    int r, c;
                    printf("Enter row col (0..%d): ", maze.size - 1);
                    if (scanf("%d %d", &r, &c) == 2) {
                        if (sub == 1) {
                            int dir;
                            printf("Wall direction (1=Top, 2=Right, 3=Bottom, 4=Left): ");
                            if (scanf("%d", &dir) == 1) {
                                if (toggleWall(&maze, r, c, parseWallDir(dir))) {
                                    printf("Toggled wall at (%d,%d).\n", r, c);
                                } else {
                                    printf("Cannot toggle outer boundary or invalid cell.\n");
                                }
                            }
                        } else if (sub == 2) {
                            if (setStartCell(&maze, r, c)) printf("Start A moved to (%d,%d).\n", r, c);
                            else printf("Invalid Start A position.\n");
                        } else if (sub == 3) {
                            if (setExitCell(&maze, r, c)) printf("Exit B moved to (%d,%d).\n", r, c);
                            else printf("Invalid Exit B position.\n");
                        }
                    }
                }
                break;
            }
            case 4: {
                int sub;
                printf("1=Reset Spider Run, 2=Clear All Inner Walls: ");
                if (scanf("%d", &sub) == 1) {
                    if (sub == 1) {
                        resetMazeRun(&maze, &stack);
                        printf("Maze run & stack reset.\n");
                    } else if (sub == 2) {
                        clearAllWalls(&maze);
                        resetMazeRun(&maze, &stack);
                        printf("All inner walls cleared.\n");
                    }
                }
                break;
            }
            case 5:
                stackOperationsMenu(&maze, &stack);
                break;
            case 6: {
                StepResult res = stepSolver(&maze, &stack);
                printf("\n[STEP] %s\n", res.message);
                printMazeASCII(&maze, &stack);
                printStack(&stack);
                if (maze.finished) printFinalSummary(&maze, &stack);
                break;
            }
            case 7: {
                initSolver(&maze, &stack);
                printf("\n[INIT] PUSH A (%d,%d)\n", maze.start.row, maze.start.col);
                while (!maze.finished) {
                    StepResult res = stepSolver(&maze, &stack);
                    printf("  -> %s\n", res.message);
                }
                printMazeASCII(&maze, &stack);
                printStack(&stack);
                printFinalSummary(&maze, &stack);
                break;
            }
            case 8:
                savedMazeCRUDMenu(&maze, &stack);
                break;
            case 9:
                runAutomatedTests();
                break;
            case 0:
                printf("Goodbye!\n");
                break;
            default:
                printf("Unknown option.\n");
        }
    }
    return 0;
}
