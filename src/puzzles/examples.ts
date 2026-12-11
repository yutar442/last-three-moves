import { parsePuzzle, type PuzzleSpec } from '../engine/puzzle';
import type { Puzzle } from '../engine/types';

// 예제 퍼즐 3개. 퍼즐 생성기(scripts/generate.ts)가 찾은 배치를 사람이 골라 이름을 붙였다.
// 지도 글자: '.' 빈칸, '#' 바위, 'L' 등불, P 밀치기, S 맞바꾸기, B 막기, 소문자는 적(공격 순서 = 글자 순).
// 수치(풀이 수 등)는 `npm run verify` 로 확인. 규칙을 바꾸면 다시 돌려 볼 것.

export const EXAMPLE_SPECS: PuzzleSpec[] = [
  {
    // 출처: generate --seed 13 --need spawner,charger, 후보 96
    id: 'ex1',
    name: '폭발을 옮겨라',
    note: '등불 둘 사이에 붙은 폭발을 맞바꾸기로 멀리 보낸다. 세 예제 중 가장 쉽다.',
    map: [
      '.#.LdP',
      '....aL',
      '.S.Lc.',
      'b..##.',
      '.....B',
      '......',
    ],
    enemies: {
      a: { kind: 'spawner', spawns: [{ turn: 1, at: 'B6', kind: 'shooter', dirs: 'E' }] },
      b: { kind: 'charger', dirs: 'ESE' },
      c: { kind: 'bomber' },
      d: { kind: 'shooter', dirs: 'NEW' },
    },
  },
  {
    // 출처: generate --seed 12 --need bomber,charger, 후보 73
    id: 'ex2',
    name: '등불 곁의 폭발',
    note: '폭발은 죽지 않는다. 막기는 세 턴 내내 B2 를 지켜야 하고, 남은 둘이 돌진과 사격을 돌려놓는다.',
    map: [
      '.a....',
      '.L....',
      '.P....',
      'LSL.c.',
      'b.....',
      '..B...',
    ],
    enemies: {
      a: { kind: 'bomber' },
      b: { kind: 'charger', dirs: 'SNN' },
      c: { kind: 'shooter', dirs: 'EWE' },
    },
  },
  {
    // 출처: generate --seed 13 --need spawner,charger, 후보 95
    id: 'ex3',
    name: '한 줄로 엮기',
    note: '별 셋: 폭발을 끌어와 돌진에 밀어 부딪히고, 사격이 구멍을 쏘게 만든다.',
    map: [
      '....Lc',
      '.....a',
      'L#L...',
      'dBb...',
      '#...S#',
      '....P.',
    ],
    enemies: {
      a: { kind: 'spawner', spawns: [{ turn: 1, at: 'B6', kind: 'shooter', dirs: 'S' }] },
      b: { kind: 'charger', dirs: 'NSE' },
      c: { kind: 'shooter', dirs: 'SWE' },
      d: { kind: 'bomber' },
    },
  },
];

export const EXAMPLE_PUZZLES: Puzzle[] = EXAMPLE_SPECS.map(parsePuzzle);
