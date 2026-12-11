// 풀이 검증기: 가능한 모든 수를 펼쳐 퍼즐의 풀이 여부와 개수를 센다.
//
// 탐색 단위는 '차례'(아군 한 명의 이동+행동). 턴마다, 그 턴을 시작하는 서로 다른 상태 하나씩에 대해
// 아군 차례를 한 층씩 펼치고 같은 상태(stateKey)는 하나로 합친다. 합칠 때 그 상태에 이르는
// 수순 수(count)와 무작위로 둘 때 올 확률(prob)을 더해 두므로, 수순을 하나하나 나열하지 않고도
// 전체 수순 수를 정확히 센다. 적 단계 뒤 살아남은 상태들은 다음 턴의 시작 상태가 된다.
//
// 풀이 수는 두 가지로 센다.
//  - 수순 기준(winningLines): 차례를 두는 순서·이동 칸이 하나라도 다르면 다른 풀이. 의미 없는 이동까지
//    다 세므로 매우 크다.
//  - 턴 결과 기준(outcomePaths): 1턴 뒤 판, 2턴 뒤 판이 다르면 다른 풀이(3턴은 클리어 여부만 봄).
//    '너무 쉬운지'는 이쪽과 winnableAfterTurn, randomWinRate 로 본다.

import {
  applyActivationUnchecked,
  endTurn,
  evaluate,
  isLost,
  legalActions,
  legalMoves,
  occupancy,
  readyAllies,
  stateKey,
  initialState,
  EMPTY,
} from '../engine/rules';
import { TURNS, type Action, type Activation, type Puzzle, type State } from '../engine/types';

/**
 * 탐색 노드. 메모리를 아끼려고 턴 안의 중간 노드는 부모를 들고 있지 않고,
 * 이번 턴 시작 노드(turnStart)와 이번 턴에 둔 차례들(plan)만 들고 있다.
 */
interface Node {
  s: State;
  /** 이 상태에 이르는 수순(차례 나열) 수. */
  count: number;
  /** 모든 합법 차례를 같은 확률로 고르는 무작위 플레이어가 이 상태에 올 확률. */
  prob: number;
  /** 이번 턴을 시작한 노드(턴 끝 노드라면 직전 턴을 시작한 노드). */
  turnStart: Node | null;
  /** turnStart 에서 여기까지 둔 차례들(처음 발견된 경로 하나). */
  plan: Activation[];
  /** 턴 결과 그래프: 이 상태에서 시작한 턴이 만들 수 있는 서로 다른 다음 턴 결과. */
  children?: Node[];
  /** 이 상태에서 얻을 수 있는 최고 별(0 = 클리어 불가). */
  best?: number;
  /** 중복 자식 확인용 표시. */
  mark?: Node;
}

export interface SolveOptions {
  /** 펼칠 차례 수 상한. 넘으면 탐색을 멈추고 complete=false 로 돌려준다. */
  maxExpanded?: number;
  /** 턴 끝에 살아남은 서로 다른 상태 수 상한(메모리 보호). 넘으면 complete=false. */
  maxLayerStates?: number;
}

export interface TurnPlan {
  turn: number;
  /** 차례 직전 상태와 차례. */
  steps: { before: State; act: Activation }[];
  /** 적 단계 직전 상태(예고 표시용)와 적 단계 후 상태. */
  beforeEnemy: State;
  after: State;
}

export interface SolveResult {
  puzzleId: string;
  /** false 면 탐색 한도에 걸려 끝까지 못 셈(아래 숫자는 의미 없음). */
  complete: boolean;
  solvable: boolean;
  /** 얻을 수 있는 최고 별(1 클리어, +무피해, +전멸). 풀이가 없으면 0. */
  bestStars: number;
  /** 클리어하는 수순(턴마다 아군 차례들의 나열) 수. */
  winningLines: number;
  /** 별 1/2/3 으로 클리어하는 수순 수. */
  winningLinesByStars: [number, number, number];
  /** 등불을 잃는 수순 수(잃은 턴에서 끊어 셈). */
  losingLines: number;
  /** 모든 수순 수 = 이긴 것 + 진 것. */
  totalLines: number;
  /** 무작위로 둘 때 클리어할 확률. 낮을수록 어려움. */
  randomWinRate: number;
  /** 클리어로 끝나는 서로 다른 최종 상태 수(아군 위치 차이만 있는 것도 다르게 셈). */
  distinctWinningEnds: number;
  /** 턴 결과 기준 풀이 수: 클리어로 이어지는 서로 다른 (1턴 뒤 판, 2턴 뒤 판, …) 경로 수. */
  outcomePaths: number;
  /** 그중 최고 별로 이어지는 경로 수. */
  bestOutcomePaths: number;
  /** 턴별로 적 단계를 버틴 서로 다른 상태 수(마지막 턴 제외). */
  statesAfterTurn: number[];
  /** 그중 아직 클리어할 수 있는 상태 수. 1턴 값이 작을수록 첫 수가 강제된다. */
  winnableAfterTurn: number[];
  /** 펼친 차례 수(탐색량). */
  expanded: number;
  ms: number;
  /** 별이 가장 많은 풀이 하나. */
  bestLine: TurnPlan[] | null;
}

const DEFAULT_MAX_EXPANDED = 400_000_000;
const DEFAULT_MAX_LAYER_STATES = 2_000_000;

class Budget extends Error {}

/**
 * 턴 시작 노드 하나에서 이번 턴 아군 단계를 모두 펼친다.
 * 차례를 한 층씩 펼치며 같은 상태는 합친다(이 시작 노드 안에서만 → 메모리가 작다).
 * 아군 단계가 끝난 상태(적 단계 직전)마다 onDone 을 부른다.
 */
/** 아군 단계 안에서만 쓰는 가벼운 노드. 부모를 따라가면 이번 턴 차례들이 나온다. */
interface Step {
  s: State;
  count: number;
  prob: number;
  parent: Step | null;
  act: Activation | null;
}

function planOf(st: Step): Activation[] {
  const out: Activation[] = [];
  for (let n: Step | null = st; n && n.act; n = n.parent) out.push(n.act);
  return out.reverse();
}

function expandPlayerPhase(
  p: Puzzle,
  start: Node,
  stats: { expanded: number; losingLines: number },
  limits: { maxExpanded: number },
  onDone: (st: Step) => void,
): void {
  let layer: Step[] = [{ s: start.s, count: start.count, prob: start.prob, parent: null, act: null }];
  while (layer.length > 0) {
    const next = new Map<string, Step>();
    for (const node of layer) {
      const ready = readyAllies(p, node.s);
      if (ready.length === 0) {
        onDone(node);
        continue;
      }
      const g = occupancy(p, node.s);
      const options: { slot: number; dest: number; actions: Action[] }[] = [];
      let total = 0;
      for (const slot of ready) {
        const from = node.s.pos[slot];
        for (const dest of legalMoves(p, node.s, slot, g)) {
          let actions: Action[];
          if (dest === from) actions = legalActions(p, node.s, slot, g);
          else {
            g[from] = EMPTY;
            g[dest] = slot;
            const moved = { ...node.s, pos: new Int8Array(node.s.pos) };
            moved.pos[slot] = dest;
            actions = legalActions(p, moved, slot, g);
            g[dest] = EMPTY;
            g[from] = slot;
          }
          options.push({ slot, dest, actions });
          total += actions.length;
        }
      }
      stats.expanded += total;
      if (stats.expanded > limits.maxExpanded) throw new Budget();
      const prob = node.prob / total;
      for (const o of options)
        for (const action of o.actions) {
          const ns = applyActivationUnchecked(p, node.s, o.slot, o.dest, action, g);
          if (isLost(p, ns)) {
            stats.losingLines += node.count; // 아군 단계에서 등불을 깸
            continue;
          }
          const k = stateKey(ns);
          const n = next.get(k);
          if (n) {
            n.count += node.count;
            n.prob += prob;
          } else next.set(k, { s: ns, count: node.count, prob, parent: node, act: { slot: o.slot, dest: o.dest, action } });
        }
    }
    layer = [...next.values()];
  }
}

export function solve(p: Puzzle, opts: SolveOptions = {}): SolveResult {
  const t0 = Date.now();
  const limits = { maxExpanded: opts.maxExpanded ?? DEFAULT_MAX_EXPANDED };
  const maxLayerStates = opts.maxLayerStates ?? DEFAULT_MAX_LAYER_STATES;
  const stats = { expanded: 0, losingLines: 0 };
  const root: Node = { s: initialState(p), count: 1, prob: 1, turnStart: null, plan: [] };
  /** turnNodes[t] = t번째 턴을 시작하는 서로 다른 상태들. */
  const turnNodes: Node[][] = [[root]];

  const byStars: [number, number, number] = [0, 0, 0];
  let winningLines = 0;
  let randomWinRate = 0;
  const winningEnds = new Set<string>();
  let best: Node | null = null;
  let bestStars = 0;
  let complete = true;

  try {
    for (let turn = 0; turn < TURNS; turn++) {
      const last = turn === TURNS - 1;
      const after = new Map<string, Node>();
      for (const start of turnNodes[turn]) {
        start.children = [];
        start.best = 0;
        // 같은 시작 상태에서 나온 적 단계 직전 상태는 합쳐서 적 단계를 한 번만 돌린다
        const done = new Map<string, Node>();
        expandPlayerPhase(p, start, stats, limits, (st) => {
          const k = stateKey(st.s);
          const n = done.get(k);
          if (n) {
            n.count += st.count;
            n.prob += st.prob;
          } else done.set(k, { s: st.s, count: st.count, prob: st.prob, turnStart: start, plan: planOf(st) });
        });
        for (const node of done.values()) {
          const ns = endTurn(p, node.s);
          if (isLost(p, ns)) {
            stats.losingLines += node.count;
            continue;
          }
          if (!last) {
            const k = stateKey(ns);
            let child = after.get(k);
            if (child) {
              child.count += node.count;
              child.prob += node.prob;
            } else {
              child = { s: ns, count: node.count, prob: node.prob, turnStart: start, plan: node.plan };
              after.set(k, child);
              if (after.size > maxLayerStates) throw new Budget();
            }
            if (child.mark !== start) {
              child.mark = start;
              start.children.push(child);
            }
            continue;
          }
          // 마지막 턴: 상태를 쌓지 않고 바로 평가
          const e = evaluate(p, ns);
          if (!e.cleared) continue;
          winningEnds.add(stateKey(ns));
          winningLines += node.count;
          randomWinRate += node.prob;
          byStars[e.stars - 1] += node.count;
          start.best = Math.max(start.best, e.stars);
          if (e.stars > bestStars) {
            bestStars = e.stars;
            best = { s: ns, count: node.count, prob: node.prob, turnStart: start, plan: node.plan };
          }
        }
      }
      if (!last) turnNodes.push([...after.values()]);
    }
  } catch (e) {
    if (!(e instanceof Budget)) throw e;
    complete = false;
  }

  // 턴 결과 그래프를 거꾸로 훑어 경로 수를 센다.
  let outcomePaths = 0;
  let bestOutcomePaths = 0;
  const winnableAfterTurn: number[] = [];
  if (complete) {
    const paths = new Map<Node, [number, number]>();
    for (const n of turnNodes[TURNS - 1]) paths.set(n, [n.best! > 0 ? 1 : 0, n.best === bestStars && bestStars > 0 ? 1 : 0]);
    for (let t = TURNS - 2; t >= 0; t--)
      for (const n of turnNodes[t]) {
        let a = 0;
        let b = 0;
        let bs = 0;
        for (const c of n.children!) {
          const [ca, cb] = paths.get(c)!;
          a += ca;
          b += cb;
          bs = Math.max(bs, c.best!);
        }
        n.best = bs;
        paths.set(n, [a, b]);
      }
    [outcomePaths, bestOutcomePaths] = paths.get(root)!;
    for (let t = 1; t < TURNS; t++) winnableAfterTurn.push(turnNodes[t].filter((n) => n.best! > 0).length);
  }

  return {
    puzzleId: p.id,
    complete,
    solvable: winningLines > 0,
    bestStars,
    winningLines,
    winningLinesByStars: byStars,
    losingLines: stats.losingLines,
    totalLines: complete ? winningLines + stats.losingLines : 0,
    randomWinRate: complete ? randomWinRate : 0,
    distinctWinningEnds: winningEnds.size,
    outcomePaths,
    bestOutcomePaths,
    statesAfterTurn: turnNodes.slice(1).map((l) => l.length),
    winnableAfterTurn,
    expanded: stats.expanded,
    ms: Date.now() - t0,
    bestLine: best ? reconstruct(p, best) : null,
  };
}

/** 턴 끝 노드 사슬을 따라 턴별 풀이로 되살린다(엔진으로 다시 돌려 상태를 채움). */
function reconstruct(p: Puzzle, end: Node): TurnPlan[] {
  const acts: Activation[][] = [];
  for (let n: Node | null = end; n && n.turnStart; n = n.turnStart) acts.unshift(n.plan);
  const plans: TurnPlan[] = [];
  let s = initialState(p);
  for (let turn = 0; turn < TURNS; turn++) {
    const steps: TurnPlan['steps'] = [];
    for (const a of acts[turn] ?? []) {
      steps.push({ before: s, act: a });
      s = applyActivationUnchecked(p, s, a.slot, a.dest, a.action);
    }
    const beforeEnemy = s;
    s = endTurn(p, s);
    plans.push({ turn, steps, beforeEnemy, after: s });
  }
  return plans;
}
