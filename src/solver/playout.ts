// 무작위 플레이아웃: 검증기의 '무작위 승률'을 빠르게 어림한다(퍼즐 생성기의 1차 거르기용).
// 무작위 플레이어 모델은 검증기와 같다: 매 차례 가능한 (아군, 도착 칸, 행동) 중 하나를 고르게 고른다.

import {
  applyActivationUnchecked,
  endTurn,
  evaluate,
  isLost,
  legalActions,
  legalMoves,
  occupancy,
  readyAllies,
  initialState,
  EMPTY,
} from '../engine/rules';
import { TURNS, type Action, type Puzzle } from '../engine/types';

/** 시드 고정 난수(mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 한 판을 무작위로 끝까지 두고 별 수를 돌려준다(0 = 실패). */
export function randomPlayout(p: Puzzle, rand: () => number): number {
  let s = initialState(p);
  for (let turn = 0; turn < TURNS; turn++) {
    for (;;) {
      const ready = readyAllies(p, s);
      if (ready.length === 0) break;
      const g = occupancy(p, s);
      const opts: { slot: number; dest: number; action: Action }[] = [];
      for (const slot of ready) {
        const from = s.pos[slot];
        for (const dest of legalMoves(p, s, slot, g)) {
          g[from] = EMPTY;
          g[dest] = slot;
          const moved = { ...s, pos: new Int8Array(s.pos) };
          moved.pos[slot] = dest;
          for (const action of legalActions(p, moved, slot, g)) opts.push({ slot, dest, action });
          g[dest] = EMPTY;
          g[from] = slot;
        }
      }
      const o = opts[Math.floor(rand() * opts.length)];
      s = applyActivationUnchecked(p, s, o.slot, o.dest, o.action);
      if (isLost(p, s)) return 0;
    }
    s = endTurn(p, s);
    if (isLost(p, s)) return 0;
  }
  return evaluate(p, s).stars;
}

/** n 판 무작위로 두어 승률을 어림한다. */
export function estimateRandomWinRate(p: Puzzle, n: number, seed = 1): number {
  const rand = rng(seed);
  let wins = 0;
  for (let i = 0; i < n; i++) if (randomPlayout(p, rand) > 0) wins++;
  return wins / n;
}
