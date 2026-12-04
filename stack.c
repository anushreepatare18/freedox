#include "stack.h"
#include <stdio.h>

void initStack(Stack *s) {
    s->top = -1;
    s->totalPushes = 0;
    s->totalPops = 0;
}

bool isStackEmpty(const Stack *s) {
    return s->top < 0;
}

bool isStackFull(const Stack *s) {
    return s->top >= MAX_STACK_SIZE - 1;
}

int getStackSize(const Stack *s) {
    return s->top + 1;
}

bool push(Stack *s, CellCoord cell) {
    if (isStackFull(s)) {
        return false;
    }
    s->top++;
    s->items[s->top] = cell;
    s->totalPushes++;
    return true;
}

bool pop(Stack *s, CellCoord *outCell) {
    if (isStackEmpty(s)) {
        return false;
    }
    if (outCell != NULL) {
        *outCell = s->items[s->top];
    }
    s->top--;
    s->totalPops++;
    return true;
}

bool peek(const Stack *s, CellCoord *outCell) {
    if (isStackEmpty(s)) {
        return false;
    }
    if (outCell != NULL) {
        *outCell = s->items[s->top];
    }
    return true;
}

void clearStack(Stack *s) {
    s->top = -1;
}

void printStack(const Stack *s) {
    if (isStackEmpty(s)) {
        printf("[STACK] (empty)\n");
        return;
    }
    printf("[STACK] Size=%d (TOP -> BOTTOM):\n", getStackSize(s));
    for (int i = s->top; i >= 0; i--) {
        printf("  |%s (%d, %d)%s\n",
               (i == s->top) ? " TOP ->" : "       ",
               s->items[i].row,
               s->items[i].col,
               (i == 0) ? " [START A]" : "");
    }
}
