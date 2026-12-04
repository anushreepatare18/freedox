#define _WIN32_WINNT 0x0601
#include <winsock2.h>
#include <ws2tcpip.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "stack.h"
#include "maze.h"

#pragma comment(lib, "ws2_32.lib")

static Maze gMaze;
static Stack gStack;
static StepResult gLastStep;

static void sendResponse(SOCKET client, const char *status, const char *contentType, const char *body, int bodyLen) {
    char header[512];
    int hlen = snprintf(header, sizeof(header),
        "HTTP/1.1 %s\r\n"
        "Content-Type: %s\r\n"
        "Content-Length: %d\r\n"
        "Access-Control-Allow-Origin: *\r\n"
        "Cache-Control: no-store\r\n"
        "Connection: close\r\n\r\n",
        status, contentType, bodyLen);
    send(client, header, hlen, 0);
    if (body && bodyLen > 0) {
        send(client, body, bodyLen, 0);
    }
}

static void sendFile(SOCKET client, const char *path, const char *contentType) {
    FILE *f = fopen(path, "rb");
    if (!f) {
        const char *notFound = "404 Not Found";
        sendResponse(client, "404 Not Found", "text/plain", notFound, (int)strlen(notFound));
        return;
    }
    fseek(f, 0, SEEK_END);
    long sz = ftell(f);
    fseek(f, 0, SEEK_SET);
    char *buf = (char *)malloc((size_t)sz + 1);
    if (!buf) {
        fclose(f);
        return;
    }
    fread(buf, 1, (size_t)sz, f);
    fclose(f);
    sendResponse(client, "200 OK", contentType, buf, (int)sz);
    free(buf);
}

static int getQueryInt(const char *query, const char *key, int defVal) {
    if (!query) return defVal;
    char pat[64];
    snprintf(pat, sizeof(pat), "%s=", key);
    const char *p = strstr(query, pat);
    if (!p) return defVal;
    return atoi(p + strlen(pat));
}

static void serializeStateJSON(char *out, size_t maxLen) {
    size_t pos = 0;
    pos += (size_t)snprintf(out + pos, maxLen - pos,
        "{\"size\":%d,\"start\":[%d,%d],\"exit\":[%d,%d],\"spider\":[%d,%d],"
        "\"moves\":%d,\"deadEnds\":%d,\"initialized\":%s,\"finished\":%s,\"solved\":%s,"
        "\"lastStatus\":%d,\"lastMessage\":\"%s\",\"walls\":[",
        gMaze.size,
        gMaze.start.row, gMaze.start.col,
        gMaze.exit.row, gMaze.exit.col,
        gMaze.spider.row, gMaze.spider.col,
        gMaze.moves, gMaze.deadEnds,
        gMaze.initialized ? "true" : "false",
        gMaze.finished ? "true" : "false",
        gMaze.solved ? "true" : "false",
        (int)gLastStep.status, gLastStep.message);

    for (int r = 0; r < gMaze.size; r++) {
        pos += (size_t)snprintf(out + pos, maxLen - pos, "[");
        for (int c = 0; c < gMaze.size; c++) {
            pos += (size_t)snprintf(out + pos, maxLen - pos, "%d%s",
                (int)gMaze.walls[r][c], (c < gMaze.size - 1) ? "," : "");
        }
        pos += (size_t)snprintf(out + pos, maxLen - pos, "]%s", (r < gMaze.size - 1) ? "," : "");
    }

    pos += (size_t)snprintf(out + pos, maxLen - pos, "],\"visited\":[");
    for (int r = 0; r < gMaze.size; r++) {
        pos += (size_t)snprintf(out + pos, maxLen - pos, "[");
        for (int c = 0; c < gMaze.size; c++) {
            pos += (size_t)snprintf(out + pos, maxLen - pos, "%s%s",
                gMaze.visited[r][c] ? "true" : "false", (c < gMaze.size - 1) ? "," : "");
        }
        pos += (size_t)snprintf(out + pos, maxLen - pos, "]%s", (r < gMaze.size - 1) ? "," : "");
    }

    pos += (size_t)snprintf(out + pos, maxLen - pos, "],\"popped\":[");
    for (int r = 0; r < gMaze.size; r++) {
        pos += (size_t)snprintf(out + pos, maxLen - pos, "[");
        for (int c = 0; c < gMaze.size; c++) {
            pos += (size_t)snprintf(out + pos, maxLen - pos, "%s%s",
                gMaze.popped[r][c] ? "true" : "false", (c < gMaze.size - 1) ? "," : "");
        }
        pos += (size_t)snprintf(out + pos, maxLen - pos, "]%s", (r < gMaze.size - 1) ? "," : "");
    }

    pos += (size_t)snprintf(out + pos, maxLen - pos, "],\"stack\":[");
    for (int i = 0; i <= gStack.top; i++) {
        pos += (size_t)snprintf(out + pos, maxLen - pos, "[%d,%d]%s",
            gStack.items[i].row, gStack.items[i].col, (i < gStack.top) ? "," : "");
    }
    pos += (size_t)snprintf(out + pos, maxLen - pos, "],\"totalPushes\":%d,\"totalPops\":%d}",
        gStack.totalPushes, gStack.totalPops);
}

static void handleRequest(SOCKET client, const char *req) {
    char method[16] = {0}, fullPath[256] = {0};
    sscanf(req, "%15s %255s", method, fullPath);

    char *qmark = strchr(fullPath, '?');
    const char *query = NULL;
    if (qmark) {
        *qmark = '\0';
        query = qmark + 1;
    }

    if (strcmp(fullPath, "/") == 0 || strcmp(fullPath, "/index.html") == 0) {
        sendFile(client, "index.html", "text/html; charset=utf-8");
        return;
    }
    if (strcmp(fullPath, "/styles.css") == 0) {
        sendFile(client, "styles.css", "text/css; charset=utf-8");
        return;
    }
    if (strcmp(fullPath, "/app.js") == 0) {
        sendFile(client, "app.js", "application/javascript; charset=utf-8");
        return;
    }

    if (strncmp(fullPath, "/api/", 5) == 0) {
        if (strcmp(fullPath, "/api/generate") == 0) {
            int sz = getQueryInt(query, "size", 6);
            generateRandomMaze(&gMaze, sz, 0);
            resetMazeRun(&gMaze, &gStack);
            memset(&gLastStep, 0, sizeof(gLastStep));
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Generated %dx%d maze", gMaze.size, gMaze.size);
        } else if (strcmp(fullPath, "/api/preset") == 0) {
            int id = getQueryInt(query, "id", 1);
            loadPresetMaze(&gMaze, id);
            resetMazeRun(&gMaze, &gStack);
            memset(&gLastStep, 0, sizeof(gLastStep));
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Loaded preset maze #%d", id);
        } else if (strcmp(fullPath, "/api/init") == 0) {
            initSolver(&gMaze, &gStack);
            gLastStep.status = STEP_INIT;
            snprintf(gLastStep.message, sizeof(gLastStep.message),
                     "PUSH A (%d,%d): Spider at entrance", gMaze.start.row, gMaze.start.col);
        } else if (strcmp(fullPath, "/api/step") == 0) {
            gLastStep = stepSolver(&gMaze, &gStack);
        } else if (strcmp(fullPath, "/api/pop") == 0) {
            gLastStep = manualPopStep(&gMaze, &gStack);
        } else if (strcmp(fullPath, "/api/reset") == 0) {
            resetMazeRun(&gMaze, &gStack);
            memset(&gLastStep, 0, sizeof(gLastStep));
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Maze reset. Ready to start!");
        } else if (strcmp(fullPath, "/api/wall") == 0) {
            int r = getQueryInt(query, "r", 0);
            int c = getQueryInt(query, "c", 0);
            int dir = getQueryInt(query, "dir", 1);
            toggleWall(&gMaze, r, c, (unsigned char)dir);
            resetMazeRun(&gMaze, &gStack);
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Updated wall at (%d,%d)", r, c);
        } else if (strcmp(fullPath, "/api/start") == 0) {
            int r = getQueryInt(query, "r", 0);
            int c = getQueryInt(query, "c", 0);
            setStartCell(&gMaze, r, c);
            resetMazeRun(&gMaze, &gStack);
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Moved Start A to (%d,%d)", r, c);
        } else if (strcmp(fullPath, "/api/exit") == 0) {
            int r = getQueryInt(query, "r", 0);
            int c = getQueryInt(query, "c", 0);
            setExitCell(&gMaze, r, c);
            resetMazeRun(&gMaze, &gStack);
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Moved Exit B to (%d,%d)", r, c);
        } else if (strcmp(fullPath, "/api/clearwalls") == 0) {
            clearAllWalls(&gMaze);
            resetMazeRun(&gMaze, &gStack);
            snprintf(gLastStep.message, sizeof(gLastStep.message), "Cleared all inner walls");
        }

        char *json = (char *)malloc(32768);
        if (json) {
            serializeStateJSON(json, 32768);
            sendResponse(client, "200 OK", "application/json", json, (int)strlen(json));
            free(json);
        }
        return;
    }

    const char *nf = "Not Found";
    sendResponse(client, "404 Not Found", "text/plain", nf, (int)strlen(nf));
}

int main(int argc, char **argv) {
    int port = 8080;
    if (argc > 1) port = atoi(argv[1]);

    loadPresetMaze(&gMaze, 1);
    initStack(&gStack);
    snprintf(gLastStep.message, sizeof(gLastStep.message), "Ready! Click Step or Auto Play to free the spider.");

    WSADATA wsa;
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) {
        printf("WSAStartup failed.\n");
        return 1;
    }

    SOCKET serverSock = socket(AF_INET, SOCK_STREAM, 0);
    if (serverSock == INVALID_SOCKET) {
        printf("Socket creation failed.\n");
        WSACleanup();
        return 1;
    }

    int opt = 1;
    setsockopt(serverSock, SOL_SOCKET, SO_REUSEADDR, (const char *)&opt, sizeof(opt));

    struct sockaddr_in addr;
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons((u_short)port);

    if (bind(serverSock, (struct sockaddr *)&addr, sizeof(addr)) == SOCKET_ERROR) {
        printf("Bind failed on port %d.\n", port);
        closesocket(serverSock);
        WSACleanup();
        return 1;
    }

    listen(serverSock, 16);
    printf("Freedox C Server running at http://localhost:%d\n", port);
    fflush(stdout);

    while (1) {
        SOCKET client = accept(serverSock, NULL, NULL);
        if (client == INVALID_SOCKET) continue;
        char buf[2048];
        int n = recv(client, buf, sizeof(buf) - 1, 0);
        if (n > 0) {
            buf[n] = '\0';
            handleRequest(client, buf);
        }
        closesocket(client);
    }

    closesocket(serverSock);
    WSACleanup();
    return 0;
}
