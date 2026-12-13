/* hmi-server: the line HMI's backend on QNX (contract: hmi/CONTRACT.md).
 *
 *   GET  /api/state    one JSON snapshot of the line
 *   GET  /api/events   Server-Sent Events: one `state` event per change, at most 20 per second
 *                      and at least one per second
 *   GET  /api/config   line geometry from config/line.conf
 *   POST /api/command  body `box`, `start`, `slowdown=1` or `slowdown=0`; written to /dev/plc
 *   POST /api/start    same as the command `start`
 *   GET  /<file>       static files from the HMI folder (`/` -> index.html)
 *
 * Reads the shared line block only; commands go through /dev/plc like a shell's.
 * Runs as its own user (-u, default plchmi; root keeps it root): it maps the block and opens
 * /dev/plc for writing as root, then drops to that user before it answers anyone, so the
 * code that parses HTTP never runs as root. The commands it accepts are the four below.
 * Plain C, no libraries, a thread per connection.
 * usage: hmi-server [-b bind-address] [-p port] [-r hmi-folder] [-u user]
 *        (default 127.0.0.1:8080, ./hmi, plchmi) */
#include "line.h"
#include <arpa/inet.h>
#include <grp.h>
#include <pwd.h>
#include <limits.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <signal.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/stat.h>

#define REQ_MAX 4096
#define JSON_MAX 8192

static int devfd = -1;   /* /dev/plc, write only, opened before the drop */
static struct line_state *s;
static const char *root = "hmi";

static int send_all(int fd, const char *b, size_t n)
{
    while (n) {
        ssize_t w = send(fd, b, n, 0);
        if (w < 0) { if (errno == EINTR) continue; return -1; }
        b += w;
        n -= (size_t)w;
    }
    return 0;
}

static int reply(int fd, int code, const char *reason, const char *type, const char *body, size_t bl, int keep)
{
    char hdr[512];
    int h = snprintf(hdr, sizeof hdr,
                     "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %zu\r\n"
                     "Cache-Control: no-store\r\nConnection: %s\r\n\r\n",
                     code, reason, type, bl, keep ? "keep-alive" : "close");
    if (send_all(fd, hdr, (size_t)h) < 0) return -1;
    return send_all(fd, body, bl);
}

static void esc(const char *in, char *out, size_t n)
{
    size_t o = 0;
    for (; *in && o + 7 < n; in++) {
        unsigned char c = (unsigned char)*in;
        if (c == '"' || c == '\\') { out[o++] = '\\'; out[o++] = (char)c; }
        else if (c < 0x20) o += (size_t)snprintf(out + o, n - o, "\\u%04x", c);
        else out[o++] = (char)c;
    }
    out[o] = 0;
}

/* The state document without t_ms (so a change can be detected), into b. */
static size_t state_body(char *b, size_t cap)
{
    size_t o = 0;
#define P(...) do { if (o < cap) o += (size_t)snprintf(b + o, cap - o, __VA_ARGS__); } while (0)
    int plc = s->plc_state;
    if (plc != PLC_FAULT && s->plc_pid > 0 && kill(s->plc_pid, 0) == -1 && errno == ESRCH) plc = PLC_FAULT;
    if (s->sup_pid > 0 && s->sup_state == SUP_RESTARTING && plc != PLC_RUNNING) plc = PLC_TRANSITIONING;
    char prog[sizeof s->program * 2], last[sizeof s->sup_last * 2], text[LINE_EVLEN * 2];
    esc(s->program, prog, sizeof prog);
    /* hmi-server runs as plchmi, so probing root's linesup gives EPERM: that still means it exists */
    int supervised = s->sup_pid > 0 && (kill(s->sup_pid, 0) == 0 || errno == EPERM);
    esc(supervised ? s->sup_last : "not supervised", last, sizeof last);
    P("\"plc\":{\"state\":\"%s\",\"program\":\"%s\",\"scan_period_us\":%u,\"last_scan_us\":%u,\"overruns\":%u},",
      plc_state_name(plc), plc == PLC_FAULT ? "" : prog, plc == PLC_RUNNING ? s->scan_period_us : 0,
      s->last_scan_us, s->overruns);
    P("\"belt\":{\"running\":%s,\"pos_mm\":%.1f,\"speed_mm_s\":%.1f,\"encoder_counts\":%u},",
      s->motor_out ? "true" : "false", s->belt_pos_mm, s->speed_mm_s, s->encoder);
    P("\"sensors\":{\"arrival\":%s,\"gate\":%s},", s->arrival ? "true" : "false", s->gate_beam ? "true" : "false");
    P("\"real_beams\":{\"arrival\":%s,\"gate\":%s,\"arrival_breaks\":%u,\"gate_breaks\":%u},",
      s->real_arrival ? "true" : "false", s->real_gate ? "true" : "false", s->real_arrival_breaks, s->real_gate_breaks);
    if (s->gate_fired_valid)
        P("\"gate\":{\"cmd\":\"%s\",\"fired_at_mm\":%.1f},", s->gate_out ? "divert" : "home", s->gate_fired_at_mm);
    else
        P("\"gate\":{\"cmd\":\"%s\",\"fired_at_mm\":null},", s->gate_out ? "divert" : "home");
    P("\"boxes\":[");
    unsigned first = s->box_seq > LINE_NBOX ? s->box_seq - LINE_NBOX : 0;
    for (unsigned i = first; i < s->box_seq; i++) {
        struct line_box *x = &s->boxes[i % LINE_NBOX];
        char fa[24] = "null", bp[sizeof x->program * 2];
        esc(x->program, bp, sizeof bp);
        if (x->has_fire && x->has_beam) snprintf(fa, sizeof fa, "%.1f", x->fired_at_mm);
        /* lane: on the belt, pushed into the chute by the gate, or gone off the belt end */
        const char *lane = x->on_belt ? "belt" : x->result == BOX_DIVERTED ? "chute" : "off_end";
        P("%s{\"id\":%d,\"pos_mm\":%.1f,\"result\":\"%s\",\"fired_at_mm\":%s,\"program\":\"%s\",\"lane\":\"%s\"}",
          i > first ? "," : "", x->id, x->pos_mm, box_result_name(x->result), fa, bp, lane);
    }
    P("],\"supervisor\":{\"state\":\"%s\",\"restarts\":%u,\"last_event\":\"%s\"},",
      supervised ? sup_state_name(s->sup_state) : s->safe_latch ? "SAFE_STATE" : "OK", s->restarts, last);
    P("\"events\":[");
    line_ev_lock(s);
    unsigned es = s->ev_seq, n = es < 12 ? es : 12;
    for (unsigned i = es - n; i < es; i++) {
        struct line_event *e = &s->ev[i % LINE_NEV];
        esc(e->text, text, sizeof text);
        P("%s{\"t_ms\":%lld,\"text\":\"%s\"}", i > es - n ? "," : "", (long long)(e->t_ns / 1000000), text);
    }
    pthread_mutex_unlock(&s->ev_mx);
    P("]}");
#undef P
    return o < cap ? o : cap - 1;
}

static size_t state_json(char *out, size_t cap, const char *body)
{
    int n = snprintf(out, cap, "{\"t_ms\":%lld,%s", (long long)(line_now_ns() / 1000000), body);
    return n < 0 ? 0 : (size_t)n < cap ? (size_t)n : cap - 1;
}

static void serve_events(int fd)
{
    static const char hdr[] = "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\n"
                              "Connection: keep-alive\r\n\r\nretry: 1000\n\n";
    if (send_all(fd, hdr, sizeof hdr - 1) < 0) return;
    char body[JSON_MAX], last[JSON_MAX], doc[JSON_MAX + 64], ev[JSON_MAX + 128];
    last[0] = 0;
    int64_t last_send = 0;
    for (;;) {
        state_body(body, sizeof body);
        int64_t t = line_now_ns();
        /* a state event at least once a second: the page marks its values out of
         * date after a few seconds without one, and an SSE comment never reaches it */
        if (strcmp(body, last) || t - last_send > 1000000000LL) {
            state_json(doc, sizeof doc, body);
            int k = snprintf(ev, sizeof ev, "event: state\ndata: %s\n\n", doc);
            if (send_all(fd, ev, (size_t)k) < 0) return;
            memcpy(last, body, sizeof last);
            last_send = t;
        }
        usleep(50000);   /* at most 20 events per second */
    }
}

static const char *mime(const char *p)
{
    const char *e = strrchr(p, '.');
    if (!e) return "application/octet-stream";
    static const char *m[][2] = {
        { ".html", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" },
        { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" },
        { ".json", "application/json" }, { ".svg", "image/svg+xml" }, { ".png", "image/png" },
        { ".jpg", "image/jpeg" }, { ".ico", "image/x-icon" }, { ".woff2", "font/woff2" },
        { ".woff", "font/woff" }, { ".ttf", "font/ttf" }, { ".otf", "font/otf" }, { ".txt", "text/plain; charset=utf-8" },
    };
    for (size_t i = 0; i < sizeof m / sizeof m[0]; i++) if (!strcasecmp(e, m[i][0])) return m[i][1];
    return "application/octet-stream";
}

static void serve_file(int fd, const char *path, int keep)
{
    char rel[256];
    snprintf(rel, sizeof rel, "%s", strcmp(path, "/") ? path + 1 : "index.html");
    char *q = strchr(rel, '?');
    if (q) *q = 0;
    if (strstr(rel, "..") || rel[0] == '/' || rel[0] == 0) { reply(fd, 404, "Not Found", "text/plain", "not found\n", 10, keep); return; }
    char full[512];
    snprintf(full, sizeof full, "%s/%s", root, rel);
    struct stat st;
    int f = open(full, O_RDONLY);
    if (f < 0 || fstat(f, &st) < 0 || !S_ISREG(st.st_mode)) {
        if (f >= 0) close(f);
        reply(fd, 404, "Not Found", "text/plain", "not found\n", 10, keep);
        return;
    }
    char hdr[512];
    int h = snprintf(hdr, sizeof hdr, "HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %lld\r\n"
                     "Cache-Control: no-cache\r\nConnection: %s\r\n\r\n", mime(rel), (long long)st.st_size,
                     keep ? "keep-alive" : "close");
    if (send_all(fd, hdr, (size_t)h) == 0) {
        char buf[8192];
        ssize_t r;
        while ((r = read(f, buf, sizeof buf)) > 0) if (send_all(fd, buf, (size_t)r) < 0) break;
    }
    close(f);
}

static int command(const char *body)
{
    char cmd[32] = "";
    const char *p = strstr(body, "\"cmd\"");   /* {"cmd":"start"} or a plain body */
    if (p && (p = strchr(p + 5, '"'))) sscanf(p + 1, "%31[^\"]", cmd);
    else sscanf(body, " %31s", cmd);
    static const char *allowed[] = { "box", "start", "slowdown=1", "slowdown=0" };
    int ok = 0;
    for (size_t i = 0; i < sizeof allowed / sizeof allowed[0]; i++) if (!strcmp(cmd, allowed[i])) ok = 1;
    if (!ok) return -1;
    /* opened once at start, as root: the server's own user can't open /dev/plc */
    return devfd >= 0 && write(devfd, cmd, strlen(cmd)) == (ssize_t)strlen(cmd) ? 0 : -2;
}

static void handle(int fd, const char *method, const char *path, const char *body, int keep)
{
    char b[JSON_MAX], doc[JSON_MAX + 64];
    if (!strcmp(method, "GET") && !strcmp(path, "/api/state")) {
        state_body(b, sizeof b);
        size_t n = state_json(doc, sizeof doc, b);
        reply(fd, 200, "OK", "application/json", doc, n, keep);
    } else if (!strcmp(method, "GET") && !strcmp(path, "/api/config")) {
        const struct line_cfg *c = &s->cfg;
        int n = snprintf(doc, sizeof doc,
                         "{\"sensor_to_gate_mm\":%.1f,\"divert_window_mm\":%.1f,\"box_len_mm\":%.1f,\"belt_len_mm\":%.1f,"
                         "\"mm_per_count\":%g,\"nominal_speed_mm_s\":%.1f,\"box_start_mm\":%.1f,\"infeed_mm\":%.1f,"
                         "\"plant\":\"%s\",\"gate_swing_ms\":%.1f}",
                         c->sensor_to_gate_mm, c->divert_window_mm, c->box_len_mm, c->belt_len_mm, c->mm_per_count,
                         c->belt_speed_mm_s, c->box_start_mm, c->infeed_mm, line_plant_name(c), c->gate_swing_ms);
        reply(fd, 200, "OK", "application/json", doc, (size_t)n, keep);
    } else if (!strcmp(method, "POST") && (!strcmp(path, "/api/command") || !strcmp(path, "/api/start"))) {
        int rc = command(strcmp(path, "/api/start") ? body : "start");
        if (rc == 0) reply(fd, 200, "OK", "application/json", "{\"ok\":true}", 11, keep);
        else if (rc == -1) reply(fd, 400, "Bad Request", "application/json", "{\"ok\":false,\"error\":\"unknown command\"}", 38, keep);
        else reply(fd, 503, "Service Unavailable", "application/json", "{\"ok\":false,\"error\":\"line not running\"}", 39, keep);
    } else if (!strcmp(method, "GET") && !strncmp(path, "/api/", 5)) {
        reply(fd, 404, "Not Found", "application/json", "{\"ok\":false,\"error\":\"not found\"}", 32, keep);
    } else if (!strcmp(method, "GET")) {
        serve_file(fd, path, keep);
    } else {
        reply(fd, 405, "Method Not Allowed", "text/plain", "method not allowed\n", 19, 0);
    }
}

static void *conn_thread(void *arg)
{
    int fd = (int)(intptr_t)arg;
    int one = 1;
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
    char buf[REQ_MAX + 1];
    size_t have = 0;
    for (;;) {
        char *eoh;
        while (!(buf[have] = 0, eoh = strstr(buf, "\r\n\r\n"))) {
            if (have >= REQ_MAX) goto done;
            ssize_t r = recv(fd, buf + have, REQ_MAX - have, 0);
            if (r <= 0) goto done;
            have += (size_t)r;
        }
        char method[8] = "", path[256] = "";
        if (sscanf(buf, "%7s %255s", method, path) != 2) goto done;
        path[strcspn(path, "?#")] = 0;   /* route on the path only: /?live=1 is / */
        size_t hlen = (size_t)(eoh - buf) + 4, clen = 0;
        int keep = 1;
        for (char *l = strstr(buf, "\r\n"); l && l < eoh; l = strstr(l + 2, "\r\n")) {
            if (!strncasecmp(l + 2, "Content-Length:", 15)) {
                /* digits only and no larger than the buffer: strtoul would take
                 * "-1" as ULONG_MAX, and hlen + clen would wrap */
                const char *v = l + 17;
                while (*v == ' ' || *v == '\t') v++;
                errno = 0;
                unsigned long cl = (*v >= '0' && *v <= '9') ? strtoul(v, NULL, 10) : ULONG_MAX;
                if (errno || cl > REQ_MAX) goto done;
                clen = cl;
            }
            if (!strncasecmp(l + 2, "Connection:", 11) && strstr(l + 2, "close") && strstr(l + 2, "close") < strstr(l + 2, "\r\n"))
                keep = 0;
        }
        if (clen > REQ_MAX - hlen) goto done;
        while (have < hlen + clen) {
            ssize_t r = recv(fd, buf + have, REQ_MAX - have, 0);
            if (r <= 0) goto done;
            have += (size_t)r;
        }
        char body[REQ_MAX + 1];
        memcpy(body, buf + hlen, clen);
        body[clen] = 0;
        if (!strcmp(method, "GET") && !strcmp(path, "/api/events")) { serve_events(fd); goto done; }
        handle(fd, method, path, body, keep);
        if (!keep) goto done;
        memmove(buf, buf + hlen + clen, have - hlen - clen);
        have -= hlen + clen;
    }
done:
    close(fd);
    return NULL;
}

int main(int argc, char **argv)
{
    const char *bind_addr = "127.0.0.1", *user = "plchmi";
    int port = 8080, c;
    while ((c = getopt(argc, argv, "b:p:r:u:")) != -1) {
        if (c == 'b') bind_addr = optarg;
        else if (c == 'p') port = atoi(optarg);
        else if (c == 'r') root = optarg;
        else if (c == 'u') user = optarg;
        else { fprintf(stderr, "usage: %s [-b addr] [-p port] [-r hmi-folder] [-u user]\n", argv[0]); return 2; }
    }
    s = line_map(0);
    if (!s) return 1;
    struct sched_param sp = { .sched_priority = 10 };
    pthread_setschedparam(pthread_self(), SCHED_RR, &sp);
    signal(SIGPIPE, SIG_IGN);
    int ls = socket(AF_INET, SOCK_STREAM, 0);
    int one = 1;
    setsockopt(ls, SOL_SOCKET, SO_REUSEADDR, &one, sizeof one);
    struct sockaddr_in a = { 0 };
    a.sin_family = AF_INET;
    a.sin_port = htons((uint16_t)port);
    if (inet_pton(AF_INET, bind_addr, &a.sin_addr) != 1) { fprintf(stderr, "bad bind address %s\n", bind_addr); return 2; }
    if (bind(ls, (struct sockaddr *)&a, sizeof a) < 0 || listen(ls, 16) < 0) { perror("bind/listen"); return 1; }
    devfd = open(LINE_DEV, O_WRONLY | O_CLOEXEC);
    if (devfd < 0) perror("hmi-server: " LINE_DEV " (commands off)");
    if (strcmp(user, "root") && geteuid() == 0) {
        struct passwd *pw = getpwnam(user);
        if (!pw) { fprintf(stderr, "hmi-server: no user %s (qnx/deploy.sh creates it; -u root keeps root)\n", user); return 1; }
        gid_t g = pw->pw_gid;
        if (setgroups(1, &g) == -1 || setgid(g) == -1 || setuid(pw->pw_uid) == -1) { perror("hmi-server: drop to its user"); return 1; }
        if (access("/dev/secpolgenerate", F_OK) && setuid(0) == 0) { fprintf(stderr, "hmi-server: still able to become root, stopping\n"); return 1; }
        printf("hmi-server: running as %s (uid %d)\n", user, (int)getuid());
    }
    printf("hmi-server: http://%s:%d/ (static files from %s)\n", bind_addr, port, root);
    fflush(stdout);
    for (;;) {
        int fd = accept(ls, NULL, NULL);
        if (fd < 0) { if (errno != EINTR) perror("accept"); continue; }
        pthread_attr_t pa;
        pthread_attr_init(&pa);
        pthread_attr_setstacksize(&pa, 256 * 1024);
        pthread_attr_setdetachstate(&pa, PTHREAD_CREATE_DETACHED);
        pthread_t t;
        if (pthread_create(&t, &pa, conn_thread, (void *)(intptr_t)fd) != 0) close(fd);
        pthread_attr_destroy(&pa);
    }
}
