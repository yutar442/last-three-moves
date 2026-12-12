import { describe, expect, it } from 'vitest';
import { step, type Activation, type Cell } from '../src/engine';
import { EXAMPLE_PUZZLES } from '../src/puzzles/examples';
import { solve } from '../src/solver/solver';
import { Game, shareText } from '../web/game';

/** 화면에서 누르는 순서 그대로 차례 하나를 둔다: 아군 칸 → 이동 칸 → 대상 두 번(또는 행동 안 함). */
function tapActivation(g: Game, a: Activation): void {
  const from = g.s.pos[a.slot];
  expect(g.tapCell(from).kind).toBe('select');
  expect(g.moveTargets()).toContain(a.dest);
  expect(g.tapCell(a.dest).kind).toBe('move');
  expect(g.phase()).toBe('act');
  if (a.action.type === 'skip') {
    expect(g.skip().kind).toBe('act');
    return;
  }
  const cell: Cell = a.action.type === 'push' ? step(a.dest, a.action.dir) : a.action.target;
  expect(g.actionTargets().get(cell)).toEqual(a.action);
  expect(g.tapCell(cell).kind).toBe('preview');
  expect(g.tapCell(cell).kind).toBe('act');
}

describe('화면 컨트롤러로 예제 퍼즐 끝까지 풀기', () => {
  for (const p of EXAMPLE_PUZZLES) {
    it(`${p.id}: 검증기의 최고 별 풀이를 탭으로 두면 같은 별로 클리어`, () => {
      const r = solve(p);
      expect(r.bestLine).not.toBeNull();
      const g = new Game(p);
      for (const turn of r.bestLine!) {
        for (const st of turn.steps) tapActivation(g, st.act);
        expect(g.over).toBe(false);
        g.endTurn();
      }
      const e = g.evaluation();
      expect(e.cleared).toBe(true);
      expect(e.stars).toBe(r.bestStars);
      expect(g.over).toBe(true);
      expect(g.log).toHaveLength(3);
      const text = shareText(g);
      expect(text.split('\n')).toHaveLength(5);
      expect(text).toContain('⭐'.repeat(r.bestStars));
    });
  }
});

describe('조작 규칙', () => {
  const p = EXAMPLE_PUZZLES[0];

  it('이동은 되돌릴 수 있고, 되돌리면 같은 아군이 다시 이동 단계', () => {
    const g = new Game(p);
    const start = g.s;
    g.select(1);
    const dest = g.moveTargets().find((c) => c !== start.pos[1])!;
    g.tapCell(dest);
    expect(g.s.pos[1]).toBe(dest);
    expect(g.canUndo()).toBe(true);
    expect(g.undo()).toBe(true);
    expect(g.s).toBe(start);
    expect(g.phase()).toBe('move');
    expect(g.log[0].touched[1]).toBe(false);
  });

  it('이동한 아군이 행동을 마치기 전에는 다른 아군을 고를 수 없음', () => {
    const g = new Game(p);
    g.select(1);
    g.tapCell(g.s.pos[1]); // 제자리
    expect(g.phase()).toBe('act');
    expect(g.select(0).kind).toBe('refused');
    expect(g.skip().kind).toBe('act');
    expect(g.select(0).kind).toBe('select');
  });

  it('미리 보기는 실제 상태를 바꾸지 않고, 되돌리기로 취소된다. 확정한 행동은 되돌리지 않음', () => {
    const g = new Game(p);
    g.select(1);
    g.tapCell(g.s.pos[1]);
    const [cell] = g.actionTargets().keys();
    const before = g.s;
    expect(g.tapCell(cell).kind).toBe('preview');
    expect(g.s).toBe(before);
    expect(g.display).not.toBe(before);
    expect(g.undo()).toBe(true);
    expect(g.preview).toBeNull();
    g.tapCell(cell);
    g.tapCell(cell);
    expect(g.s.acted & 2).toBe(2);
    expect(g.canUndo()).toBe(false);
    expect(g.undo()).toBe(false);
  });

  it('맞바꾸기 미리 보기: 확정 표시는 대상이 옮겨 갈 칸(아군의 원래 칸)이고, 그 칸을 눌러도 확정', () => {
    const g = new Game(p);
    g.select(1);
    const own = g.s.pos[1];
    g.tapCell(own);
    const [cell, action] = [...g.actionTargets()].find(([, a]) => a.type === 'swap')!;
    g.tapCell(cell);
    expect(g.preview!.cell).toBe(cell);
    expect(g.preview!.landing).toBe(own);
    expect(g.tapCell(own).kind).toBe('act');
    expect(g.s.pos[1]).toBe(cell);
    expect(action).toEqual({ type: 'swap', target: cell });
  });

  it('행동 안 하고 이동만 한 아군이 있어도 턴을 끝낼 수 있음', () => {
    const g = new Game(p);
    g.select(2);
    g.tapCell(g.s.pos[2]);
    g.endTurn();
    expect(g.s.turn).toBe(1);
    expect(g.s.pending).toBe(-1);
  });

  it('밀치기 대상 칸은 밀 방향의 옆 칸', () => {
    const g = new Game(EXAMPLE_PUZZLES[1]); // ex2: P 아래에 S
    g.select(0);
    g.tapCell(g.s.pos[0]);
    const below = step(g.s.pos[0], 'S');
    expect(g.actionTargets().get(below)).toEqual({ type: 'push', dir: 'S' });
  });
});
