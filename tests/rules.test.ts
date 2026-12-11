import { describe, expect, it } from 'vitest';
import {
  applyAction,
  applyActivation,
  applyMove,
  endTurn,
  evaluate,
  initialState,
  intents,
  legalActions,
  legalMoves,
  parseCell as C,
  parsePuzzle,
  RULES,
  TURNS,
  type EnemySpec,
  type Puzzle,
  type State,
} from '../src/engine';

/** 테스트용 퍼즐. 아군 P/S/B 와 등불 L 은 지도에 반드시 있어야 한다. */
function mk(map: string[], enemies: Record<string, EnemySpec> = {}): Puzzle {
  return parsePuzzle({ id: 't', name: 't', map, enemies });
}
const slotOf = (p: Puzzle, id: string): number => p.slots.findIndex((d) => d.id === id);
const at = (p: Puzzle, s: State, id: string): number => s.pos[slotOf(p, id)];
const hp = (p: Puzzle, s: State, id: string): number => s.hp[slotOf(p, id)];
const P = 0;
const S = 1;
const B = 2;

describe('퍼즐 읽기', () => {
  it('지도에서 아군·적·등불·바위 위치를 읽는다', () => {
    const p = mk(['P....L', '.#....', '..a...', '......', '......', 'S...BL'], { a: { kind: 'shooter', dirs: 'N' } });
    expect(p.slots.map((d) => d.id)).toEqual(['P', 'S', 'B', 'a']);
    expect(p.slots[3].dirs).toEqual(['N', 'N', 'N']);
    expect(p.lanterns).toEqual([C('F1'), C('F6')]);
    expect(p.rock[C('B2')]).toBe(true);
    const s = initialState(p);
    expect(at(p, s, 'a')).toBe(C('C3'));
    expect(hp(p, s, 'P')).toBe(RULES.allyHp);
  });

  it('잘못된 정의는 거부한다', () => {
    expect(() => mk(['P....L', '......', '..a...', '......', '......', 'S...BL'])).toThrow();
    expect(() => mk(['P....L', '......', '......', '......', '......', 'S....L'])).toThrow();
    expect(() => mk(['P....L', '......', '..a...', '......', '......', 'S...BL'], { a: { kind: 'charger' } })).toThrow();
  });
});

describe('이동', () => {
  it(`빈칸으로만 ${RULES.moveRange}걸음까지 간다`, () => {
    const p = mk(['......', '......', '..P...', '......', '......', 'S...BL']);
    const s = initialState(p);
    const moves = legalMoves(p, s, P);
    expect(moves).toContain(C('C3'));
    // 맨해튼 거리 이하만
    for (const c of moves) {
      const dx = Math.abs((c % 6) - 2);
      const dy = Math.abs(Math.floor(c / 6) - 2);
      expect(dx + dy).toBeLessThanOrEqual(RULES.moveRange);
    }
    expect(moves).toContain(C('C1'));
  });

  it('바위·유닛을 통과하지 못한다', () => {
    const p = mk(['......', '..#...', '.#P#..', '..#...', '......', 'S...BL']);
    const s = initialState(p);
    expect(legalMoves(p, s, P)).toEqual([C('C3')]);
  });

  it('행동 전 다른 아군은 움직일 수 없고, 같은 아군은 두 번 이동할 수 없다', () => {
    const p = mk(['......', '......', '..P...', '......', '......', 'S...BL']);
    const s1 = applyMove(p, initialState(p), P, C('C4'));
    expect(() => applyMove(p, s1, S, C('B6'))).toThrow();
    expect(() => applyMove(p, s1, P, C('C5'))).toThrow();
    const s2 = applyAction(p, s1, P, { type: 'skip' });
    expect(() => applyMove(p, s2, P, C('C5'))).toThrow(); // 행동 후 이동 불가
    expect(() => applyMove(p, s2, S, C('B6'))).not.toThrow();
  });

  it('이동은 새 상태를 돌려주므로 원래 상태로 되돌릴 수 있다', () => {
    const p = mk(['......', '......', '..P...', '......', '......', 'S...BL']);
    const s0 = initialState(p);
    const s1 = applyMove(p, s0, P, C('C4'));
    expect(at(p, s0, 'P')).toBe(C('C3'));
    expect(at(p, s1, 'P')).toBe(C('C4'));
  });
});

describe('밀치기', () => {
  it('옆 칸의 적을 한 칸 민다', () => {
    const p = mk(['......', '..Pa..', '......', '......', '......', 'S...BL'], { a: { kind: 'bomber' } });
    const s = applyAction(p, initialState(p), P, { type: 'push', dir: 'E' });
    expect(at(p, s, 'a')).toBe(C('E2'));
    expect(hp(p, s, 'a')).toBe(1);
  });

  it('판 끝에 부딪히면 피해 1', () => {
    const p = mk(['....Pa', '......', '......', '......', '......', 'S...BL'], { a: { kind: 'bomber', hp: 2 } });
    const s = applyAction(p, initialState(p), P, { type: 'push', dir: 'E' });
    expect(at(p, s, 'a')).toBe(C('F1'));
    expect(hp(p, s, 'a')).toBe(1);
  });

  it('다른 유닛에 부딪히면 둘 다 피해 1', () => {
    const p = mk(['..Pab.', '......', '......', '......', '......', 'S...BL'], {
      a: { kind: 'bomber', hp: 2 },
      b: { kind: 'bomber', hp: 2 },
    });
    const s = applyAction(p, initialState(p), P, { type: 'push', dir: 'E' });
    expect(at(p, s, 'a')).toBe(C('D1'));
    expect(hp(p, s, 'a')).toBe(1);
    expect(hp(p, s, 'b')).toBe(1);
  });

  it('바위에 부딪히면 대상만 피해', () => {
    const p = mk(['.Pa#..', '......', '......', '......', '......', 'S...BL'], { a: { kind: 'bomber', hp: 2 } });
    const s = applyAction(p, initialState(p), P, { type: 'push', dir: 'E' });
    expect(hp(p, s, 'a')).toBe(1);
    expect(at(p, s, 'a')).toBe(C('C1'));
  });

  it('등불에 부딪히면 등불이 꺼지고 판이 끝난다', () => {
    const p2 = mk(['..P...', '..b...', '..L...', '......', '......', 'S...BL'], { b: { kind: 'bomber', hp: 2 } });
    const s2 = applyAction(p2, initialState(p2), P, { type: 'push', dir: 'S' });
    expect(hp(p2, s2, 'b')).toBe(1);
    expect(evaluate(p2, s2).lanternsLeft).toBe(1);
    expect(evaluate(p2, s2).finished).toBe(true);
    expect(evaluate(p2, s2).cleared).toBe(false);
  });

  it('아군도 밀 수 있다', () => {
    const p = mk(['..PS..', '......', '......', '......', '......', '....BL']);
    const s = applyAction(p, initialState(p), P, { type: 'push', dir: 'E' });
    expect(at(p, s, 'S')).toBe(C('E1'));
  });

  it('빈칸·바위·등불은 밀 대상이 아니다', () => {
    const p = mk(['.#PL..', '......', '......', '......', '......', 'S...BL']);
    expect(legalActions(p, initialState(p), P)).toEqual([{ type: 'skip' }]);
  });
});

describe('맞바꾸기', () => {
  it(`${RULES.swapRange}칸 안의 적과 자리를 바꾼다`, () => {
    const p = mk(['S.....', '......', '.a....', '......', 'P.....', '....BL'], { a: { kind: 'bomber' } });
    const s = applyAction(p, initialState(p), S, { type: 'swap', target: C('B3') });
    expect(at(p, s, 'S')).toBe(C('B3'));
    expect(at(p, s, 'a')).toBe(C('A1'));
  });

  it('사거리 밖은 안 된다', () => {
    const p = mk(['S.....', '......', '......', '...a..', 'P.....', '....BL'], { a: { kind: 'bomber' } });
    const targets = legalActions(p, initialState(p), S).filter((a) => a.type === 'swap');
    expect(targets).toEqual([]);
  });
});

describe('막기', () => {
  it('방패는 그 칸의 공격을 한 번 막는다', () => {
    // 사격 a 가 서쪽으로 쏨 → 첫 대상은 등불 B1. B 가 C2 에서 B1... 은 대각이므로 B 를 B2 에 둔다.
    const p = mk(['.L..a.', '.B....', '......', '......', '......', 'P...SL'], { a: { kind: 'shooter', dirs: 'W' } });
    let s = applyAction(p, initialState(p), B, { type: 'shield', target: C('B1') });
    s = endTurn(p, s);
    expect(evaluate(p, s).lanternsLeft).toBe(2);
    expect(s.shield).toBe(-1); // 턴이 끝나면 사라짐
  });

  it('두 번째 공격은 막지 못한다', () => {
    // a 와 b 가 둘 다 등불 B1 을 쏜다. 방패는 a 의 한 발만 막는다.
    const p = mk(['BL..a.', '......', '......', '.b....', '......', 'P...SL'], {
      a: { kind: 'shooter', dirs: 'W' },
      b: { kind: 'shooter', dirs: 'N' },
    });
    let s = applyAction(p, initialState(p), B, { type: 'shield', target: C('B1') });
    s = endTurn(p, s);
    expect(evaluate(p, s).lanternsLeft).toBe(1);
  });

  it('방패는 칸에 붙는다: 나중에 그 칸으로 들어온 유닛도 보호', () => {
    // 막기가 빈칸 E2 에 방패 → 맞바꾸기가 E2 로 들어감 → 사격(E열 남쪽)이 방패에 막힘
    const p = mk(['....a.', '...B..', '......', '....S.', '......', 'P....L'], { a: { kind: 'shooter', dirs: 'S' } });
    let s = applyAction(p, initialState(p), B, { type: 'shield', target: C('E2') });
    s = applyActivation(p, s, { slot: S, dest: C('E2'), action: { type: 'skip' } });
    s = endTurn(p, s);
    expect(hp(p, s, 'S')).toBe(RULES.allyHp);
  });
});

describe('적: 돌진', () => {
  it('끝까지 달려 처음 닿는 것을 친다', () => {
    const p = mk(['a...L.', '......', '......', '......', '......', 'PSB..L'], { a: { kind: 'charger', dirs: 'E' } });
    const s = endTurn(p, initialState(p));
    expect(at(p, s, 'a')).toBe(C('D1'));
    expect(evaluate(p, s).lanternsLeft).toBe(1);
  });

  it('판 끝까지 가면 아무것도 치지 않는다', () => {
    const p = mk(['a.....', '......', '......', '......', '......', 'PSB..L'], { a: { kind: 'charger', dirs: 'E' } });
    const s = endTurn(p, initialState(p));
    expect(at(p, s, 'a')).toBe(C('F1'));
  });

  it('밀려나도 방향은 그대로 → 다른 적을 친다', () => {
    // 돌진 a 는 동쪽으로 등불을 칠 예정. a 를 2행으로 옮기면 2행에서 동쪽으로 달려 b 를 친다.
    const p = mk(['a...L.', 'P...b.', '......', '......', '......', 'S.B..L'], {
      a: { kind: 'charger', dirs: 'E' },
      b: { kind: 'bomber' },
    });
    expect(intents(p, initialState(p))[0].cells).toEqual([C('E1')]);
    // 맞바꾸기로 a 를 2행으로 옮긴다.
    const p2 = mk(['a...L.', '.S..b.', '......', '......', '......', 'P.B..L'], {
      a: { kind: 'charger', dirs: 'E' },
      b: { kind: 'bomber' },
    });
    let s = applyAction(p2, initialState(p2), S, { type: 'swap', target: C('A1') });
    expect(at(p2, s, 'a')).toBe(C('B2'));
    s = endTurn(p2, s);
    expect(hp(p2, s, 'b')).toBe(0); // 돌진이 폭발을 쳐서 쓰러뜨림
    expect(at(p2, s, 'a')).toBe(C('D2'));
    expect(evaluate(p2, s).lanternsLeft).toBe(2);
    // 폭발 b 는 이미 쓰러져 공격하지 못함(돌진 a 가 먼저 행동)
    expect(hp(p2, s, 'S')).toBe(RULES.allyHp);
  });
});

describe('적: 사격', () => {
  it('한 줄로 쏴서 처음 맞는 것만 맞힌다', () => {
    const p = mk(['a.P.L.', '......', '......', '......', '......', 'S.B..L'], { a: { kind: 'shooter', dirs: 'E' } });
    const s = endTurn(p, initialState(p));
    expect(hp(p, s, 'P')).toBe(RULES.allyHp - 1);
    expect(evaluate(p, s).lanternsLeft).toBe(2);
  });

  it('바위가 막는다', () => {
    const p = mk(['a.#.L.', '......', '......', '......', '......', 'PSB..L'], { a: { kind: 'shooter', dirs: 'E' } });
    const s = endTurn(p, initialState(p));
    expect(evaluate(p, s).lanternsLeft).toBe(2);
  });

  it('턴마다 방향이 바뀐다', () => {
    const p = mk(['a...L.', '......', 'L.....', '......', '......', 'PSB...'], { a: { kind: 'shooter', dirs: 'WSE' } });
    let s = endTurn(p, initialState(p)); // 서: 판 끝
    expect(evaluate(p, s).lanternsLeft).toBe(2);
    s = endTurn(p, s); // 남: A3 등불
    expect(evaluate(p, s).lanternsLeft).toBe(1);
  });
});

describe('적: 폭발', () => {
  it('주변 8칸 모두(적 포함)에 피해 1', () => {
    const p = mk(['.L....', '.ab...', '..P...', '......', '......', 'S.B..L'], {
      a: { kind: 'bomber' },
      b: { kind: 'bomber' },
    });
    const s = endTurn(p, initialState(p));
    // a 가 먼저 터져 등불 B1, b, P 에 피해. b 는 쓰러져 터지지 못함.
    expect(evaluate(p, s).lanternsLeft).toBe(1);
    expect(hp(p, s, 'b')).toBe(0);
    expect(hp(p, s, 'P')).toBe(RULES.allyHp - 1);
    expect(hp(p, s, 'a')).toBe(1);
  });
});

describe('적: 구멍', () => {
  const spec = {
    h: { kind: 'spawner' as const, spawns: [{ turn: 1, at: 'C3', kind: 'shooter' as const, dirs: 'W' }] },
  };
  const map = ['h.....', '......', '......', '..P...', '......', 'S.B..L'];

  it('정해진 칸이 비어 있으면 다음 턴 적이 나온다', () => {
    const p = mk(map, spec);
    expect(intents(p, initialState(p))[0].spawnAt).toBe(C('C3'));
    const s = endTurn(p, initialState(p));
    expect(at(p, s, 'h1')).toBe(C('C3'));
    expect(intents(p, s).some((i) => i.slot === slotOf(p, 'h1') && i.dir === 'W')).toBe(true);
  });

  it('그 칸을 막고 있으면 나오지 않는다', () => {
    const p = mk(map, spec);
    const s0 = applyActivation(p, initialState(p), { slot: P, dest: C('C3'), action: { type: 'skip' } });
    const s = endTurn(p, s0);
    expect(at(p, s, 'h1')).toBe(-1);
    expect(hp(p, s, 'h1')).toBe(0);
  });

  it('구멍이 쓰러지면 나오지 않는다', () => {
    const p = mk(['.h....', '.P....', '......', '......', '......', 'S.B..L'], {
      h: { kind: 'spawner', spawns: [{ turn: 1, at: 'C3', kind: 'bomber' }] },
    });
    const s0 = applyAction(p, initialState(p), P, { type: 'push', dir: 'N' }); // 판 끝에 부딪혀 쓰러짐
    expect(hp(p, s0, 'h')).toBe(0);
    const s = endTurn(p, s0);
    expect(at(p, s, 'h1')).toBe(-1);
  });
});

describe('사건 기록', () => {
  it('적 단계의 공격·피해·쓰러짐을 순서대로 남긴다', () => {
    const p = mk(['a.b...', '......', '......', '......', '......', 'PSB..L'], {
      a: { kind: 'charger', dirs: 'E' },
      b: { kind: 'shooter', dirs: 'S' },
    });
    const ev: import('../src/engine').GameEvent[] = [];
    endTurn(p, initialState(p), ev);
    expect(ev.map((e) => e.type)).toEqual(['attack', 'move', 'damage', 'death']);
  });
});

describe('평가', () => {
  it('3턴 끝에 등불이 모두 남으면 클리어, 무피해·전멸로 별 추가', () => {
    const p = mk(['......', '......', '..P...', '......', '......', 'S.B..L']);
    let s = initialState(p);
    expect(evaluate(p, s).finished).toBe(false);
    for (let t = 0; t < TURNS; t++) s = endTurn(p, s);
    const e = evaluate(p, s);
    expect(e).toMatchObject({ finished: true, cleared: true, noAllyDamage: true, allEnemiesDead: true, stars: 3 });
  });

  it('아군이 다치면 무피해 별이 없다', () => {
    const p = mk(['a.P...', '......', '......', '......', '......', 'S.B..L'], { a: { kind: 'shooter', dirs: 'E' } });
    let s = initialState(p);
    for (let t = 0; t < TURNS; t++) s = endTurn(p, s);
    const e = evaluate(p, s);
    expect(e.cleared).toBe(true);
    expect(e.noAllyDamage).toBe(false);
    expect(e.allEnemiesDead).toBe(false);
    expect(e.stars).toBe(1);
  });

  it('끝난 판에서는 더 둘 수 없다', () => {
    const p = mk(['......', '......', '..P...', '......', '......', 'S.B..L']);
    let s = initialState(p);
    for (let t = 0; t < TURNS; t++) s = endTurn(p, s);
    expect(() => endTurn(p, s)).toThrow();
    expect(() => applyAction(p, s, P, { type: 'skip' })).toThrow();
  });
});
