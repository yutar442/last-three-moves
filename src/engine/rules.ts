import { manhattan, neighbors8, step } from './board';
import {
  DIRS,
  RULES,
  SIZE,
  TURNS,
  type Action,
  type Activation,
  type Cell,
  type Dir,
  type EnemyKind,
  type Evaluation,
  type GameEvent,
  type Intent,
  type Puzzle,
  type State,
} from './types';

// ─── 칸 점유 ────────────────────────────────────────────────
export const EMPTY = -1;
export const ROCK = -2;
export const LANTERN = -3;

const baseGrids = new WeakMap<Puzzle, Int8Array>();

/** 칸별 점유: EMPTY / ROCK / LANTERN / slot 번호. */
export function occupancy(p: Puzzle, s: State): Int8Array {
  let base = baseGrids.get(p);
  if (!base) {
    base = new Int8Array(SIZE * SIZE).fill(EMPTY);
    for (let c = 0; c < base.length; c++) if (p.rock[c]) base[c] = ROCK;
    baseGrids.set(p, base);
  }
  const g = new Int8Array(base);
  const ls = p.lanterns;
  for (let i = 0; i < ls.length; i++) if (s.lanterns & (1 << i)) g[ls[i]] = LANTERN;
  const pos = s.pos;
  for (let i = 0; i < pos.length; i++) if (pos[i] >= 0) g[pos[i]] = i;
  return g;
}

// ─── 상태 ───────────────────────────────────────────────────
export function initialState(p: Puzzle): State {
  return {
    turn: 0,
    pos: Int8Array.from(p.slots.map((d) => d.start)),
    hp: Int8Array.from(p.slots.map((d) => d.maxHp)),
    lanterns: (1 << p.lanterns.length) - 1,
    shield: -1,
    acted: 0,
    pending: -1,
  };
}

export function cloneState(s: State): State {
  return { ...s, pos: new Int8Array(s.pos), hp: new Int8Array(s.hp) };
}

/** 같은 상태면 같은 문자열. 풀이 검증기의 중복 제거에 쓴다. */
const keyBuf: number[] = [];

export function stateKey(s: State): string {
  const { pos, hp } = s;
  const n = pos.length;
  keyBuf.length = 4 + n;
  keyBuf[0] = (s.turn << 8) | s.acted;
  keyBuf[1] = ((s.shield + 1) << 8) | (s.pending + 1);
  keyBuf[2] = s.lanterns & 0xffff;
  keyBuf[3] = s.lanterns >>> 16;
  for (let i = 0; i < n; i++) keyBuf[4 + i] = ((pos[i] + 1) << 8) | hp[i];
  return String.fromCharCode.apply(null, keyBuf);
}

export const isAlly = (p: Puzzle, slot: number): boolean => p.slots[slot]?.side === 'ally';
export const isAlive = (s: State, slot: number): boolean => s.pos[slot] >= 0;

/** 이번 턴 아직 차례가 남은 살아 있는 아군. */
export function readyAllies(p: Puzzle, s: State): number[] {
  const out: number[] = [];
  if (s.turn >= TURNS || isLost(p, s)) return out;
  for (let i = 0; i < p.slots.length; i++)
    if (p.slots[i].side === 'ally' && s.pos[i] >= 0 && !(s.acted & (1 << i))) out.push(i);
  return out;
}

export const isLost = (p: Puzzle, s: State): boolean => s.lanterns !== (1 << p.lanterns.length) - 1;

// ─── 변경용 작업 공간 ───────────────────────────────────────
interface Ctx {
  p: Puzzle;
  s: State;
  g: Int8Array;
  ev?: GameEvent[];
}

function ctxOf(p: Puzzle, s: State, ev?: GameEvent[]): Ctx {
  const ns = cloneState(s);
  return { p, s: ns, g: occupancy(p, ns), ev };
}

/** cell 에 있는 것에 피해 1. 방패가 있으면 방패가 대신 사라진다. 빈칸·바위는 아무 일 없음. */
function damage(ctx: Ctx, cell: Cell): void {
  const { p, s, g, ev } = ctx;
  const o = g[cell];
  if (o === EMPTY || o === ROCK) return;
  if (s.shield === cell) {
    s.shield = -1;
    ev?.push({ type: 'blocked', at: cell });
    return;
  }
  if (o === LANTERN) {
    const li = p.lanternAt[cell];
    s.lanterns &= ~(1 << li);
    g[cell] = EMPTY;
    ev?.push({ type: 'damage', at: cell, target: 'lantern', hpLeft: 0 });
    ev?.push({ type: 'lanternLost', lantern: li, at: cell });
    return;
  }
  s.hp[o] = Math.max(0, s.hp[o] - 1);
  ev?.push({ type: 'damage', at: cell, target: o, hpLeft: s.hp[o] });
  if (s.hp[o] === 0) {
    s.pos[o] = -1;
    g[cell] = EMPTY;
    ev?.push({ type: 'death', slot: o, at: cell });
  }
}

function moveUnit(ctx: Ctx, slot: number, to: Cell): void {
  const from = ctx.s.pos[slot];
  if (from === to) return;
  ctx.g[from] = EMPTY;
  ctx.g[to] = slot;
  ctx.s.pos[slot] = to;
  ctx.ev?.push({ type: 'move', slot, from, to });
}

// ─── 아군: 이동 ─────────────────────────────────────────────
/** 아군이 갈 수 있는 칸들(제자리 포함). 빈칸으로만 상하좌우 RULES.moveRange 걸음. */
export function legalMoves(p: Puzzle, s: State, slot: number, g: Int8Array = occupancy(p, s)): Cell[] {
  const start = s.pos[slot];
  if (start < 0) return [];
  const out: Cell[] = [start];
  const seen = new Uint8Array(SIZE * SIZE);
  seen[start] = 1;
  let lo = 0;
  for (let d = 0; d < RULES.moveRange; d++) {
    const hi = out.length;
    for (let i = lo; i < hi; i++)
      for (const dir of DIRS) {
        const n = step(out[i], dir);
        if (n >= 0 && !seen[n] && g[n] === EMPTY) {
          seen[n] = 1;
          out.push(n);
        }
      }
    lo = hi;
  }
  return out;
}

// ─── 아군: 행동 ─────────────────────────────────────────────
/** slot 이 지금 자리에서 할 수 있는 행동들. 'skip'(아무것도 안 함)은 항상 포함. */
export function legalActions(p: Puzzle, s: State, slot: number, g: Int8Array = occupancy(p, s)): Action[] {
  const at = s.pos[slot];
  const out: Action[] = [{ type: 'skip' }];
  if (at < 0) return out;
  switch (p.slots[slot].kind) {
    case 'pusher':
      for (const dir of DIRS) {
        const t = step(at, dir);
        if (t >= 0 && g[t] >= 0) out.push({ type: 'push', dir });
      }
      break;
    case 'swapper':
      for (let c = 0; c < SIZE * SIZE; c++)
        if (c !== at && g[c] >= 0 && manhattan(c, at) <= RULES.swapRange) out.push({ type: 'swap', target: c });
      break;
    case 'blocker':
      for (const dir of DIRS) {
        const t = step(at, dir);
        if (t >= 0 && g[t] !== ROCK) out.push({ type: 'shield', target: t });
      }
      break;
  }
  return out;
}

function sameAction(a: Action, b: Action): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'push' && b.type === 'push') return a.dir === b.dir;
  if ((a.type === 'swap' || a.type === 'shield') && (b.type === 'swap' || b.type === 'shield'))
    return a.target === b.target;
  return true;
}

function doAction(ctx: Ctx, slot: number, action: Action): void {
  const { s, g, ev } = ctx;
  const at = s.pos[slot];
  switch (action.type) {
    case 'skip':
      return;
    case 'push': {
      const t = step(at, action.dir);
      const victim = g[t];
      const dest = step(t, action.dir);
      if (dest < 0) {
        damage(ctx, t); // 벽(판 끝)에 부딪힘
      } else if (g[dest] !== EMPTY) {
        damage(ctx, t); // 부딪힌 둘 다 피해 1 (바위는 멀쩡)
        damage(ctx, dest);
      } else moveUnit(ctx, victim, dest);
      return;
    }
    case 'swap': {
      const other = g[action.target];
      g[at] = other;
      g[action.target] = slot;
      s.pos[other] = at;
      s.pos[slot] = action.target;
      ev?.push({ type: 'swap', a: slot, b: other });
      return;
    }
    case 'shield':
      s.shield = action.target;
      ev?.push({ type: 'shield', at: action.target });
      return;
  }
}

function assertReady(p: Puzzle, s: State, slot: number): void {
  if (s.turn >= TURNS) throw new Error('이미 끝난 판');
  if (isLost(p, s)) throw new Error('등불을 잃어 끝난 판');
  if (!isAlly(p, slot)) throw new Error(`slot ${slot} 은 아군이 아님`);
  if (!isAlive(s, slot)) throw new Error(`${p.slots[slot].id} 은 쓰러짐`);
  if (s.acted & (1 << slot)) throw new Error(`${p.slots[slot].id} 은 이번 턴 행동을 마침`);
}

/**
 * 아군 이동. 행동 전까지는 되돌릴 수 있다 — 엔진은 불변 상태를 돌려주므로
 * 화면은 이동 전 상태를 들고 있다가 되돌리면 된다.
 * 규칙: 이동한 아군이 행동을 마치기 전에는 다른 아군이 움직일 수 없다(한 명씩 차례).
 */
export function applyMove(p: Puzzle, s: State, slot: number, dest: Cell, ev?: GameEvent[]): State {
  assertReady(p, s, slot);
  if (s.pending === slot) throw new Error(`${p.slots[slot].id} 은 이미 이동함`);
  if (s.pending >= 0) throw new Error(`${p.slots[s.pending].id} 의 행동을 먼저 마쳐야 함`);
  const ctx = ctxOf(p, s, ev);
  if (!legalMoves(p, s, slot, ctx.g).includes(dest)) throw new Error('갈 수 없는 칸');
  moveUnit(ctx, slot, dest);
  ctx.s.pending = slot;
  return ctx.s;
}

export function applyAction(p: Puzzle, s: State, slot: number, action: Action, ev?: GameEvent[]): State {
  assertReady(p, s, slot);
  if (s.pending >= 0 && s.pending !== slot) throw new Error(`${p.slots[s.pending].id} 의 행동을 먼저 마쳐야 함`);
  const ctx = ctxOf(p, s, ev);
  if (!legalActions(p, s, slot, ctx.g).some((a) => sameAction(a, action))) throw new Error('할 수 없는 행동');
  doAction(ctx, slot, action);
  ctx.s.acted |= 1 << slot;
  ctx.s.pending = -1;
  return ctx.s;
}

/** 이동 + 행동 한 번에. 검증기가 쓰는 단위. */
export function applyActivation(p: Puzzle, s: State, a: Activation, ev?: GameEvent[]): State {
  const moved = a.dest === s.pos[a.slot] ? s : applyMove(p, s, a.slot, a.dest, ev);
  return applyAction(p, moved, a.slot, a.action, ev);
}

/**
 * 검증기용 빠른 경로: 검사 없이 이동+행동(합법이라고 이미 아는 경우).
 * g 를 주면 그 점유표(s 의 것이어야 함)를 복사해 쓴다.
 */
export function applyActivationUnchecked(
  p: Puzzle,
  s: State,
  slot: number,
  dest: Cell,
  action: Action,
  g?: Int8Array,
): State {
  const ctx: Ctx = g ? { p, s: cloneState(s), g: g.slice() } : ctxOf(p, s);
  if (dest !== ctx.s.pos[slot]) moveUnit(ctx, slot, dest);
  doAction(ctx, slot, action);
  ctx.s.acted |= 1 << slot;
  ctx.s.pending = -1;
  return ctx.s;
}

// ─── 적 ────────────────────────────────────────────────────
/** 이 구멍이 이번 턴 내보낼 적의 slot(없으면 -1). */
function spawnFor(p: Puzzle, slot: number, turn: number): number {
  for (const sp of p.slots[slot].spawnSlots) if (p.slots[sp].spawn!.turn === turn) return sp;
  return -1;
}

/** 돌진 경로: 멈추는 칸과 부딪히는 칸(판 끝이면 -1). */
function chargePath(g: Int8Array, from: Cell, dir: Dir): { stop: Cell; hit: Cell } {
  let c = from;
  for (;;) {
    const n = step(c, dir);
    if (n < 0) return { stop: c, hit: -1 };
    if (g[n] !== EMPTY) return { stop: c, hit: n };
    c = n;
  }
}

function shotTarget(g: Int8Array, from: Cell, dir: Dir): Cell {
  let c = step(from, dir);
  while (c >= 0 && g[c] === EMPTY) c = step(c, dir);
  return c;
}

/** 적들의 이번 턴 예고. 방향은 고정이고, 칸은 현재 판 기준 예상이다. */
export function intents(p: Puzzle, s: State): Intent[] {
  if (s.turn >= TURNS) return [];
  const g = occupancy(p, s);
  const out: Intent[] = [];
  for (let i = 0; i < p.slots.length; i++) {
    const d = p.slots[i];
    if (d.side !== 'enemy' || s.pos[i] < 0) continue;
    const from = s.pos[i];
    const kind = d.kind as EnemyKind;
    if (kind === 'charger') {
      const dir = d.dirs[s.turn];
      const { stop, hit } = chargePath(g, from, dir);
      out.push({ slot: i, kind, from, dir, stopAt: stop, cells: hit >= 0 ? [hit] : [] });
    } else if (kind === 'shooter') {
      const dir = d.dirs[s.turn];
      const t = shotTarget(g, from, dir);
      out.push({ slot: i, kind, from, dir, cells: t >= 0 ? [t] : [] });
    } else if (kind === 'bomber') {
      out.push({ slot: i, kind, from, cells: neighbors8(from) });
    } else {
      const sp = spawnFor(p, i, s.turn);
      if (sp >= 0) out.push({ slot: i, kind, from, spawnAt: p.slots[sp].spawn!.at, cells: [] });
    }
  }
  return out;
}

/**
 * 턴 끝: 적 단계를 진행하고 다음 턴 상태를 돌려준다.
 * 1) 적이 slot 순서대로 공격(적 단계 시작 때 살아 있고, 그때까지 살아남은 적만)
 * 2) 구멍 소환(구멍이 살아 있고 칸이 비어 있으면)
 * 3) 방패·행동 기록 초기화, 턴 +1
 */
export function endTurn(p: Puzzle, s: State, ev?: GameEvent[]): State {
  if (s.turn >= TURNS) throw new Error('이미 끝난 판');
  const ctx = ctxOf(p, s, ev);
  const { g } = ctx;
  const ns = ctx.s;
  const turn = ns.turn;
  const attackers: number[] = [];
  for (let i = 0; i < p.slots.length; i++) if (p.slots[i].side === 'enemy' && ns.pos[i] >= 0) attackers.push(i);

  for (const i of attackers) {
    if (ns.pos[i] < 0) continue; // 이번 적 단계에서 먼저 쓰러짐
    const d = p.slots[i];
    const from = ns.pos[i];
    switch (d.kind) {
      case 'charger': {
        const dir = d.dirs[turn];
        ev?.push({ type: 'attack', slot: i, kind: 'charger', from, dir });
        const { stop, hit } = chargePath(g, from, dir);
        moveUnit(ctx, i, stop);
        if (hit >= 0) damage(ctx, hit);
        break;
      }
      case 'shooter': {
        const dir = d.dirs[turn];
        ev?.push({ type: 'attack', slot: i, kind: 'shooter', from, dir });
        const t = shotTarget(g, from, dir);
        if (t >= 0) damage(ctx, t);
        break;
      }
      case 'bomber':
        ev?.push({ type: 'attack', slot: i, kind: 'bomber', from });
        for (const c of neighbors8(from)) damage(ctx, c);
        break;
      default:
        break;
    }
  }

  // 소환: 이번 턴에 나올 예정인 모든 적을 처리(구멍이 죽었으면 취소)
  for (let i = 0; i < p.slots.length; i++) {
    const sp = p.slots[i].spawn;
    if (!sp || sp.turn !== turn || ns.hp[i] === 0 || ns.pos[i] >= 0) continue;
    if (ns.pos[sp.by] >= 0 && g[sp.at] === EMPTY) {
      ns.pos[i] = sp.at;
      g[sp.at] = i;
      ev?.push({ type: 'spawn', slot: i, at: sp.at });
    } else {
      ns.hp[i] = 0;
      if (ns.pos[sp.by] >= 0) ev?.push({ type: 'spawnBlocked', slot: i, at: sp.at });
    }
  }

  ns.shield = -1;
  ns.acted = 0;
  ns.pending = -1;
  ns.turn = turn + 1;
  return ns;
}

// ─── 평가 ──────────────────────────────────────────────────
export function evaluate(p: Puzzle, s: State): Evaluation {
  let lanternsLeft = 0;
  for (let i = 0; i < p.lanterns.length; i++) if (s.lanterns & (1 << i)) lanternsLeft++;
  const lost = lanternsLeft < p.lanterns.length;
  const finished = lost || s.turn >= TURNS;
  const cleared = finished && !lost;
  let noAllyDamage = true;
  let allEnemiesDead = true;
  p.slots.forEach((d, i) => {
    if (d.side === 'ally' && s.hp[i] < d.maxHp) noAllyDamage = false;
    // 판 위에 있거나 아직 나올 예정인 적이 있으면 전멸 아님
    if (d.side === 'enemy' && s.hp[i] > 0) allEnemiesDead = false;
  });
  const stars = cleared ? 1 + (noAllyDamage ? 1 : 0) + (allEnemiesDead ? 1 : 0) : 0;
  return { finished, cleared, lanternsLeft, noAllyDamage, allEnemiesDead, stars };
}
