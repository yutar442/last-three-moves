// 퍼즐 생성기(설계 보조 도구): 무작위 배치 → 무작위 플레이아웃으로 1차 거르기 → 검증기로 정확히 셈.
//
// 사용법: npm run generate -- --tries 300 --seed 7 --need spawner --budget 20000000
//   --tries   만들어 볼 후보 수
//   --need    반드시 넣을 적 종류(쉼표로 여러 개: charger,bomber,shooter,spawner)
//   --budget  후보 하나당 검증기 차례 상한(넘으면 버림 = 너무 느슨함)
//   --rocks   바위 수 최대(기본 3)
// 통과한 후보를 PuzzleSpec JSON 으로 출력한다. 이름·설명은 사람이 붙인다.

import { cellName, parsePuzzle, SIZE, type EnemyKind, type PuzzleSpec, type SpawnableKind } from '../src/engine';
import { estimateRandomWinRate, rng } from '../src/solver/playout';
import { solve } from '../src/solver/solver';

const args = process.argv.slice(2);
const opt = (name: string, def: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const tries = Number(opt('tries', '200'));
const seed = Number(opt('seed', '1'));
const budget = Number(opt('budget', '20000000'));
const maxRocks = Number(opt('rocks', '3'));
const need = opt('need', '')
  .split(',')
  .filter(Boolean) as EnemyKind[];
const minEnemies = Number(opt('min-enemies', '3'));
const maxEnemies = Number(opt('max-enemies', '5'));

const rand = rng(seed);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const DIRS = ['N', 'E', 'S', 'W'] as const;
const KINDS: EnemyKind[] = ['charger', 'bomber', 'shooter', 'spawner'];
const SPAWNABLE: SpawnableKind[] = ['charger', 'bomber', 'shooter'];

function candidate(): PuzzleSpec {
  const grid: string[] = Array(SIZE * SIZE).fill('.');
  const free = (): number => {
    for (;;) {
      const c = Math.floor(rand() * SIZE * SIZE);
      if (grid[c] === '.') return c;
    }
  };
  const nRocks = Math.floor(rand() * (maxRocks + 1));
  for (let i = 0; i < nRocks; i++) grid[free()] = '#';
  for (let i = 0; i < 3; i++) grid[free()] = 'L';
  for (const a of ['P', 'S', 'B']) grid[free()] = a;
  const nEnemies = minEnemies + Math.floor(rand() * (maxEnemies - minEnemies + 1));
  const kinds: EnemyKind[] = [...need];
  while (kinds.length < nEnemies) {
    const k = pick(KINDS);
    if (k === 'spawner' && kinds.includes('spawner')) continue;
    kinds.push(k);
  }
  const enemies: PuzzleSpec['enemies'] = {};
  kinds.forEach((kind, i) => {
    const key = String.fromCharCode(97 + i);
    grid[free()] = key;
    if (kind === 'charger' || kind === 'shooter') enemies[key] = { kind, dirs: Array.from({ length: 3 }, () => pick(DIRS)).join('') };
    else if (kind === 'bomber') enemies[key] = { kind };
    else {
      const spawns = [];
      const turns = rand() < 0.5 ? [1] : [1, 2];
      for (const turn of turns) {
        const k = pick(SPAWNABLE);
        const at = free();
        grid[at] = '+'; // 소환 칸 예약(지도에는 빈칸으로 나감)
        spawns.push({ turn, at: cellName(at), kind: k, ...(k === 'bomber' ? {} : { dirs: pick(DIRS) }) });
      }
      enemies[key] = { kind, spawns };
    }
  });
  const map = Array.from({ length: SIZE }, (_, y) => grid.slice(y * SIZE, y * SIZE + SIZE).join('').replace(/\+/g, '.'));
  return { id: `gen-${seed}`, name: '생성됨', map, enemies };
}

let found = 0;
for (let t = 0; t < tries; t++) {
  const spec = candidate();
  spec.id = `gen-${seed}-${t}`;
  const p = parsePuzzle(spec);
  const est = estimateRandomWinRate(p, 400, t + 1);
  if (est > 0.03) continue; // 너무 쉬움
  const r = solve(p, { maxExpanded: budget, maxLayerStates: 300_000 });
  if (!r.complete || !r.solvable) continue;
  found++;
  console.log(
    JSON.stringify({
      spec,
      stats: {
        bestStars: r.bestStars,
        winningLines: r.winningLines,
        byStars: r.winningLinesByStars,
        randomWinRate: r.randomWinRate,
        outcomePaths: r.outcomePaths,
        bestOutcomePaths: r.bestOutcomePaths,
        winnableAfterTurn: r.winnableAfterTurn,
        statesAfterTurn: r.statesAfterTurn,
        expanded: r.expanded,
        ms: r.ms,
      },
    }),
  );
}
console.error(`후보 ${tries}개 중 ${found}개 통과`);
