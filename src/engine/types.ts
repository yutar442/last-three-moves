// 〈마지막 세 수〉 규칙 엔진의 기본 타입과 상수.
// 화면(DOM)과 무관한 순수 로직이다.

/** 판 크기 (가로=세로). */
export const SIZE = 6;
/** 한 판의 턴 수. */
export const TURNS = 3;

/** 숫자로 바꿔 쓸 수 있는 규칙 값. 바꾸면 CLAUDE.md 의 '규칙' 절도 고칠 것. */
export const RULES = {
  /** 아군 이동 거리(상하좌우 걸음 수, 유닛·바위·등불을 통과하지 못함). */
  moveRange: 2,
  /** 맞바꾸기 사거리(맨해튼 거리). */
  swapRange: 3,
  /** 아군 체력. */
  allyHp: 2,
  /** 적 기본 체력(퍼즐에서 적마다 바꿀 수 있음). */
  enemyHp: 1,
} as const;

/** 칸 번호: y * SIZE + x. (0,0) 이 왼쪽 위. */
export type Cell = number;

export type Dir = 'N' | 'E' | 'S' | 'W';
export const DIRS: readonly Dir[] = ['N', 'E', 'S', 'W'];
export const DELTA: Record<Dir, readonly [number, number]> = {
  N: [0, -1],
  E: [1, 0],
  S: [0, 1],
  W: [-1, 0],
};

export type AllyKind = 'pusher' | 'swapper' | 'blocker';
export type EnemyKind = 'charger' | 'bomber' | 'shooter' | 'spawner';
export type SpawnableKind = Exclude<EnemyKind, 'spawner'>;
export type UnitKind = AllyKind | EnemyKind;

/** 퍼즐 안의 유닛 자리(slot). 상태(State)는 slot 번호로 유닛을 가리킨다. */
export interface SlotDef {
  /** 사람이 읽는 이름. 아군은 'P','S','B', 적은 지도 글자('a'..), 소환되는 적은 'a1' 처럼. */
  id: string;
  side: 'ally' | 'enemy';
  kind: UnitKind;
  maxHp: number;
  /** 시작 칸. 나중에 소환되는 적은 -1. */
  start: Cell;
  /** 턴별 공격 방향(돌진·사격만 사용). 길이 TURNS. */
  dirs: Dir[];
  /** 구멍(spawner)이 소환하는 적들의 slot 번호. */
  spawnSlots: number[];
  /** 소환되는 적이면: 어느 구멍이, 몇 번째 턴(0부터) 적 단계에, 어느 칸에 나오는가. */
  spawn?: { by: number; turn: number; at: Cell };
}

export interface Puzzle {
  id: string;
  name: string;
  note?: string;
  /** 칸별 바위 여부. */
  rock: boolean[];
  /** 등불 칸들. 등불 i 는 State.lanterns 의 i 번째 비트. */
  lanterns: Cell[];
  /** 칸 → 등불 번호(없으면 -1). */
  lanternAt: number[];
  /** slot 0,1,2 = 밀치기, 맞바꾸기, 막기. 그 뒤로 적(지도 글자 순), 그 뒤로 소환될 적. */
  slots: SlotDef[];
}

/** 게임 상태. 불변으로 다룬다(엔진 함수는 항상 새 상태를 돌려준다). */
export interface State {
  /** 지금 턴(0부터). TURNS 이면 끝난 판. */
  turn: number;
  /** slot 별 위치. 판 위에 없으면 -1. */
  pos: Int8Array;
  /** slot 별 체력. 죽었거나 소환이 막혔으면 0. 아직 소환 전이면 maxHp, pos=-1. */
  hp: Int8Array;
  /** 살아 있는 등불 비트마스크. */
  lanterns: number;
  /** 이번 턴 방패가 놓인 칸(-1 없음). */
  shield: Cell;
  /** 이번 턴 행동을 마친 아군 slot 비트마스크. */
  acted: number;
  /** 이동만 하고 아직 행동하지 않은 아군 slot(-1 없음). */
  pending: number;
}

export type Action =
  | { type: 'skip' }
  | { type: 'push'; dir: Dir }
  | { type: 'swap'; target: Cell }
  | { type: 'shield'; target: Cell };

/** 아군 한 명의 차례: 이동(제자리 가능) 후 행동. */
export interface Activation {
  slot: number;
  dest: Cell;
  action: Action;
}

/** 화면 연출과 로그용 사건. */
export type GameEvent =
  | { type: 'move'; slot: number; from: Cell; to: Cell }
  | { type: 'swap'; a: number; b: number }
  | { type: 'shield'; at: Cell }
  | { type: 'blocked'; at: Cell }
  | { type: 'damage'; at: Cell; target: number | 'lantern'; hpLeft: number }
  | { type: 'death'; slot: number; at: Cell }
  | { type: 'lanternLost'; lantern: number; at: Cell }
  | { type: 'attack'; slot: number; kind: EnemyKind; from: Cell; dir?: Dir }
  | { type: 'spawn'; slot: number; at: Cell }
  | { type: 'spawnBlocked'; slot: number; at: Cell };

/** 적이 이번 턴 할 공격의 예고(현재 판 기준 예상 칸 포함). */
export interface Intent {
  slot: number;
  kind: EnemyKind;
  from: Cell;
  dir?: Dir;
  /** 현재 판 그대로라면 피해를 받을 칸들(돌진은 멈출 칸 뒤의 첫 대상). */
  cells: Cell[];
  /** 돌진이 멈출 칸. */
  stopAt?: Cell;
  /** 구멍이 적을 내보낼 칸. */
  spawnAt?: Cell;
}

export interface Evaluation {
  finished: boolean;
  cleared: boolean;
  lanternsLeft: number;
  noAllyDamage: boolean;
  allEnemiesDead: boolean;
  /** 0 = 실패(또는 진행 중), 1 = 클리어, +1 아군 무피해, +1 적 전멸 → 최대 3. */
  stars: number;
}
