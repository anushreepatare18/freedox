#ifndef STACK_H
#define STACK_H

#include <stdbool.h>

#define MAX_STACK_SIZE 400

typedef struct {
    int row;
    int col;
} CellCoord;

typedef struct {
    CellCoord items[MAX_STACK_SIZE];
    int top;
    int totalPushes;
    int totalPops;
} Stack;

/* Core Stack Operations (Array-based) */
void initStack(Stack *s);
bool isStackEmpty(const Stack *s);
bool isStackFull(const Stack *s);
int getStackSize(const Stack *s);
bool push(Stack *s, CellCoord cell);
bool pop(Stack *s, CellCoord *outCell);
bool peek(const Stack *s, CellCoord *outCell);
void clearStack(Stack *s);
void printStack(const Stack *s);

#endif /* STACK_H */
