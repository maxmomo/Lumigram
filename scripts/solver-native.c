/*
 * Native port of src/engine/solver.ts (same search, same results, ~10x faster), used by the
 * level generator only. The TypeScript solver stays the reference: the tests run it on every
 * level. Built on demand by scripts/solver-native.ts (gcc -O2).
 *
 * stdin (whitespace separated integers):
 *   cols rows maxNodes maxSolutions
 *   type[cells] param[cells]
 *   nSources   (cell dir color)*
 *   nTargets   (cell color)*
 *   nCrystals  (cell color)*
 *   nItems     (cellType color count)*
 *   nDarks     (cell)*
 *   nRelays    (sensorCell outCell dir)*
 *   nTurn      (cell)*        pre-placed pieces that turn
 * stdout:
 *   nodes exhausted nSolutions
 *   per solution: k (cell type param)*k   (beam order)
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { EMPTY = 0, WALL = 1, SOURCE = 2, TARGET = 3, CRYSTAL = 4, MIRROR = 5, PRISM = 6, FILTER = 7, MIRROR1 = 8,
       DICHROIC = 9, PORTAL = 10, SENSOR = 11, RELAY = 12, DARK = 13, RAINBOW = 14 };
#define UNREACHED 0xffff
#define MAXC 128
#define MAXT 32
#define MAXI 16
#define MAXSOL 1024

static const int DX[4] = {0, 1, 0, -1};
static const int DY[4] = {-1, 0, 1, 0};
static const int REFLECT[2][4] = {{1, 0, 3, 2}, {3, 2, 1, 0}};
static int MIRROR1T[4][4];

static int cols, rows, cells, n4;
static unsigned char type[MAXC], param[MAXC];
static int nS, sCell[MAXT], sDir[MAXT], sColor[MAXT];
static int nT, tCell[MAXT], tColor[MAXT];
static int nC, cCell[MAXT], cColor[MAXT];
static int targetOf[MAXC], crystalOf[MAXC];
static int nI, iCell[MAXI], iColor[MAXI], left[MAXI];
static int nD, dCell[MAXT], darkOf[MAXC];
static int nR, rOut[MAXT];
static int nTurn, turnCell[MAXT];
static unsigned char dMask[MAXT];

static int orientCount(int t) { return t == MIRROR || t == DICHROIC ? 2 : t == MIRROR1 ? 4 : 1; }
static int makeParam(int t, int o, int color) {
  return t == DICHROIC ? (o & 1) | (color << 1) : t == FILTER ? color : orientCount(t) > 1 ? o : 0;
}
static int depthMax;
static long long maxNodes, nodes;
static int maxSolutions, aborted;

static unsigned char out[MAXC * 4];
static unsigned short tim[3 * MAXC * 4];
static unsigned char tMask[MAXT], cMask[MAXT];
static int queue[MAXC * 4 + 4];

static int placed[64], nPlaced;
static int nSol, solLen[MAXSOL], solCell[MAXSOL][32], solType[MAXSOL][32], solParam[MAXSOL][32];

static void initMirror1(void) {
  for (int r = 0; r < 4; r++) {
    int line = r & 1, front = r >> 1;
    for (int d = 0; d < 4; d++) {
      int from = (d + 2) & 3;
      int sideA = from == 0 || from == (line ? 1 : 3);
      MIRROR1T[r][d] = (sideA == (front == 0)) ? REFLECT[line][d] : -1;
    }
  }
}

static void propagate(void) {
  memset(out, 0, n4);
  for (int i = 0; i < 3 * n4; i++) tim[i] = UNREACHED;
  memset(tMask, 0, sizeof tMask);
  memset(cMask, 0, sizeof cMask);
  memset(dMask, 0, sizeof dMask);
  for (int p = 0; p < 3; p++) {
    int bit = 1 << p, tOff = p * n4, head = 0, tail = 0;
    for (int s = 0; s < nS; s++) {
      if (!(sColor[s] & bit)) continue;
      int e = sCell[s] * 4 + sDir[s];
      if (out[e] & bit) continue;
      out[e] |= bit;
      tim[tOff + e] = 0;
      queue[tail++] = e;
    }
    while (head < tail) {
      int e = queue[head++], c = e >> 2, d = e & 3;
      int t = tim[tOff + e] + 1;
      int x = c % cols + DX[d], y = c / cols + DY[d];
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      int nc = y * cols + x, d1 = -1, d2 = -1;
      switch (type[nc]) {
        case WALL: case SOURCE: case RELAY: break;
        case TARGET: tMask[targetOf[nc]] |= bit; break;
        case DARK: dMask[darkOf[nc]] |= bit; break;
        case DICHROIC: d1 = ((param[nc] >> 1) & bit) ? REFLECT[param[nc] & 1][d] : d; break;
        case RAINBOW: d1 = p == 0 ? (d + 3) & 3 : p == 1 ? d : (d + 1) & 3; break;
        case PORTAL: {
          int eo = param[nc] * 4 + d;
          if (!(out[eo] & bit)) { out[eo] |= bit; tim[tOff + eo] = t; queue[tail++] = eo; }
          break;
        }
        case SENSOR: {
          int eo = rOut[param[nc]];
          if (!(out[eo] & bit)) { out[eo] |= bit; tim[tOff + eo] = t; queue[tail++] = eo; }
          break;
        }
        case CRYSTAL: cMask[crystalOf[nc]] |= bit; d1 = d; break;
        case MIRROR: d1 = REFLECT[param[nc]][d]; break;
        case MIRROR1: d1 = MIRROR1T[param[nc]][d]; break;
        case PRISM: d1 = (d + 1) & 3; d2 = (d + 3) & 3; break;
        case FILTER: if (param[nc] & bit) d1 = d; break;
        default: d1 = d;
      }
      if (d1 >= 0) {
        int e1 = nc * 4 + d1;
        if (!(out[e1] & bit)) { out[e1] |= bit; tim[tOff + e1] = t; queue[tail++] = e1; }
      }
      if (d2 >= 0) {
        int e2 = nc * 4 + d2;
        if (!(out[e2] & bit)) { out[e2] |= bit; tim[tOff + e2] = t; queue[tail++] = e2; }
      }
    }
  }
}

static int win(void) {
  for (int i = 0; i < nT; i++) if (tMask[i] != tColor[i]) return 0;
  for (int i = 0; i < nC; i++) if (cMask[i] != cColor[i]) return 0;
  for (int i = 0; i < nD; i++) if (dMask[i]) return 0;
  return 1;
}

static int litEmptyCells(int *list) {
  int n = 0;
  for (int e = 0; e < n4; e++) {
    if (!out[e]) continue;
    int c = e >> 2, d = e & 3;
    int x = c % cols + DX[d], y = c / cols + DY[d];
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    int nc = y * cols + x;
    if (type[nc] != EMPTY) continue;
    int dup = 0;
    for (int i = 0; i < n; i++) if (list[i] == nc) { dup = 1; break; }
    if (!dup) list[n++] = nc;
  }
  return n;
}

static int arrival(int c) {
  int best = UNREACHED, x = c % cols, y = c / cols;
  for (int d = 0; d < 4; d++) {
    int nx = x - DX[d], ny = y - DY[d];
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    int e = (ny * cols + nx) * 4 + d;
    if (!out[e]) continue;
    for (int p = 0; p < 3; p++) {
      int t = tim[p * n4 + e];
      if (t != UNREACHED && t + 1 < best) best = t + 1;
    }
  }
  return best;
}

static int earlyMask(int c, int before) {
  int m = 0, x = c % cols, y = c / cols;
  for (int d = 0; d < 4; d++) {
    int nx = x - DX[d], ny = y - DY[d];
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    int e = (ny * cols + nx) * 4 + d;
    if (!out[e]) continue;
    for (int p = 0; p < 3; p++)
      if ((out[e] & (1 << p)) && tim[p * n4 + e] + 1 < before) m |= 1 << p;
  }
  return m;
}

static unsigned char dist[MAXC * 4];
static int dq[MAXC * 8 + 16];
static unsigned char tReach[MAXT], cReach[MAXT];

static int turnsOk(int p, int t, int k) {
  int bit = 1 << p;
  memset(dist, 255, n4);
  int head = n4 + 4, tail = head;
  for (int e = 0; e < n4; e++)
    if ((out[e] & bit) && tim[p * n4 + e] + 1 >= t) { dist[e] = 0; dq[tail++] = e; }
  memset(tReach, 255, sizeof tReach);
  memset(cReach, 255, sizeof cReach);
  while (head < tail) {
    int e = dq[head++], dc = dist[e];
    if (dc > k) continue;
    int c = e >> 2, d = e & 3;
    int x = c % cols + DX[d], y = c / cols + DY[d];
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    int nc = y * cols + x, d1 = -1, d2 = -1, turn = 0;
    switch (type[nc]) {
      case TARGET: { int i = targetOf[nc]; if (dc < tReach[i]) tReach[i] = dc; continue; }
      case WALL: case SOURCE: continue;
      case CRYSTAL: { int i = crystalOf[nc]; if (dc < cReach[i]) cReach[i] = dc; d1 = d; break; }
      case DICHROIC: d1 = ((param[nc] >> 1) & bit) ? REFLECT[param[nc] & 1][d] : d; break;
      case RAINBOW: d1 = p == 0 ? (d + 3) & 3 : p == 1 ? d : (d + 1) & 3; break;
      case PORTAL: { int eo = param[nc] * 4 + d; if (dc < dist[eo]) { dist[eo] = dc; dq[--head] = eo; } continue; }
      case SENSOR: { int eo = rOut[param[nc]]; if (dc < dist[eo]) { dist[eo] = dc; dq[--head] = eo; } continue; }
      case RELAY: case DARK: continue;
      case MIRROR: d1 = REFLECT[param[nc]][d]; break;
      case MIRROR1: d1 = MIRROR1T[param[nc]][d]; break;
      case PRISM: d1 = (d + 1) & 3; d2 = (d + 3) & 3; break;
      case FILTER: if (param[nc] & bit) d1 = d; break;
      default: d1 = d; turn = 1;
    }
    if (d1 >= 0) { int e1 = nc * 4 + d1; if (dc < dist[e1]) { dist[e1] = dc; dq[--head] = e1; } }
    if (d2 >= 0) { int e2 = nc * 4 + d2; if (dc < dist[e2]) { dist[e2] = dc; dq[--head] = e2; } }
    if (turn && dc + 1 <= k) {
      for (int j = 1; j <= 3; j += 2) {
        int e3 = nc * 4 + ((d + j) & 3);
        if (dc + 1 < dist[e3]) { dist[e3] = dc + 1; dq[tail++] = e3; }
      }
    }
  }
  for (int i = 0; i < nT; i++)
    if ((tColor[i] & bit) && !(earlyMask(tCell[i], t) & bit) && tReach[i] > k) return 0;
  for (int i = 0; i < nC; i++)
    if ((cColor[i] & bit) && !(earlyMask(cCell[i], t) & bit) && cReach[i] > k) return 0;
  return 1;
}

static int viable(int t, int k) {
  int need = 0;
  for (int i = 0; i < nT; i++) {
    int early = earlyMask(tCell[i], t);
    if (early & ~tColor[i]) return 0;
    need |= tColor[i] & ~early;
  }
  for (int i = 0; i < nC; i++) {
    int early = earlyMask(cCell[i], t);
    if (early & ~cColor[i]) return 0;
    need |= cColor[i] & ~early;
  }
  for (int i = 0; i < nD; i++) if (earlyMask(dCell[i], t)) return 0;
  for (int p = 0; p < 3; p++)
    if ((need & (1 << p)) && !turnsOk(p, t, k)) return 0;
  return 1;
}

static void record(void) {
  if (nSol >= MAXSOL) return;
  int best[64], idx[64];
  int all[64];
  for (int i = 0; i < nPlaced; i++) all[i] = placed[i];
  for (int i = 0; i < nTurn; i++) all[nPlaced + i] = turnCell[i];
  int nAll = nPlaced + nTurn;
  for (int i = 0; i < nAll; i++) {
    int c = all[i], b = UNREACHED;
    for (int p = 0; p < 3; p++) for (int d = 0; d < 4; d++) if (tim[p * n4 + c * 4 + d] < b) b = tim[p * n4 + c * 4 + d];
    best[i] = b;
    idx[i] = i;
  }
  for (int i = 1; i < nAll; i++)
    for (int j = i; j > 0; j--) {
      int a = idx[j - 1], b = idx[j];
      if (best[a] > best[b] || (best[a] == best[b] && all[a] > all[b])) { idx[j - 1] = b; idx[j] = a; }
      else break;
    }
  solLen[nSol] = nAll;
  for (int i = 0; i < nAll; i++) {
    int c = all[idx[i]];
    solCell[nSol][i] = c;
    solType[nSol][i] = type[c];
    solParam[nSol][i] = param[c];
  }
  nSol++;
}

static int cmpU16(const void *a, const void *b) { return *(const unsigned short *)a - *(const unsigned short *)b; }

static void dfs(int depth, int lastTime, int lastCell) {
  if (aborted) return;
  if (++nodes > maxNodes) { aborted = 1; return; }
  propagate();
  if (win()) {
    record();
    if (nSol >= maxSolutions) aborted = 1;
    return;
  }
  if (depth >= depthMax) return;
  if (!viable(lastTime, depthMax - depth)) return;
  int list[MAXC], times[MAXC];
  unsigned short ts[MAXC];
  int n = litEmptyCells(list), nt = 0;
  for (int i = 0; i < n; i++) {
    int t = times[i] = arrival(list[i]);
    if (t >= lastTime) ts[nt++] = (unsigned short)t;
  }
  qsort(ts, nt, sizeof ts[0], cmpU16);
  int m = 0;
  for (int i = 0; i < nt; i++) if (i == 0 || ts[i] != ts[i - 1]) ts[m++] = ts[i];
  int lo = 0, hi = m;
  while (lo < hi) {
    int mid = (lo + hi) >> 1;
    if (viable(ts[mid], depthMax - depth)) lo = mid + 1; else hi = mid;
  }
  int maxT = lo > 0 ? ts[lo - 1] : -1;
  for (int i = 0; i < n && !aborted; i++) {
    int c = list[i], t = times[i];
    if (t < lastTime || (t == lastTime && c <= lastCell) || t > maxT) continue;
    for (int it = 0; it < nI && !aborted; it++) {
      if (left[it] <= 0) continue;
      int orients = orientCount(iCell[it]);
      for (int o = 0; o < orients && !aborted; o++) {
        type[c] = iCell[it];
        param[c] = makeParam(iCell[it], o, iColor[it]);
        left[it]--;
        placed[nPlaced++] = c;
        dfs(depth + 1, t, c);
        nPlaced--;
        left[it]++;
        type[c] = EMPTY;
        param[c] = 0;
      }
    }
  }
}

/* Pre-placed pieces that turn: every combination of orientations, each searched in full. */
static void turns(int i) {
  if (aborted) return;
  if (i == nTurn) { dfs(0, 0, -1); return; }
  int c = turnCell[i], t = type[c], orig = param[c];
  int color = t == DICHROIC ? orig >> 1 : 0;
  for (int o = 0; o < orientCount(t); o++) { param[c] = makeParam(t, o, color); turns(i + 1); }
  param[c] = orig;
}

static int rd(void) {
  int v;
  if (scanf("%d", &v) != 1) { fprintf(stderr, "bad input\n"); exit(2); }
  return v;
}

int main(void) {
  initMirror1();
  cols = rd(); rows = rd();
  long long mn; if (scanf("%lld", &mn) != 1) return 2; maxNodes = mn;
  maxSolutions = rd();
  cells = cols * rows; n4 = cells * 4;
  if (cells > MAXC) { fprintf(stderr, "board too big\n"); return 2; }
  for (int i = 0; i < cells; i++) type[i] = rd();
  for (int i = 0; i < cells; i++) param[i] = rd();
  for (int i = 0; i < cells; i++) targetOf[i] = crystalOf[i] = -1;
  nS = rd(); for (int i = 0; i < nS; i++) { sCell[i] = rd(); sDir[i] = rd(); sColor[i] = rd(); }
  nT = rd(); for (int i = 0; i < nT; i++) { tCell[i] = rd(); tColor[i] = rd(); targetOf[tCell[i]] = i; }
  nC = rd(); for (int i = 0; i < nC; i++) { cCell[i] = rd(); cColor[i] = rd(); crystalOf[cCell[i]] = i; }
  nI = rd(); depthMax = 0;
  for (int i = 0; i < nI; i++) { iCell[i] = rd(); iColor[i] = rd(); left[i] = rd(); depthMax += left[i]; }
  for (int i = 0; i < cells; i++) darkOf[i] = -1;
  nD = rd(); for (int i = 0; i < nD; i++) { dCell[i] = rd(); darkOf[dCell[i]] = i; }
  nR = rd(); for (int i = 0; i < nR; i++) { rd(); int oc = rd(); int od = rd(); rOut[i] = oc * 4 + od; }
  nTurn = rd(); for (int i = 0; i < nTurn; i++) turnCell[i] = rd();
  turns(0);
  printf("%lld %d %d\n", nodes, !aborted, nSol);
  for (int s = 0; s < nSol; s++) {
    printf("%d", solLen[s]);
    for (int i = 0; i < solLen[s]; i++) printf(" %d %d %d", solCell[s][i], solType[s][i], solParam[s][i]);
    printf("\n");
  }
  return 0;
}
