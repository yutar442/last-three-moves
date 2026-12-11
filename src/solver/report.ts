import { describeActivation, renderBoard, kindName } from '../engine/format';
import { cellName, DIR_NAME } from '../engine/board';
import { intents, evaluate } from '../engine/rules';
import type { Puzzle } from '../engine/types';
import type { SolveResult } from './solver';

const fmt = (n: number): string => (Number.isSafeInteger(n) ? n.toLocaleString('en-US') : `≈${n.toExponential(3)}`);

/** 사람이 읽는 난이도 한 줄 평. 기준은 임시값(CLAUDE.md 참고). */
export function difficultyLabel(r: SolveResult): string {
  if (!r.complete) return '판정 불가(탐색 한도 초과)';
  if (!r.solvable) return '풀이 없음 — 퍼즐 수정 필요';
  const w = r.randomWinRate;
  if (w > 0.05) return '너무 쉬움(무작위로 둬도 5% 넘게 이김)';
  if (w > 0.005) return '쉬움';
  if (w > 0.0001) return '보통';
  return '어려움';
}

export function formatReport(p: Puzzle, r: SolveResult, withLine = true): string {
  const out: string[] = [];
  out.push(`■ ${p.id} 〈${p.name}〉`);
  if (p.note) out.push(`  ${p.note}`);
  if (!r.complete) {
    out.push(`  탐색 한도 초과: 차례 ${fmt(r.expanded)}회 펼친 뒤 멈춤(턴별 생존 상태 ${r.statesAfterTurn.join(' / ')}).`);
    if (r.solvable) out.push(`  멈추기 전에 클리어 수순을 이미 찾음 → 풀이 있음(최고 별은 ${r.bestStars} 이상).`);
    out.push('  → 위협이 느슨해 경우의 수가 너무 많음(대개 너무 쉬움). 위협을 늘리거나 판을 좁힐 것.');
    return out.join('\n');
  }
  out.push(`  풀이: ${r.solvable ? '있음' : '없음'}   최고 별: ${'★'.repeat(r.bestStars)}${'☆'.repeat(3 - r.bestStars)}   난이도: ${difficultyLabel(r)}`);
  out.push(`  풀이 수(턴 결과 기준): ${fmt(r.outcomePaths)}  (최고 별 ${fmt(r.bestOutcomePaths)})`);
  const turns = r.statesAfterTurn.map((n, i) => `${i + 1}턴 뒤 ${fmt(r.winnableAfterTurn[i])}/${fmt(n)}`).join(', ');
  out.push(`  이길 수 있는 판 / 버틴 판: ${turns}`);
  out.push(`  무작위 승률: ${(r.randomWinRate * 100).toPrecision(3)}%`);
  out.push(
    `  풀이 수(수순 기준): ${fmt(r.winningLines)} / 전체 ${fmt(r.totalLines)}  [★1 ${fmt(r.winningLinesByStars[0])} / ★2 ${fmt(
      r.winningLinesByStars[1],
    )} / ★3 ${fmt(r.winningLinesByStars[2])}]`,
  );
  out.push(`  탐색: 차례 ${fmt(r.expanded)}회, ${r.ms}ms`);
  if (withLine && r.bestLine) {
    out.push('  ── 최고 별 풀이 ──');
    for (const t of r.bestLine) {
      const first = t.steps[0]?.before ?? t.beforeEnemy;
      out.push(`  [${t.turn + 1}턴] 시작 판`);
      out.push(indent(renderBoard(p, first), 4));
      out.push('    적 예고: ' + intents(p, first).map((i) => intentText(p, i)).join(', '));
      for (const st of t.steps) out.push('    · ' + describeActivation(p, st.before, st.act));
      out.push('    적 단계 후');
      out.push(indent(renderBoard(p, t.after), 4));
    }
    const e = evaluate(p, r.bestLine[r.bestLine.length - 1].after);
    out.push(
      `  결과: 등불 ${e.lanternsLeft}/${p.lanterns.length}, 아군 무피해 ${e.noAllyDamage ? 'O' : 'X'}, 적 전멸 ${
        e.allEnemiesDead ? 'O' : 'X'
      }`,
    );
  }
  return out.join('\n');
}

function intentText(p: Puzzle, i: ReturnType<typeof intents>[number]): string {
  const who = `${kindName(i.kind)}(${p.slots[i.slot].id})@${cellName(i.from)}`;
  if (i.dir) return `${who} ${DIR_NAME[i.dir]}`;
  if (i.spawnAt !== undefined) return `${who} →${cellName(i.spawnAt)} 소환`;
  return `${who} 주변`;
}

const indent = (s: string, n: number): string =>
  s
    .split('\n')
    .map((l) => ' '.repeat(n) + l)
    .join('\n');
