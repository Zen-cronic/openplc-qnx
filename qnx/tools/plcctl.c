// SPDX-License-Identifier: GPL-3.0-only
// plcctl: send one command (PING, STATUS, STOP, START, STATS) to the OpenPLC runtime's
// control socket and print the reply. Stands in for the Python web server on QNX.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

int main(int argc, char **argv)
{
    if (argc < 2)
    {
        fprintf(stderr, "usage: plcctl PING|STATUS|STOP|START|STATS [socket]\n");
        return 2;
    }
    const char *path = argc > 2 ? argv[2] : "/data/plc/run/plc_runtime.socket";
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un a = { .sun_family = AF_UNIX };
    strncpy(a.sun_path, path, sizeof(a.sun_path) - 1);
    if (fd < 0 || connect(fd, (struct sockaddr *)&a, sizeof(a)) < 0)
    {
        perror("connect");
        return 1;
    }
    char cmd[64];
    snprintf(cmd, sizeof(cmd), "%s\n", argv[1]);
    if (write(fd, cmd, strlen(cmd)) < 0) { perror("write"); return 1; }
    /* STATS replies run past one read; take everything up to a newline or EOF. */
    char buf[8192];
    size_t got = 0;
    ssize_t n;
    while (got < sizeof(buf) - 1 && (n = read(fd, buf + got, sizeof(buf) - 1 - got)) > 0)
    {
        got += (size_t)n;
        if (buf[got - 1] == '\n') break;
    }
    buf[got] = '\0';
    fputs(buf, stdout);
    close(fd);
    return got > 0 ? 0 : 1;
}
