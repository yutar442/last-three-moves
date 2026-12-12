// 한 판의 진행(선택·이동·미리 보기·확정·되돌리기·턴 끝)을 맡는 컨트롤러. DOM 없음 → 테스트 가능.
// 규칙은 모두 엔진(src/engine)에 맡기고, 여기서는 화면 조작을 엔진 호출로 옮기기만 한다.
import {
  applyAction,
  applyMove,
  endTurn,
  evaluate,
  intents,
  isLost,
  legalActions,
  legalMoves,
  occupancy,
  readyAllies,
  step,
  initialState,
  TURNS,
  type Action,
  type Cell,
  type Evaluation,
  type GameEvent,
  type Intent,
  type Puzzle,
  type State,
} from '../src/engine';

/** 탭 한 번의 결과. 화면은 kind 에 따라 연출하고 다시 그린다. */
export type TapResult =
  | { kind: 'select'; slot: number }
  | { kind: 'deselect' }
  | { kind: 'move'; events: GameEvent[] }
  | { kind: 'preview' }
  | { kind: 'act'; events: GameEvent[] }
  | { kind: 'info'; slot: number }
  | { kind: 'refused'; reason: string }
  | { kind: 'none' };

export interface Preview {
  cell: Cell;
  action: Action;
  /** 이 행동을 확정했을 때의 상태(아직 확정 전). */
  state: State;
  /**
   * 대상 유닛이 행동 뒤 서게 될 칸(밀린 칸, 맞바꾼 자리). 대상이 움직이지 않으면 cell 과 같다.
   * 화면은 「확정」 표시를 여기에 그리고, cell 과 이 칸 어느 쪽을 눌러도 확정된다.
   */
  landing: Cell;
}

/** 공유 격자용 턴 기록. */
export interface TurnLog {
  /** 아군 slot 0..2 가 이번 턴 이동이나 행동을 했는가. */
  touched: boolean[];
  /** 이번 턴 쓰러진 적 수. */
  kills: number;
}

export class Game {
  readonly p: Puzzle;
  s: State;
  /** 고른 아군(-1 없음). 이동한 아군이 있으면 그 아군. */
  selected = -1;
  preview: Preview | null = null;
  /** 이동 전 상태(이동을 되돌릴 때). 행동을 확정하면 비운다. */
  private beforeMove: State | null = null;
  readonly log: TurnLog[] = [];

  constructor(p: Puzzle) {
    this.p = p;
    this.s = initialState(p);
    this.log.push(newLog());
  }

  // ─── 읽기 ────────────────────────────────────────────
  get over(): boolean {
    return this.s.turn >= TURNS || isLost(this.p, this.s);
  }
  /** 판에 그릴 상태: 미리 보기 중이면 미리 보기 결과. */
  get display(): State {
    return this.preview?.state ?? this.s;
  }
  evaluation(): Evaluation {
    return evaluate(this.p, this.s);
  }
  /** 지금 판에 그릴 적 예고(미리 보기 결과 기준, 아군이 움직일 때마다 바뀐다). */
  intents(): Intent[] {
    const d = this.display;
    if (d.turn >= TURNS || isLost(this.p, d)) return [];
    return intents(this.p, d);
  }
  readyAllies(): number[] {
    return readyAllies(this.p, this.s);
  }
  /** 이동 단계: 고른 아군이 갈 수 있는 칸(자기 칸 = 제자리). */
  moveTargets(): Cell[] {
    if (this.over || this.selected < 0 || this.s.pending >= 0) return [];
    return legalMoves(this.p, this.s, this.selected);
  }
  /** 행동 단계: 탭할 칸 → 행동. 이동(또는 제자리)을 마친 아군만. */
  actionTargets(): Map<Cell, Action> {
    const out = new Map<Cell, Action>();
    const slot = this.s.pending;
    if (this.over || slot < 0) return out;
    const at = this.s.pos[slot];
    for (const a of legalActions(this.p, this.s, slot)) {
      if (a.type === 'push') out.set(step(at, a.dir), a);
      else if (a.type === 'swap' || a.type === 'shield') out.set(a.target, a);
    }
    return out;
  }
  phase(): 'over' | 'act' | 'move' | 'pick' {
    if (this.over) return 'over';
    if (this.s.pending >= 0) return 'act';
    if (this.selected >= 0) return 'move';
    return 'pick';
  }
  canUndo(): boolean {
    return !this.over && (this.preview !== null || this.beforeMove !== null);
  }

  // ─── 조작 ────────────────────────────────────────────
  /** 아군 카드나 아군 칸을 눌러 고르기. */
  select(slot: number): TapResult {
    if (this.over) return { kind: 'none' };
    const pending = this.s.pending;
    if (pending >= 0 && slot !== pending)
      return { kind: 'refused', reason: '이동한 아군의 행동을 먼저 마치세요(또는 되돌리기).' };
    if (!this.readyAllies().includes(slot)) {
      if (this.s.pos[slot] < 0) return { kind: 'refused', reason: '쓰러진 아군입니다.' };
      return { kind: 'refused', reason: '이번 턴 차례를 이미 썼습니다.' };
    }
    if (pending < 0 && this.selected === slot) {
      this.selected = -1;
      return { kind: 'deselect' };
    }
    this.selected = slot;
    return { kind: 'select', slot };
  }

  tapCell(c: Cell): TapResult {
    if (this.over) return { kind: 'none' };
    const { p, s } = this;
    const occ = occupancy(p, s)[c];

    // 행동 단계: 대상을 한 번 누르면 미리 보기, 같은 대상을 한 번 더 누르면 확정.
    if (s.pending >= 0) {
      const pv = this.preview;
      if (pv && (pv.cell === c || pv.landing === c)) return this.commit(pv.action);
      const action = this.actionTargets().get(c);
      if (action) {
        const state = applyAction(p, s, s.pending, action);
        const landing = occ >= 0 && state.pos[occ] >= 0 ? state.pos[occ] : c;
        this.preview = { cell: c, action, state, landing };
        return { kind: 'preview' };
      }
      if (this.preview) {
        this.preview = null;
        return { kind: 'none' };
      }
      if (occ >= 0 && p.slots[occ].side === 'enemy') return { kind: 'info', slot: occ };
      return { kind: 'refused', reason: '빛나는 칸이 행동 대상입니다. 행동하지 않으려면 「행동 안 함」.' };
    }

    // 이동 단계
    if (this.selected >= 0 && this.moveTargets().includes(c)) {
      const events: GameEvent[] = [];
      this.beforeMove = s;
      this.s = applyMove(p, s, this.selected, c, events);
      if (c !== this.beforeMove.pos[this.selected]) this.log[this.log.length - 1].touched[this.selected] = true;
      return { kind: 'move', events };
    }
    if (occ >= 0 && p.slots[occ].side === 'ally') return this.select(occ);
    if (occ >= 0) return { kind: 'info', slot: occ };
    if (this.selected >= 0) {
      this.selected = -1;
      return { kind: 'deselect' };
    }
    return { kind: 'none' };
  }

  /** 이동한(또는 고른) 아군이 행동 없이 차례를 마침. */
  skip(): TapResult {
    if (this.over) return { kind: 'none' };
    const slot = this.s.pending >= 0 ? this.s.pending : this.selected;
    if (slot < 0) return { kind: 'none' };
    return this.commit({ type: 'skip' }, slot);
  }

  /** 미리 보기 취소 → 이동 취소 순서로 한 단계 되돌린다. 확정한 행동은 되돌리지 않는다(규칙). */
  undo(): boolean {
    if (this.over) return false;
    if (this.preview) {
      this.preview = null;
      return true;
    }
    if (this.beforeMove) {
      const slot = this.s.pending;
      this.s = this.beforeMove;
      this.beforeMove = null;
      this.selected = slot;
      // 이동을 되돌렸으니 이번 턴 기록도 되돌림(행동을 확정하기 전에는 다른 흔적이 없음)
      this.log[this.log.length - 1].touched[slot] = false;
      return true;
    }
    return false;
  }

  /**
   * 턴 끝. 이동만 하고 행동을 안 한 아군이 있으면 「행동 안 함」으로 마친 뒤 적 단계.
   * 돌려주는 사건 = (그 마무리 사건) + 적 단계 사건.
   */
  endTurn(): GameEvent[] {
    if (this.over) return [];
    const events: GameEvent[] = [];
    if (this.s.pending >= 0) {
      this.s = applyAction(this.p, this.s, this.s.pending, { type: 'skip' }, events);
    }
    this.preview = null;
    this.beforeMove = null;
    this.selected = -1;
    this.s = endTurn(this.p, this.s, events);
    this.countKills(events);
    if (!this.over) this.log.push(newLog());
    return events;
  }

  private commit(action: Action, slot = this.s.pending): TapResult {
    const events: GameEvent[] = [];
    this.s = applyAction(this.p, this.s, slot, action, events);
    if (action.type !== 'skip') this.log[this.log.length - 1].touched[slot] = true;
    this.countKills(events);
    this.preview = null;
    this.beforeMove = null;
    this.selected = -1;
    return { kind: 'act', events };
  }

  private countKills(events: GameEvent[]): void {
    const cur = this.log[this.log.length - 1];
    for (const e of events) if (e.type === 'death' && this.p.slots[e.slot].side === 'enemy') cur.kills++;
  }
}

function newLog(): TurnLog {
  return { touched: [false, false, false], kills: 0 };
}

/** 결과 공유용 이모지 격자(스타일 가이드 4장). 판 위치·경로는 넣지 않는다. */
export function shareText(g: Game, label = g.p.id): string {
  const e = g.evaluation();
  const head = `마지막 세 수 #${label} ${e.cleared ? '⭐'.repeat(e.stars) : '✖'}`;
  const turns = g.log.map(
    (t, i) => `${i + 1}턴 ${t.touched.map((b) => (b ? '🟦' : '⬛')).join('')} 💀${t.kills}`,
  );
  const lanterns = g.p.lanterns.map((_, i) => (g.s.lanterns & (1 << i) ? '🏮' : '💥')).join('');
  const allies = [0, 1, 2]
    .map((i) => (g.s.hp[i] <= 0 ? '🪦' : g.s.hp[i] < g.p.slots[i].maxHp ? '🩹' : '💙'))
    .join('');
  return [head, ...turns, `${lanterns} ${allies}`].join('\n');
}
