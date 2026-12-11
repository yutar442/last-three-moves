import { describe, expect, it } from 'vitest';
import {
  applyActivation,
  endTurn,
  evaluate,
  initialState,
  isLost,
  legalActions,
  legalMoves,
  parsePuzzle,
  readyAllies,
  TURNS,
  type Puzzle,
  type PuzzleSpec,
  type State,
} from '../src/engine';
import { solve } from '../src/solver/solver';
import { estimateRandomWinRate } from '../src/solver/playout';
import { EXAMPLE_PUZZLES } from '../src/puzzles/examples';

/**
 * 검증기와 독립적인 느린 전수 탐색: 중복 제거 없이 모든 수순을 하나하나 둔다.
 * 반환: [이긴 수순 수, 진 수순 수, 별 수별 이긴 수순 수]
 */
function bruteForce(p: Puzzle): { win: number; lose: number; byStars: number[] } {
  const out = { win: 0, lose: 0, byStars: [0, 0, 0] };
  const playerPhase = (s: State): void => {
    const ready = readyAllies(p, s);
    if (ready.length === 0) {
      const ns = endTurn(p, s);
      if (isLost(p, ns)) out.lose++;
      else if (ns.turn === TURNS) {
        const e = evaluate(p, ns);
        out.win++;
        out.byStars[e.stars - 1]++;
      } else playerPhase(ns);
      return;
    }
    for (const slot of ready)
      for (const dest of legalMoves(p, s, slot)) {
        const moved = { ...s, pos: new Int8Array(s.pos) };
        moved.pos[slot] = dest;
        for (const action of legalActions(p, moved, slot)) {
          const ns = applyActivation(p, s, { slot, dest, action });
          if (isLost(p, ns)) out.lose++;
          else playerPhase(ns);
        }
      }
  };
  playerPhase(initialState(p));
  return out;
}

// 아군이 바위에 갇혀 경우의 수가 작은 퍼즐들(무차별 탐색과 비교할 수 있을 만큼).
const SMALL: PuzzleSpec[] = [
  {
    id: 'small-1',
    name: '좁은 방',
    map: ['P#....', '##a..L', 'S#....', '##..L.', 'B#...b', '##L...'],
    enemies: { a: { kind: 'charger', dirs: 'SSS' }, b: { kind: 'shooter', dirs: 'WWN' } },
  },
  {
    id: 'small-2',
    name: '막기와 폭발',
    map: ['.P#...', 'L.#...', '###.#.', '...#S#', 'b..###', '.LBL##'],
    enemies: { b: { kind: 'bomber' } },
  },
];

describe('검증기: 무차별 탐색과 수 세기가 같다', () => {
  for (const spec of SMALL) {
    it(spec.id, () => {
      const p = parsePuzzle(spec);
      const r = solve(p);
      const b = bruteForce(p);
      expect(r.complete).toBe(true);
      expect(r.winningLines).toBe(b.win);
      expect(r.losingLines).toBe(b.lose);
      expect(r.winningLinesByStars).toEqual(b.byStars);
      expect(r.totalLines).toBe(b.win + b.lose);
      expect(b.win).toBeGreaterThan(0); // 이기는 수순과
      expect(b.lose).toBeGreaterThan(0); // 지는 수순이 둘 다 있어야 의미 있는 비교
    });
  }
});

describe('검증기: 기본 성질', () => {
  it('위협이 없으면 모든 수순이 클리어다', () => {
    const p = parsePuzzle({
      id: 'calm',
      name: '고요',
      map: ['P#...L', '##....', 'S#....', '##....', 'B#....', '##L.L.'],
      enemies: {},
    });
    const r = solve(p);
    expect(r.solvable).toBe(true);
    expect(r.losingLines).toBe(0);
    expect(r.randomWinRate).toBeCloseTo(1, 10);
    expect(r.bestStars).toBe(3);
  });

  it('막을 수 없는 위협이면 풀이가 없다', () => {
    // 아군은 갇혀 있고, 사격이 등불을 쏜다.
    const p = parsePuzzle({
      id: 'doomed',
      name: '막을 수 없음',
      map: ['P#...L', '##....', 'S#....', '##....', 'B#....', '##L.La'],
      enemies: { a: { kind: 'shooter', dirs: 'W' } },
    });
    const r = solve(p);
    expect(r.complete).toBe(true);
    expect(r.solvable).toBe(false);
    expect(r.bestLine).toBeNull();
    expect(r.randomWinRate).toBe(0);
  });

  it('무작위 승률이 플레이아웃 어림과 맞는다', () => {
    const p = parsePuzzle(SMALL[0]);
    const r = solve(p);
    expect(r.randomWinRate).toBeGreaterThan(0.005);
    const est = estimateRandomWinRate(p, 20000, 3);
    expect(Math.abs(est - r.randomWinRate)).toBeLessThan(0.005);
  });

  it('탐색 한도를 넘으면 complete=false', () => {
    const r = solve(EXAMPLE_PUZZLES[0], { maxExpanded: 1000 });
    expect(r.complete).toBe(false);
  });
});

// 규칙을 바꾸면 이 숫자가 바뀐다. 의도한 변경이면 `npm run verify` 결과로 고치고 CLAUDE.md 에도 적을 것.
const EXPECTED: Record<string, { bestStars: number; outcomePaths: number; bestOutcomePaths: number; winningLines: number }> = {
  ex1: { bestStars: 2, outcomePaths: 1404, bestOutcomePaths: 204, winningLines: 985_085_958 },
  ex2: { bestStars: 2, outcomePaths: 37, bestOutcomePaths: 2, winningLines: 797_433 },
  ex3: { bestStars: 3, outcomePaths: 39, bestOutcomePaths: 2, winningLines: 18_070_660 },
};

describe('예제 퍼즐', () => {
  for (const p of EXAMPLE_PUZZLES) {
    it(`${p.id}: 풀이 수가 기록과 같다(회귀 검사)`, () => {
      const r = solve(p);
      expect({
        bestStars: r.bestStars,
        outcomePaths: r.outcomePaths,
        bestOutcomePaths: r.bestOutcomePaths,
        winningLines: r.winningLines,
      }).toEqual(EXPECTED[p.id]);
    }, 120_000);
  }

  for (const p of EXAMPLE_PUZZLES) {
    it(`${p.id}: 풀이가 있고, 보여 준 풀이를 규칙 엔진(검사 포함)으로 다시 두면 같은 별로 클리어`, () => {
      const r = solve(p);
      expect(r.complete).toBe(true);
      expect(r.solvable).toBe(true);
      expect(r.winningLines).toBeGreaterThan(0);
      let s = initialState(p);
      for (const t of r.bestLine!) {
        for (const st of t.steps) s = applyActivation(p, s, st.act); // 불법이면 예외
        s = endTurn(p, s);
      }
      const e = evaluate(p, s);
      expect(e.cleared).toBe(true);
      expect(e.stars).toBe(r.bestStars);
    }, 120_000);
  }
});
