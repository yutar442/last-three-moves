import { parseCell } from './board';
import {
  DIRS,
  RULES,
  SIZE,
  TURNS,
  type Dir,
  type EnemyKind,
  type Puzzle,
  type SlotDef,
  type SpawnableKind,
} from './types';

/**
 * 사람이 쓰는 퍼즐 정의.
 *
 * map: 6줄, 각 6글자. 위가 1행, 왼쪽이 A열.
 *   '.' 빈칸  '#' 바위  'L' 등불
 *   'P' 밀치기  'S' 맞바꾸기  'B' 막기
 *   'a'..'z' 적 (enemies 에 정의. 공격 순서 = 글자 순서)
 */
export interface PuzzleSpec {
  id: string;
  name: string;
  note?: string;
  map: string[];
  enemies: Record<string, EnemySpec>;
}

export interface EnemySpec {
  kind: EnemyKind;
  /** 돌진·사격의 턴별 방향. 'E' 처럼 한 글자면 매 턴 같음, 'EES' 처럼 턴 수만큼. */
  dirs?: string;
  hp?: number;
  /** 구멍 전용: turn(1부터) 의 적 단계 끝에 at 칸에 적이 나온다(칸이 막혀 있으면 안 나옴). */
  spawns?: SpawnSpec[];
}

export interface SpawnSpec {
  turn: number;
  at: string;
  kind: SpawnableKind;
  dirs?: string;
  hp?: number;
}

const ALLY_CHARS = { P: 'pusher', S: 'swapper', B: 'blocker' } as const;

function parseDirs(kind: EnemyKind, dirs: string | undefined, who: string): Dir[] {
  if (kind !== 'charger' && kind !== 'shooter') return [];
  if (!dirs) throw new Error(`${who}: ${kind} 는 dirs 가 필요함`);
  const list = dirs.toUpperCase().split('');
  for (const d of list) if (!DIRS.includes(d as Dir)) throw new Error(`${who}: 잘못된 방향 ${d}`);
  if (list.length === 1) return Array(TURNS).fill(list[0]) as Dir[];
  if (list.length !== TURNS) throw new Error(`${who}: dirs 는 1글자 또는 ${TURNS}글자`);
  return list as Dir[];
}

export function parsePuzzle(spec: PuzzleSpec): Puzzle {
  if (spec.map.length !== SIZE) throw new Error(`${spec.id}: 지도는 ${SIZE}줄이어야 함`);
  const rock: boolean[] = Array(SIZE * SIZE).fill(false);
  const lanterns: number[] = [];
  const lanternAt: number[] = Array(SIZE * SIZE).fill(-1);
  const allyStart: Record<string, number> = {};
  const enemyStart: Record<string, number> = {};

  spec.map.forEach((row, y) => {
    if (row.length !== SIZE) throw new Error(`${spec.id}: ${y + 1}행 길이가 ${SIZE}가 아님`);
    [...row].forEach((ch, x) => {
      const c = y * SIZE + x;
      if (ch === '.') return;
      if (ch === '#') rock[c] = true;
      else if (ch === 'L') {
        lanternAt[c] = lanterns.length;
        lanterns.push(c);
      } else if (ch in ALLY_CHARS) {
        if (ch in allyStart) throw new Error(`${spec.id}: 아군 ${ch} 가 두 번 나옴`);
        allyStart[ch] = c;
      } else if (/[a-z]/.test(ch)) {
        if (ch in enemyStart) throw new Error(`${spec.id}: 적 ${ch} 가 두 번 나옴`);
        enemyStart[ch] = c;
      } else throw new Error(`${spec.id}: 모르는 글자 '${ch}'`);
    });
  });

  const slots: SlotDef[] = [];
  for (const ch of ['P', 'S', 'B'] as const) {
    if (!(ch in allyStart)) throw new Error(`${spec.id}: 아군 ${ch} 가 없음`);
    slots.push({
      id: ch,
      side: 'ally',
      kind: ALLY_CHARS[ch],
      maxHp: RULES.allyHp,
      start: allyStart[ch],
      dirs: [],
      spawnSlots: [],
    });
  }
  if (lanterns.length === 0) throw new Error(`${spec.id}: 등불이 없음`);
  if (lanterns.length > 30) throw new Error(`${spec.id}: 등불이 너무 많음`);

  const keys = Object.keys(enemyStart).sort();
  for (const k of Object.keys(spec.enemies))
    if (!(k in enemyStart)) throw new Error(`${spec.id}: 적 ${k} 정의가 있지만 지도에 없음`);
  const spawnQueue: { by: number; spec: SpawnSpec; id: string }[] = [];
  for (const k of keys) {
    const e = spec.enemies[k];
    if (!e) throw new Error(`${spec.id}: 지도의 적 ${k} 정의가 없음`);
    const slot = slots.length;
    slots.push({
      id: k,
      side: 'enemy',
      kind: e.kind,
      maxHp: e.hp ?? RULES.enemyHp,
      start: enemyStart[k],
      dirs: parseDirs(e.kind, e.dirs, `${spec.id}/${k}`),
      spawnSlots: [],
    });
    if (e.spawns && e.kind !== 'spawner') throw new Error(`${spec.id}/${k}: spawns 는 구멍만`);
    (e.spawns ?? []).forEach((s, i) => spawnQueue.push({ by: slot, spec: s, id: `${k}${i + 1}` }));
  }
  for (const q of spawnQueue) {
    const s = q.spec;
    if (s.turn < 1 || s.turn > TURNS) throw new Error(`${spec.id}/${q.id}: turn 은 1~${TURNS}`);
    const at = parseCell(s.at);
    if (rock[at] || lanternAt[at] >= 0) throw new Error(`${spec.id}/${q.id}: 소환 칸이 바위/등불`);
    const slot = slots.length;
    slots.push({
      id: q.id,
      side: 'enemy',
      kind: s.kind,
      maxHp: s.hp ?? RULES.enemyHp,
      start: -1,
      dirs: parseDirs(s.kind, s.dirs, `${spec.id}/${q.id}`),
      spawnSlots: [],
      spawn: { by: q.by, turn: s.turn - 1, at },
    });
    slots[q.by].spawnSlots.push(slot);
  }
  if (slots.length > 31) throw new Error(`${spec.id}: 유닛이 너무 많음`);

  return {
    id: spec.id,
    name: spec.name,
    note: spec.note,
    rock,
    lanterns,
    lanternAt,
    slots,
  };
}
