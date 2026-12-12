// 화면 그리기와 입력. 규칙 판단은 Game(→ 엔진)에 맡기고 여기서는 그리기·연출만 한다.
import {
  cellName,
  cloneState,
  describeAction,
  DELTA,
  DIR_NAME,
  kindName,
  occupancy,
  SIZE,
  step,
  TURNS,
  xOf,
  yOf,
  type Cell,
  type Dir,
  type GameEvent,
  type Intent,
  type Puzzle,
  type State,
} from '../src/engine';
import { Game, shareText, type TapResult } from './game';
import { artUrl, pic } from './art';
import { ICON } from './icons';

const ENEMY = '#D55E00';
const ARROW: Record<Dir, string> = { N: '↑', E: '→', S: '↓', W: '←' };
const ALLY_KEY = ['P', 'S', 'B'];

const reducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const sleep = (ms: number): Promise<void> =>
  new Promise((r) => setTimeout(r, reducedMotion() ? Math.min(ms, 60) : ms));

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  html = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (html) el.innerHTML = html;
  return el;
}

/** 적의 고정 순서 번호(1부터, 지도 글자 순 → 소환된 적). 공격 순서와 같다. */
const orderNo = (p: Puzzle, slot: number): number => slot - p.slots.findIndex((d) => d.side === 'enemy') + 1;
const unitLabel = (p: Puzzle, slot: number): string =>
  p.slots[slot].side === 'ally'
    ? `${kindName(p.slots[slot].kind)}(${ALLY_KEY[slot]})`
    : `${orderNo(p, slot)}번 ${kindName(p.slots[slot].kind)}`;

const bestKey = (id: string): string => `ltm.best.${id}`;
export function loadBest(id: string): number {
  try {
    return Number(localStorage.getItem(bestKey(id)) ?? 0) || 0;
  } catch {
    return 0;
  }
}
function saveBest(id: string, stars: number): void {
  try {
    if (stars > loadBest(id)) localStorage.setItem(bestKey(id), String(stars));
  } catch {
    /* 저장 못 해도 진행에는 문제없음 */
  }
}

// ─── 예고 그림(SVG, 칸 하나 = 100) ─────────────────────────────
const cx = (c: Cell): number => xOf(c) * 100 + 50;
const cy = (c: Cell): number => yOf(c) * 100 + 50;

function arrowSvg(x1: number, y1: number, x2: number, y2: number, dir: Dir, dashed: boolean): string {
  const [dx, dy] = DELTA[dir];
  const bx = x2 - dx * 18;
  const by = y2 - dy * 18;
  const px = -dy * 13;
  const py = dx * 13;
  const dash = dashed ? ' stroke-dasharray="10 8"' : '';
  const head = artUrl('arrow');
  // PNG 화살표(오른쪽 기본형, 끝이 그림 너비의 84% 지점)를 방향대로 돌려 끝에 붙인다.
  const W = 64;
  const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
  const sx = head ? x2 - dx * Math.min(30, len) : bx;
  const sy = head ? y2 - dy * Math.min(30, len) : by;
  const shaft =
    len > 30 || !head
      ? `<path d="M${x1} ${y1} L${sx} ${sy}" stroke="#fff" stroke-width="${dashed ? 9 : 13}" stroke-linecap="round"${dash}/>` +
        `<path d="M${x1} ${y1} L${sx} ${sy}" stroke="${ENEMY}" stroke-width="${dashed ? 5 : 8}" stroke-linecap="round"${dash}/>`
      : '';
  if (head) {
    const rot = { E: 0, S: 90, W: 180, N: -90 }[dir];
    return (
      shaft +
      `<image href="${head}" x="${x2 - W * 0.84}" y="${y2 - W / 2}" width="${W}" height="${W}" transform="rotate(${rot} ${x2} ${y2})"/>`
    );
  }
  return (
    shaft +
    `<path d="M${x2} ${y2} L${bx + px} ${by + py} L${bx - px} ${by - py} Z" fill="${ENEMY}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>`
  );
}

const cellRect = (c: Cell, cls: string): string =>
  `<rect class="${cls}" x="${xOf(c) * 100 + 4}" y="${yOf(c) * 100 + 4}" width="92" height="92" rx="8"/>`;

/** under: 빗금·대상 테두리(유닛 아래), over: 화살표·등불 고리(유닛 위). targets: 피해를 받을 칸. */
function telegraph(p: Puzzle, s: State, list: Intent[]): { under: string; over: string; targets: Set<Cell> } {
  const g = occupancy(p, s);
  const hatch = new Set<Cell>();
  const targets = new Set<Cell>();
  let over = '';
  let under = '';
  for (const it of list) {
    const from = it.from;
    if (it.kind === 'charger' && it.dir) {
      const dir = it.dir;
      const [dx, dy] = DELTA[dir];
      const stop = it.stopAt ?? from;
      for (let c = from; c !== stop; ) {
        c = step(c, dir);
        hatch.add(c);
      }
      const hit = it.cells[0] ?? -1;
      if (hit >= 0) targets.add(hit);
      const reach = stop === from ? 48 : hit >= 0 ? 40 : 44;
      over += arrowSvg(cx(from) + dx * 26, cy(from) + dy * 26, cx(stop) + dx * reach, cy(stop) + dy * reach, dir, false);
      if (stop !== from) under += cellRect(stop, 'stop');
    } else if (it.kind === 'shooter' && it.dir) {
      const dir = it.dir;
      const [dx, dy] = DELTA[dir];
      const t = it.cells[0] ?? -1;
      let ex: number;
      let ey: number;
      if (t >= 0) {
        targets.add(t);
        ex = cx(t) - dx * 34;
        ey = cy(t) - dy * 34;
      } else {
        let last = from;
        while (step(last, dir) >= 0) last = step(last, dir);
        ex = cx(last) + dx * 46;
        ey = cy(last) + dy * 46;
      }
      over += arrowSvg(cx(from) + dx * 26, cy(from) + dy * 26, ex, ey, dir, true);
    } else if (it.kind === 'bomber') {
      for (const c of it.cells) {
        hatch.add(c);
        if (g[c] >= 0 || g[c] === -3) targets.add(c);
      }
      under += `<rect class="bomb-ring" x="${xOf(from) * 100 + 3}" y="${yOf(from) * 100 + 3}" width="94" height="94" rx="6"/>`;
    } else if (it.kind === 'spawner' && it.spawnAt !== undefined) {
      const at = it.spawnAt;
      const sp = p.slots.findIndex((d) => d.spawn && d.spawn.by === it.slot && d.spawn.turn === s.turn);
      const kind = sp >= 0 ? p.slots[sp].kind : 'charger';
      under +=
        `<ellipse class="spawn-hole" cx="${cx(at)}" cy="${cy(at) + 8}" rx="40" ry="26"/>` +
        (artUrl(kind)
          ? `<image href="${artUrl(kind)}" x="${cx(at) - 28}" y="${cy(at) - 28}" width="56" height="56" opacity="0.45"/>`
          : ICON[kind].replace('<svg ', `<svg x="${cx(at) - 22}" y="${cy(at) - 22}" width="44" height="44" opacity="0.45" `));
      over += `<path class="spawn-link" d="M${cx(from)} ${cy(from)} L${cx(at)} ${cy(at)}"/>`;
    }
  }
  let hatchSvg = '';
  const warn = artUrl('warning');
  const tile = (c: Cell): string =>
    warn
      ? `<image href="${warn}" x="${xOf(c) * 100}" y="${yOf(c) * 100}" width="100" height="100" opacity="0.9"/>`
      : `<rect x="${xOf(c) * 100}" y="${yOf(c) * 100}" width="100" height="100" fill="url(#hatch)"/>`;
  for (const c of hatch) hatchSvg += tile(c);
  for (const c of targets) {
    under += cellRect(c, 'target');
    if (g[c] === -3) over += `<circle class="lantern-ring" cx="${cx(c)}" cy="${cy(c)}" r="44"/>`;
    if (!hatch.has(c)) hatchSvg += tile(c);
  }
  return { under: hatchSvg + under, over, targets };
}

const SVG_DEFS =
  '<defs><pattern id="hatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
  `<rect width="16" height="16" fill="${ENEMY}" fill-opacity="0.28"/>` +
  `<rect width="5" height="16" fill="${ENEMY}" fill-opacity="0.7"/></pattern></defs>`;

// ─── 한 판 화면 ────────────────────────────────────────────────
export class PlayView {
  readonly root: HTMLElement;
  private g: Game;
  private busy = false;
  private msg = '';
  private endArmed = false;
  /** 적 단계 연출 중 지금 공격하는 적(순서 띠 강조). */
  private nowSlot = -1;
  private prevTargets: Set<Cell> | null = null;
  private unitEls = new Map<number, HTMLElement>();
  private lanternEls: HTMLElement[] = [];
  private el!: {
    title: HTMLElement;
    status: HTMLElement;
    order: HTMLElement;
    hint: HTMLElement;
    board: HTMLElement;
    under: SVGSVGElement;
    over: SVGSVGElement;
    units: HTMLElement;
    marks: HTMLElement;
    fx: HTMLElement;
    shield: HTMLElement;
    cards: HTMLElement;
    undo: HTMLButtonElement;
    skip: HTMLButtonElement;
    end: HTMLButtonElement;
    overlay: HTMLElement;
  };

  constructor(
    private readonly puzzles: Puzzle[],
    private index: number,
    private readonly onBack: () => void,
    private readonly onHelp: () => void,
  ) {
    this.root = h('div', { class: 'screen play' });
    this.g = new Game(puzzles[index]);
    this.build();
    this.render();
  }

  get game(): Game {
    return this.g;
  }

  private build(): void {
    const root = this.root;
    root.innerHTML = '';
    const top = h('header', { class: 'topbar' });
    const back = h('button', { class: 'icon-btn', 'aria-label': '퍼즐 목록' }, '‹');
    back.onclick = () => !this.busy && this.onBack();
    const title = h('h1', { class: 'title' });
    const help = h('button', { class: 'icon-btn', 'aria-label': '규칙 보기' }, '?');
    help.onclick = () => this.onHelp();
    top.append(back, title, help);

    const status = h('div', { class: 'status' });
    const order = h('div', { class: 'order', 'aria-label': '적 공격 순서' });
    const hint = h('p', { class: 'hint', 'aria-live': 'polite' });

    const wrap = h('div', { class: 'board-wrap' });
    const board = h('div', { class: 'board' });
    const cells = h('div', { class: 'cells' });
    for (let c = 0; c < SIZE * SIZE; c++) {
      const p = this.g.p;
      const cls = ['cell', (xOf(c) + yOf(c)) % 2 ? 'alt' : ''];
      if (p.rock[c]) cls.push('rock');
      const b = h('button', { class: cls.join(' '), 'data-cell': String(c), 'aria-label': cellName(c) });
      b.onclick = () => this.onCell(c);
      cells.append(b);
    }
    const ns = 'http://www.w3.org/2000/svg';
    const under = document.createElementNS(ns, 'svg');
    under.setAttribute('class', 'tele under');
    under.setAttribute('viewBox', '0 0 600 600');
    const overSvg = document.createElementNS(ns, 'svg');
    overSvg.setAttribute('class', 'tele over');
    overSvg.setAttribute('viewBox', '0 0 600 600');
    const units = h('div', { class: 'units' });
    const marks = h('div', { class: 'marks' });
    const fx = h('div', { class: 'fx' });
    const shield = h('div', { class: 'shield-mark hidden' }, pic('shield'));
    board.append(cells, under, units, shield, overSvg, marks, fx);
    wrap.append(board);

    this.lanternEls = this.g.p.lanterns.map((c) => {
      const el = h(
        'div',
        { class: 'piece lantern' },
        `<span class="lit">${pic('lantern')}</span>` +
          (artUrl('lanternOut')
            ? `<span class="unlit">${pic('lanternOut')}</span>`
            : `<span class="unlit fallback">${pic('lantern')}<span class="crack"></span></span>`),
      );
      el.style.transform = `translate(${xOf(c) * 100}%, ${yOf(c) * 100}%)`;
      units.append(el);
      return el;
    });
    this.unitEls.clear();

    const cards = h('div', { class: 'cards' });
    const bar = h('div', { class: 'actions' });
    const undo = h('button', { class: 'btn' }, '↶ 되돌리기');
    const skip = h('button', { class: 'btn' }, '행동 안 함');
    const end = h('button', { class: 'btn primary' }, '턴 끝 ▶');
    undo.onclick = () => this.onUndo();
    skip.onclick = () => this.onSkip();
    end.onclick = () => this.onEnd();
    bar.append(undo, skip, end);

    const overlay = h('div', { class: 'overlay hidden', role: 'dialog', 'aria-modal': 'true' });
    root.append(top, status, order, hint, wrap, cards, bar, overlay);
    this.el = { title, status, order, hint, board, under, over: overSvg, units, marks, fx, shield, cards, undo, skip, end, overlay };
    title.textContent = `${this.g.p.id.toUpperCase()}. ${this.g.p.name}`;
    this.prevTargets = null;
  }

  restart(index = this.index): void {
    this.index = index;
    this.g = new Game(this.puzzles[index]);
    this.busy = false;
    this.msg = '';
    this.endArmed = false;
    this.build();
    this.render();
  }

  // ─── 입력 ───────────────────────────────────────────────
  private async onCell(c: Cell): Promise<void> {
    if (this.busy) return;
    this.endArmed = false;
    const before = this.g.s;
    const r = this.g.tapCell(c);
    await this.handle(r, before);
  }

  private async selectAlly(slot: number): Promise<void> {
    if (this.busy) return;
    this.endArmed = false;
    await this.handle(this.g.select(slot), this.g.s);
  }

  private async handle(r: TapResult, before: State): Promise<void> {
    this.msg = '';
    if (r.kind === 'refused') this.msg = r.reason;
    else if (r.kind === 'info') this.msg = this.enemyInfo(r.slot);
    if (r.kind === 'move' || r.kind === 'act') await this.play(r.events, before, false);
    this.render();
    if (this.g.over) this.showResult();
  }

  private onUndo(): void {
    if (this.busy) return;
    this.endArmed = false;
    this.msg = this.g.undo() ? '' : '확정한 행동은 되돌릴 수 없습니다.';
    this.render();
  }

  private async onSkip(): Promise<void> {
    if (this.busy) return;
    this.endArmed = false;
    const before = this.g.s;
    await this.handle(this.g.skip(), before);
  }

  private async onEnd(): Promise<void> {
    if (this.busy || this.g.over) return;
    const left = this.g.readyAllies().filter((s) => s !== this.g.s.pending).length;
    if (left > 0 && !this.endArmed) {
      this.endArmed = true;
      this.msg = `아직 차례가 남은 아군이 ${left}명 있습니다. 한 번 더 누르면 턴을 끝냅니다.`;
      this.render();
      return;
    }
    this.endArmed = false;
    this.msg = '';
    const before = this.g.s;
    const events = this.g.endTurn();
    await this.play(events, before, true);
    this.render();
    if (this.g.over) this.showResult();
  }

  private enemyInfo(slot: number): string {
    const p = this.g.p;
    const it = this.g.intents().find((i) => i.slot === slot);
    const name = unitLabel(p, slot);
    const hp = `체력 ${this.g.display.hp[slot]}`;
    if (!it) return `${name} (${hp}): 이번 턴 공격 없음.`;
    switch (it.kind) {
      case 'charger':
        return `${name} (${hp}): ${DIR_NAME[it.dir!]}쪽으로 막힐 때까지 달려 처음 닿는 것에 피해 1.`;
      case 'shooter':
        return `${name} (${hp}): ${DIR_NAME[it.dir!]}쪽으로 쏴서 처음 맞는 것에 피해 1.`;
      case 'bomber':
        return `${name} (${hp}): 주변 8칸 모두에 피해 1. 자신은 죽지 않음.`;
      default:
        return `${name} (${hp}): 이번 턴 끝에 ${cellName(it.spawnAt!)} 칸에 적이 나옴. 칸을 막거나 구멍을 없애면 취소.`;
    }
  }

  // ─── 그리기 ─────────────────────────────────────────────
  private render(view?: State, animating = false): void {
    const g = this.g;
    const p = g.p;
    const s = view ?? g.display;
    const el = this.el;
    el.board.classList.toggle('previewing', !animating && g.preview !== null);
    el.board.classList.toggle('animating', animating);

    // 유닛
    for (let slot = 0; slot < p.slots.length; slot++) {
      const d = p.slots[slot];
      let u = this.unitEls.get(slot);
      if (!u) {
        u = h('div', { class: `piece unit ${d.side} k-${d.kind}`, 'data-slot': String(slot) });
        u.innerHTML =
          pic(d.kind) +
          (d.side === 'enemy' ? `<span class="badge">${orderNo(p, slot)}</span>` : '') +
          '<span class="pips"></span><span class="check">✓</span>';
        u.classList.add('gone', 'notrans');
        el.units.append(u);
        this.unitEls.set(slot, u);
      }
      const pos = s.pos[slot];
      if (pos >= 0) {
        const fresh = u.dataset.cell === undefined;
        if (fresh) u.classList.add('notrans');
        u.style.transform = `translate(${xOf(pos) * 100}%, ${yOf(pos) * 100}%)`;
        u.dataset.cell = String(pos);
        if (fresh) {
          void u.offsetWidth;
          u.classList.remove('notrans');
        }
        u.classList.remove('gone');
      } else u.classList.add('gone');
      const max = d.maxHp;
      const hp = Math.max(0, s.hp[slot]);
      const pips = u.querySelector('.pips')!;
      pips.textContent = d.side === 'ally' || max > 1 ? '●'.repeat(hp) + '○'.repeat(max - hp) : '';
      u.classList.toggle('selected', !animating && slot === g.selected);
      u.classList.toggle('done', d.side === 'ally' && (s.acted & (1 << slot)) !== 0);
    }
    p.lanterns.forEach((_, i) => this.lanternEls[i].classList.toggle('out', (s.lanterns & (1 << i)) === 0));
    if (s.shield >= 0) {
      el.shield.classList.remove('hidden');
      el.shield.style.transform = `translate(${xOf(s.shield) * 100}%, ${yOf(s.shield) * 100}%)`;
    } else el.shield.classList.add('hidden');

    // 예고
    if (animating || g.over) {
      el.under.innerHTML = '';
      el.over.innerHTML = '';
    } else {
      const t = telegraph(p, s, g.intents());
      el.under.innerHTML = SVG_DEFS + t.under;
      el.over.innerHTML = t.over;
      if (this.prevTargets) for (const c of t.targets) if (!this.prevTargets.has(c)) this.fxAt(c, 'flash', '', 600);
      this.prevTargets = t.targets;
    }

    // 이동 칸·행동 대상
    el.marks.innerHTML = '';
    if (!animating) {
      const own = g.selected >= 0 ? g.s.pos[g.selected] : -1;
      for (const c of g.moveTargets())
        el.marks.append(this.mark(c, c === own ? 'stay' : 'dot', c === own ? '제자리' : ''));
      // 맞바꾸기처럼 대상이 많으면 흐린 표시로. 미리 보기 중에는 고르지 않은 대상을 더 흐리게.
      const pv = g.preview;
      const targets = g.actionTargets();
      const soft = g.s.pending >= 0 && (g.p.slots[g.s.pending].kind === 'swapper' || targets.size > 4);
      for (const c of targets.keys()) {
        if (pv && (c === pv.cell || c === pv.landing)) continue;
        el.marks.append(this.mark(c, `target${soft ? ' soft' : ''}${pv ? ' dim' : ''}`, ''));
      }
      if (pv) {
        // 「확정」은 대상 유닛이 행동 뒤 서게 될 칸(맞바꾼 자리·밀린 칸)에, 원래 칸은 옅은 테두리로.
        if (pv.landing !== pv.cell) el.marks.append(this.mark(pv.cell, 'target origin', ''));
        el.marks.append(this.mark(pv.landing, 'target chosen', '확정'));
      }
    }

    this.renderStatus(s);
    this.renderOrder(s);
    this.renderCards();
    this.renderHint();
    const phase = g.phase();
    el.undo.disabled = animating || !g.canUndo();
    el.skip.disabled = animating || !(phase === 'act' || phase === 'move');
    el.end.disabled = animating || g.over;
    el.end.classList.toggle('pulse', !animating && !g.over && g.readyAllies().length === 0);
    el.end.textContent = this.endArmed ? '정말 턴 끝 ▶' : '턴 끝 ▶';
  }

  private mark(c: Cell, cls: string, label: string): HTMLElement {
    const m = h('div', { class: `mark ${cls}` }, label ? `<span>${label}</span>` : '');
    m.style.transform = `translate(${xOf(c) * 100}%, ${yOf(c) * 100}%)`;
    return m;
  }

  private renderStatus(s: State): void {
    const g = this.g;
    const p = g.p;
    const turn = Math.min(g.s.turn, TURNS - 1);
    const dots = Array.from({ length: TURNS }, (_, i) =>
      `<span class="tdot ${i < g.s.turn ? 'past' : i === turn && !g.over ? 'now' : ''}"></span>`,
    ).join('');
    let lit = 0;
    p.lanterns.forEach((_, i) => (lit += s.lanterns & (1 << i) ? 1 : 0));
    let allyOk = true;
    let enemiesLeft = 0;
    p.slots.forEach((d, i) => {
      if (d.side === 'ally' && s.hp[i] < d.maxHp) allyOk = false;
      if (d.side === 'enemy' && s.hp[i] > 0) enemiesLeft++;
    });
    const turnText = g.over ? '끝' : `${turn + 1}/${TURNS}턴`;
    this.el.status.innerHTML =
      `<span class="turns" aria-label="${turnText}">${dots}<b>${turnText}</b></span>` +
      `<span class="lan">${pic('lantern')}<b>${lit}/${p.lanterns.length}</b></span>` +
      `<span class="goals"><i class="on">★등불</i><i class="${allyOk ? 'on' : ''}">★무피해</i>` +
      `<i class="${enemiesLeft === 0 ? 'on' : ''}">★전멸${enemiesLeft ? `<small>${enemiesLeft}</small>` : ''}</i></span>`;
  }

  private renderOrder(s: State): void {
    const p = this.g.p;
    const its = new Map(this.g.over ? [] : this.g.intents().map((i) => [i.slot, i] as const));
    const chips: string[] = [];
    p.slots.forEach((d, slot) => {
      if (d.side !== 'enemy') return;
      const alive = s.pos[slot] >= 0;
      const waiting = !alive && s.hp[slot] > 0 && d.spawn !== undefined;
      if (!alive && !waiting) return;
      const it = its.get(slot);
      let tail = '';
      if (alive && it?.dir) tail = ARROW[it.dir];
      else if (alive && d.kind === 'spawner') tail = it?.spawnAt !== undefined ? `▸${cellName(it.spawnAt)}` : '';
      else if (waiting) tail = `${d.spawn!.turn + 1}턴 끝`;
      chips.push(
        `<span class="chip ${waiting ? 'waiting' : ''} ${slot === this.nowSlot ? 'now' : ''}" data-slot="${slot}"><span class="badge">${orderNo(p, slot)}</span>` +
          `${kindName(d.kind)}${tail ? ` <b>${tail}</b>` : ''}</span>`,
      );
    });
    this.el.order.innerHTML = `<span class="order-label">적 순서</span>${chips.join('') || '<span class="chip">없음</span>'}`;
  }

  private renderCards(): void {
    const g = this.g;
    const p = g.p;
    const ready = g.readyAllies();
    this.el.cards.innerHTML = '';
    for (let slot = 0; slot < 3; slot++) {
      const d = p.slots[slot];
      const hp = Math.max(0, g.s.hp[slot]);
      let st = '대기';
      if (g.s.pos[slot] < 0) st = '쓰러짐';
      else if (g.s.pending === slot) st = '이동함';
      else if (!ready.includes(slot)) st = '끝';
      const b = h(
        'button',
        {
          class: `card ${slot === g.selected ? 'selected' : ''} ${st === '끝' || st === '쓰러짐' ? 'used' : ''}`,
          'data-ally': String(slot),
        },
        `${pic(d.kind)}<span class="cname">${kindName(d.kind)}</span>` +
          `<span class="cmeta"><span class="pip">${'●'.repeat(hp)}${'○'.repeat(d.maxHp - hp)}</span> ${st}</span>`,
      );
      b.onclick = () => this.selectAlly(slot);
      this.el.cards.append(b);
    }
  }

  private renderHint(): void {
    const g = this.g;
    const p = g.p;
    let t = this.msg;
    if (!t) {
      const phase = g.phase();
      if (phase === 'pick')
        t = g.readyAllies().length
          ? '아군(카드나 판 위의 원)을 고르세요. 빗금 칸은 이번 턴 적의 공격이 닿는 곳입니다.'
          : '모든 아군이 차례를 썼습니다. 「턴 끝」을 누르면 적이 번호 순서로 공격합니다.';
      else if (phase === 'move')
        t = `${unitLabel(p, g.selected)}: 점 칸으로 이동(최대 2칸). 움직이지 않으려면 자기 칸을 누르세요.`;
      else if (phase === 'act') {
        const slot = g.s.pending;
        if (g.preview)
          t = `미리 보기: ${describeAction(p, g.s, slot, g.preview.action)}. 「확정」 칸을 누르면 확정.`;
        else {
          const how: Record<string, string> = {
            pusher: '옆 유닛을 누르면 반대쪽으로 밉니다',
            swapper: '3칸 안의 유닛을 누르면 자리를 바꿉니다',
            blocker: '옆 칸을 누르면 방패를 놓습니다',
          };
          const n = g.actionTargets().size;
          t = n
            ? `${unitLabel(p, slot)}: ${how[p.slots[slot].kind]}. 누르면 미리 보기.`
            : `${unitLabel(p, slot)}: 할 수 있는 행동이 없습니다. 「행동 안 함」을 누르세요.`;
        }
      } else t = '';
    }
    this.el.hint.textContent = t;
  }

  // ─── 연출 ───────────────────────────────────────────────
  private fxAt(c: Cell, cls: string, html: string, ms: number): void {
    const f = h('div', { class: `fx-item ${cls}` }, html);
    f.style.transform = `translate(${xOf(c) * 100}%, ${yOf(c) * 100}%)`;
    this.el.fx.append(f);
    setTimeout(() => f.remove(), reducedMotion() ? Math.min(ms, 200) : ms);
  }

  private shotFx(from: Cell, dir: Dir, to: Cell): void {
    const [dx, dy] = DELTA[dir];
    let ex: number;
    let ey: number;
    if (to >= 0) {
      ex = cx(to);
      ey = cy(to);
    } else {
      let last = from;
      while (step(last, dir) >= 0) last = step(last, dir);
      ex = cx(last) + dx * 50;
      ey = cy(last) + dy * 50;
    }
    const f = h('div', { class: 'fx-shot' });
    f.innerHTML = `<svg viewBox="0 0 600 600"><path d="M${cx(from)} ${cy(from)} L${ex} ${ey}" stroke="#fff" stroke-width="7" stroke-linecap="round"/></svg>`;
    this.el.fx.append(f);
    setTimeout(() => f.remove(), 260);
  }

  /** 사건을 하나씩 판에 반영하며 보여 준다. 끝나면 호출한 쪽이 실제 상태로 다시 그린다. */
  private async play(events: GameEvent[], base: State, enemyPhase: boolean): Promise<void> {
    if (events.length === 0) return;
    this.busy = true;
    const vs = cloneState(base);
    vs.pending = -1;
    const p = this.g.p;
    this.render(vs, true);
    if (enemyPhase) await sleep(120);
    try {
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        let wait = 0;
        switch (e.type) {
          case 'move': {
            const dist = Math.abs(xOf(e.from) - xOf(e.to)) + Math.abs(yOf(e.from) - yOf(e.to));
            vs.pos[e.slot] = e.to;
            wait = (p.slots[e.slot].side === 'enemy' ? 60 : 80) * dist + 60;
            this.unitEls.get(e.slot)?.style.setProperty('--dur', `${wait}ms`);
            break;
          }
          case 'swap': {
            const a = vs.pos[e.a];
            vs.pos[e.a] = vs.pos[e.b];
            vs.pos[e.b] = a;
            wait = 220;
            break;
          }
          case 'shield':
            vs.shield = e.at;
            wait = 200;
            break;
          case 'blocked':
            vs.shield = -1;
            this.fxAt(e.at, 'blocked', pic('shield'), 400);
            wait = 300;
            break;
          case 'damage':
            if (e.target !== 'lantern') vs.hp[e.target] = e.hpLeft;
            this.fxAt(e.at, 'hit', '<span>-1</span>', 700);
            wait = 260;
            break;
          case 'death':
            vs.pos[e.slot] = -1;
            vs.hp[e.slot] = 0;
            wait = 220;
            break;
          case 'lanternLost':
            vs.lanterns &= ~(1 << e.lantern);
            wait = 450;
            break;
          case 'attack': {
            const u = this.unitEls.get(e.slot);
            this.nowSlot = e.slot;
            this.render(vs, true);
            u?.classList.add('attacking');
            await sleep(180);
            if (e.kind === 'shooter' && e.dir) {
              const nx = events[i + 1];
              const to = nx && (nx.type === 'damage' || nx.type === 'blocked') ? nx.at : -1;
              this.shotFx(e.from, e.dir, to);
            } else if (e.kind === 'bomber') {
              for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                  const x = xOf(e.from) + dx;
                  const y = yOf(e.from) + dy;
                  if ((dx || dy) && x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.fxAt(y * SIZE + x, 'boom', '', 350);
                }
            }
            setTimeout(() => u?.classList.remove('attacking'), 500);
            wait = 160;
            break;
          }
          case 'spawn':
            vs.pos[e.slot] = e.at;
            this.fxAt(e.at, 'spawn', '', 500);
            wait = 350;
            break;
          case 'spawnBlocked':
            vs.hp[e.slot] = 0;
            this.fxAt(e.at, 'cancel', '<span>✕</span>', 700);
            wait = 400;
            break;
        }
        this.render(vs, true);
        await sleep(wait);
      }
      await sleep(enemyPhase ? 250 : 60);
    } finally {
      for (const u of this.unitEls.values()) u.style.removeProperty('--dur');
      this.nowSlot = -1;
      this.busy = false;
    }
  }

  // ─── 결과 ───────────────────────────────────────────────
  private showResult(): void {
    const g = this.g;
    const e = g.evaluation();
    if (e.cleared) saveBest(g.p.id, e.stars);
    let enemiesLeft = 0;
    g.p.slots.forEach((d, i) => d.side === 'enemy' && g.s.hp[i] > 0 && enemiesLeft++);
    const lost = g.p.lanterns.length - e.lanternsLeft;
    const row = (on: boolean, text: string): string => `<li class="${on ? 'on' : ''}">${on ? '★' : '☆'} ${text}</li>`;
    const hasNext = this.index + 1 < this.puzzles.length;
    const ov = this.el.overlay;
    ov.innerHTML =
      `<div class="result ${e.cleared ? 'win' : 'lose'}">` +
      `<p class="rname">${g.p.id.toUpperCase()}. ${g.p.name}</p>` +
      `<h2>${e.cleared ? '클리어!' : '실패'}</h2>` +
      (e.cleared
        ? `<p class="rstars" aria-label="별 ${e.stars}개">${'★'.repeat(e.stars)}<span>${'☆'.repeat(3 - e.stars)}</span></p>`
        : `<p class="rwhy">등불 ${lost}개가 꺼졌습니다.</p>`) +
      `<ul class="rlist">${row(e.cleared, '등불을 모두 지킴')}${row(e.cleared && e.noAllyDamage, '아군 무피해')}` +
      `${row(e.cleared && e.allEnemiesDead, `적 전멸${enemiesLeft ? ` (${enemiesLeft} 남음)` : ''}`)}</ul>` +
      `<pre class="share">${shareText(g)}</pre>` +
      `<div class="rbtns"><button class="btn" data-r="retry">다시</button>` +
      `<button class="btn" data-r="share">공유</button>` +
      (hasNext ? `<button class="btn primary" data-r="next">다음 ▶</button>` : `<button class="btn primary" data-r="list">목록</button>`) +
      `</div><button class="linkish" data-r="board">판 보기</button></div>`;
    ov.classList.remove('hidden');
    ov.onclick = async (ev) => {
      const r = (ev.target as HTMLElement).closest('[data-r]')?.getAttribute('data-r');
      if (r === 'retry') this.restart();
      else if (r === 'next') this.restart(this.index + 1);
      else if (r === 'list') this.onBack();
      else if (r === 'board') {
        ov.classList.add('hidden');
        this.msg = '끝난 판입니다. 「다시」는 결과 창에서, 결과 창은 ‹ 옆 제목을 누르면 다시 보입니다.';
        this.el.title.onclick = () => this.showResult();
        this.render();
      } else if (r === 'share') {
        const text = shareText(g);
        const btn = ov.querySelector('[data-r="share"]')!;
        try {
          if (navigator.share) await navigator.share({ text });
          else {
            await navigator.clipboard.writeText(text);
            btn.textContent = '복사됨';
          }
        } catch {
          btn.textContent = '복사 실패';
        }
      }
    };
  }
}
