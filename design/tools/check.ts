// 설계 퍼즐 30판 검사기. 엔진(src/)은 import 만 한다.
//
// 실행(저장소 루트에서):
//   npx esbuild design/tools/check.ts --bundle --platform=node --format=esm --log-level=warning \
//     --outfile=.cache/design-check.mjs && node .cache/design-check.mjs [--write] [--budget 60000000] [d05 d12 ...]
//
// 판마다 세 가지를 본다.
//   1) 의도한 풀이를 엔진 함수로 그대로 둬서 클리어하고, 적어 둔 별을 받는지
//   2) 아무것도 안 하면 등불이 꺼지는지(위협이 진짜인지)
//   3) 검증기(solve)로 풀이 여부·최고 별·풀이 수·무작위 승률
// --write 를 주면 design/puzzles.md 와 design/verify-results.md 를 다시 쓴다.
// 검증기 결과는 판마다 .cache/design-solve/<id>.json 에 저장된다. --cached 를 주면 저장된 결과를 쓰고
// (없는 판만 새로 푼다), 오래 걸리는 검증을 여러 프로세스로 나눠 돌린 뒤 한 번에 문서를 만들 수 있다.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseCell, cellName, DIR_NAME } from '../../src/engine/board';
import { parsePuzzle } from '../../src/engine/puzzle';
import { applyActivation, endTurn, evaluate, initialState, isLost } from '../../src/engine/rules';
import { describeActivation, kindName } from '../../src/engine/format';
import type { Action, Activation, Dir, Puzzle, State } from '../../src/engine/types';
import { solve, type SolveResult } from '../../src/solver/solver';
import { difficultyLabel } from '../../src/solver/report';
import { DESIGN, type DesignPuzzle } from './puzzles';

const args = process.argv.slice(2);
const write = args.includes('--write');
const cached = args.includes('--cached');
const CACHE = '.cache/design-solve';
const bi = args.indexOf('--budget');
const budget = bi >= 0 ? Number(args[bi + 1]) : 60_000_000;
const ids = args.filter((a, i) => !a.startsWith('--') && (bi < 0 || i !== bi + 1));

const SLOT: Record<string, number> = { P: 0, S: 1, B: 2 };

function parseAct(p: Puzzle, s: State, text: string): Activation {
  const [who, dest, act] = text.trim().split(/\s+/);
  const slot = SLOT[who];
  if (slot === undefined) throw new Error(`모르는 아군: ${text}`);
  const d = dest === '-' ? s.pos[slot] : parseCell(dest);
  let action: Action;
  if (act === 'skip') action = { type: 'skip' };
  else {
    const [k, v] = act.split(':');
    if (k === 'push') action = { type: 'push', dir: v as Dir };
    else if (k === 'swap') action = { type: 'swap', target: parseCell(v) };
    else if (k === 'shield') action = { type: 'shield', target: parseCell(v) };
    else throw new Error(`모르는 행동: ${text}`);
  }
  return { slot, dest: d, action };
}

interface Replay {
  ok: boolean;
  stars: number;
  error?: string;
  /** 턴별 차례 설명. */
  lines: string[][];
}

function replay(p: Puzzle, plan: string[][]): Replay {
  let s = initialState(p);
  const lines: string[][] = [];
  try {
    for (let t = 0; t < 3; t++) {
      const turn: string[] = [];
      for (const txt of plan[t] ?? []) {
        const a = parseAct(p, s, txt);
        turn.push(describeActivation(p, s, a));
        s = applyActivation(p, s, a);
      }
      lines.push(turn);
      if (isLost(p, s)) throw new Error(`${t + 1}턴 아군 단계에서 등불을 잃음`);
      s = endTurn(p, s);
      if (isLost(p, s)) throw new Error(`${t + 1}턴 적 단계에서 등불을 잃음`);
    }
  } catch (e) {
    return { ok: false, stars: 0, error: (e as Error).message, lines };
  }
  const ev = evaluate(p, s);
  return { ok: ev.cleared, stars: ev.stars, lines };
}

function idleLoses(p: Puzzle): boolean {
  let s = initialState(p);
  for (let t = 0; t < 3; t++) {
    s = endTurn(p, s);
    if (isLost(p, s)) return true;
  }
  return false;
}

interface Row {
  d: DesignPuzzle;
  p: Puzzle;
  rep: Replay;
  idle: boolean;
  sol: SolveResult;
}

const list = ids.length ? DESIGN.filter((d) => ids.includes(d.spec.id)) : DESIGN;
const rows: Row[] = [];
for (const d of list) {
  const p = parsePuzzle(d.spec);
  const rep = replay(p, d.intended);
  const idle = idleLoses(p);
  const file = `${CACHE}/${d.spec.id}.json`;
  let sol: SolveResult;
  if (cached && existsSync(file)) sol = JSON.parse(readFileSync(file, 'utf8'));
  else {
    sol = { ...solve(p, { maxExpanded: budget }), bestLine: null };
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, JSON.stringify({ ...sol, budget }));
  }
  rows.push({ d, p, rep, idle, sol });
  const star = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
  console.log(
    `${d.spec.id} ${d.spec.name.padEnd(20)} 의도 ${rep.ok ? star(rep.stars) : '실패: ' + rep.error}` +
      `${rep.ok && rep.stars !== d.intendedStars ? ` (적어 둔 별 ${d.intendedStars})` : ''}` +
      ` | 방치 시 ${idle ? '패배' : '클리어(위협 약함)'}` +
      ` | 검증기 ${sol.complete ? '' : '(한도 초과) '}${sol.solvable ? star(sol.bestStars) : '풀이 없음'}` +
      ` 풀이 ${sol.complete ? sol.outcomePaths : '?'} / 최고 별 ${sol.complete ? sol.bestOutcomePaths : '?'}` +
      ` 무작위 ${(sol.randomWinRate * 100).toPrecision(3)}% ${difficultyLabel(sol)} ${sol.ms}ms`,
  );
}

if (write) {
  writeFileSync('design/verify-results.md', resultsMd(rows));
  if (!ids.length) writeFileSync('design/puzzles.md', puzzlesMd(rows));
  console.log('design/verify-results.md' + (ids.length ? '' : ', design/puzzles.md') + ' 를 썼음');
}

// ─── 문서 만들기 ───────────────────────────────────────────

function star(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

function pct(r: SolveResult): string {
  if (!r.complete) return '?';
  return `${(r.randomWinRate * 100).toPrecision(3)}%`;
}

function grid(spec: DesignPuzzle['spec']): string {
  const out = ['    A B C D E F'];
  spec.map.forEach((row, y) => out.push(` ${y + 1}  ${[...row].join(' ')}`));
  return out.join('\n');
}

function enemyLines(d: DesignPuzzle): string[] {
  const out: string[] = [];
  const keys = Object.keys(d.spec.enemies).sort();
  for (const k of keys) {
    const e = d.spec.enemies[k];
    const y = d.spec.map.findIndex((r) => r.includes(k));
    const x = d.spec.map[y].indexOf(k);
    const at = String.fromCharCode(65 + x) + (y + 1);
    let txt = `\`${k}\` ${kindName(e.kind)} ${at}`;
    if (e.dirs) txt += ` · 방향 ${dirsText(e.dirs)}`;
    if (e.spawns)
      txt +=
        ' · ' +
        e.spawns
          .map((s) => `${s.turn}턴 끝 ${s.at}에 ${kindName(s.kind)}${s.dirs ? `(${dirsText(s.dirs)})` : ''}`)
          .join(', ');
    out.push(txt);
  }
  return out;
}

function dirsText(d: string): string {
  const arrow: Record<string, string> = { N: '↑', E: '→', S: '↓', W: '←' };
  const list = d.length === 1 ? [d, d, d] : d.split('');
  return list.map((c) => arrow[c.toUpperCase()]).join(' ');
}

function allyLine(spec: DesignPuzzle['spec']): string {
  const at = (ch: string) => {
    const y = spec.map.findIndex((r) => r.includes(ch));
    return String.fromCharCode(65 + spec.map[y].indexOf(ch)) + (y + 1);
  };
  return `P 밀치기 ${at('P')}, S 맞바꾸기 ${at('S')}, B 막기 ${at('B')}`;
}

function lanternLine(spec: DesignPuzzle['spec']): string {
  const out: string[] = [];
  spec.map.forEach((row, y) => [...row].forEach((c, x) => c === 'L' && out.push(String.fromCharCode(65 + x) + (y + 1))));
  return out.join(', ');
}

function solutionText(rep: Replay): string {
  return rep.lines
    .map((t, i) => `${i + 1}턴: ${t.length ? t.map((l) => l.replace(/^[^(]+\((\w)\): /, '$1 ')).join(' / ') : '할 일 없음'}`)
    .join('  \n  ');
}

function puzzlesMd(rows: Row[]): string {
  const o: string[] = [];
  o.push('# 〈마지막 세 수〉 퍼즐 설계 30판 (엔진 규칙 기준)');
  o.push('');
  o.push('> 이 파일은 `design/tools/puzzles.ts` 에서 `design/tools/check.ts --write` 로 만든다. 고칠 때는 puzzles.ts 를 고치고 다시 만들 것.');
  o.push('> 모든 판은 엔진(`src/engine`)으로 의도한 풀이를 그대로 둬서 확인했고, 검증기(`src/solver`) 결과는 `verify-results.md` 에 있다.');
  o.push('> 규칙은 저장소 루트 `CLAUDE.md` 의 「규칙」 절을 따른다. 처음 설계안과 달라진 점은 `rules-diff.md`.');
  o.push('');
  o.push('## 읽는 법');
  o.push('');
  o.push('- 좌표: 열 `A`–`F`(왼→오), 행 `1`–`6`(위→아래). 지도는 엔진 `PuzzleSpec.map` 그대로다.');
  o.push('- `P` 밀치기, `S` 맞바꾸기, `B` 막기, `L` 등불, `#` 바위, `.` 빈칸, 소문자는 적이며 **알파벳 순서가 공격 순서**다.');
  o.push('- 방향은 1턴·2턴·3턴 순서(↑ 북, → 동, ↓ 남, ← 서). 구멍은 「N턴 끝 X칸에 무엇」이 나온다(칸이 차 있으면 취소).');
  o.push('- 별은 엔진 기준: 클리어 ★, 아군 무피해 +★, 적 전멸 +★ = 최대 ★★★.');
  o.push('- 풀이 표기 `P D3→D2, 남쪽 밀기` = 밀치기가 D3에서 D2로 가서 남쪽 칸을 민다. 「제자리」는 이동 없음.');
  o.push('');
  o.push('| 구간 | 판 |');
  o.push('|---|---|');
  const stages = [...new Set(rows.map((r) => r.d.stage))];
  for (const st of stages)
    o.push(`| ${st} | ${rows.filter((r) => r.d.stage === st).map((r) => r.d.spec.id.slice(1)).join(', ')} |`);
  o.push('');
  let cur = '';
  for (const r of rows) {
    if (r.d.stage !== cur) {
      cur = r.d.stage;
      o.push('---', '', `## ${cur}`, '');
    }
    const { spec } = r.d;
    o.push(`### ${spec.id.slice(1)}. ${spec.name}`);
    o.push(
      `난이도 ${r.d.level} · 의도한 풀이 ${star(r.rep.stars)} · 검증기 최고 ${r.sol.solvable ? star(r.sol.bestStars) : '풀이 없음'}${
        r.sol.complete ? '' : '(한도 초과)'
      } · 무작위 승률 ${pct(r.sol)}`,
    );
    o.push('');
    o.push('```');
    o.push(grid(spec));
    o.push('```');
    o.push(`- 아군: ${allyLine(spec)}`);
    o.push(`- 적: ${enemyLines(r.d).join(' / ')}`);
    o.push(`- 등불: ${lanternLine(spec)}`);
    o.push(`- 풀이:  \n  ${solutionText(r.rep)}`);
    o.push(`- 요령: ${r.d.lesson}`);
    o.push('');
  }
  return o.join('\n');
}

function resultsMd(rows: Row[]): string {
  const o: string[] = [];
  o.push('# 설계 퍼즐 검증 결과');
  o.push('');
  o.push(`검증기 한도: 차례 ${budget.toLocaleString('en-US')}회. 「의도」= 의도한 풀이를 엔진으로 그대로 둔 결과, 「방치」= 아무것도 안 했을 때.`);
  o.push('풀이 수는 턴 결과 기준(`outcomePaths`), 괄호는 최고 별로 가는 길 수. 난이도 문턱은 CLAUDE.md 의 임시값.');
  o.push('');
  o.push('| 판 | 이름 | 의도 | 방치 | 검증기 최고 | 풀이 수 | 1턴 뒤 이길 판 | 무작위 승률 | 난이도 |');
  o.push('|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const s = r.sol;
    o.push(
      `| ${r.d.spec.id} | ${r.d.spec.name} | ${r.rep.ok ? star(r.rep.stars) : '실패'} | ${r.idle ? '패배' : '**클리어**'} | ${
        s.solvable ? star(s.bestStars) : '없음'
      } | ${s.complete ? `${s.outcomePaths.toLocaleString('en-US')} (${s.bestOutcomePaths.toLocaleString('en-US')})` : '한도 초과'} | ${
        s.complete ? `${s.winnableAfterTurn[0]}/${s.statesAfterTurn[0]}` : '?'
      } | ${pct(s)} | ${difficultyLabel(s)} |`,
    );
  }
  o.push('');
  return o.join('\n');
}

void DIR_NAME;
void cellName;
