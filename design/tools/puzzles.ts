// 〈마지막 세 수〉 설계 퍼즐 30판 — 엔진 형식(PuzzleSpec) + 의도한 풀이.
// design/puzzles.md 는 이 파일에서 만들어진다(design/tools/check.ts --write).
// 엔진 코드(src/)는 건드리지 않고 import 만 한다.
//
// 의도한 풀이 표기: 턴마다 차례 문자열 목록. 한 차례 = "<아군> <도착칸|-> <행동>"
//   아군: P 밀치기, S 맞바꾸기, B 막기.   도착칸 '-' = 제자리.
//   행동: push:N|E|S|W  swap:C3  shield:E3  skip

import type { PuzzleSpec } from '../../src/engine/puzzle';

export interface DesignPuzzle {
  spec: PuzzleSpec;
  /** 구간 이름. */
  stage: string;
  /** 1(쉬움)~5(어려움), 설계자 판단. */
  level: number;
  /** 가르치려는 요령 한 줄. */
  lesson: string;
  /** 의도한 풀이. 길이 3(턴별). */
  intended: string[][];
  /** 의도한 풀이로 받는 별(엔진 기준 1~3). */
  intendedStars: number;
}

const T = '튜토리얼';
const I = '적 소개';
const BASIC = '기본기';
const APP = '응용';
const ADV = '심화';
const FIN = '마무리';

export const DESIGN: DesignPuzzle[] = [
  {
    stage: T, level: 1, intendedStars: 3,
    lesson: '적을 한 칸 밀면 예고 화살표도 같이 옮겨 가서 엉뚱한 줄을 친다.',
    spec: {
      id: 'd01', name: '예고를 읽어라 — 밀치기',
      map: ['......', '.L.a..', '...P..', '......', '...L.L', 'S....B'],
      enemies: { a: { kind: 'charger', dirs: 'W' } },
    },
    intended: [['P - push:N'], ['P C2 skip'], ['P B1 push:W']],
  },
  {
    stage: T, level: 1, intendedStars: 3,
    lesson: '막힌 쪽으로 밀면 밀린 것과 막은 것이 둘 다 다친다. 적끼리 부딪히면 한 번에 둘.',
    spec: {
      id: 'd02', name: '벽과 적에 박아라 — 충돌',
      map: ['L....S', '......', '.Pab..', '......', '......', '..LL.B'],
      enemies: { a: { kind: 'charger', dirs: 'S' }, b: { kind: 'charger', dirs: 'S' } },
    },
    intended: [['P - push:E'], [], []],
  },
  {
    stage: T, level: 1, intendedStars: 2,
    lesson: '맞바꾸기는 적을 다른 적의 공격 길로 보낸다. 공격 순서가 늦은 적을 보내야 맞는다.',
    spec: {
      id: 'd03', name: '자리 바꾸기 — 맞바꾸기',
      map: ['..a.L.', '......', '......', 'L.S..b', '......', 'P.L..B'],
      enemies: { a: { kind: 'charger', dirs: 'SEE' }, b: { kind: 'charger', dirs: 'W' } },
    },
    intended: [['S - swap:F4'], [], []],
  },
  {
    stage: T, level: 1, intendedStars: 2,
    lesson: '방패는 옆 칸에만 놓고, 그 칸이 받는 첫 피해 한 번만 막는다.',
    spec: {
      id: 'd04', name: '방패는 칸에 — 막기',
      map: ['P....L', '......', 'a...L.', '....B.', '......', '.L...S'],
      enemies: { a: { kind: 'charger', dirs: 'ESS' } },
    },
    intended: [['B - shield:E3'], [], []],
  },
  {
    stage: T, level: 2, intendedStars: 3,
    lesson: '밀려난 적은 방향을 바꾸지 않는다. 먼저 공격하는 적의 길에 나중 적을 세워라.',
    spec: {
      id: 'd05', name: '방향은 그대로 — 적끼리 맞히기',
      map: ['S...L.', '..Pa..', '.....#', '....b.', 'L.....', '...L.B'],
      enemies: { a: { kind: 'charger', dirs: 'S' }, b: { kind: 'charger', dirs: 'N' } },
    },
    intended: [['P - push:E'], ['P D3 push:E'], []],
  },
  {
    stage: I, level: 1, intendedStars: 3,
    lesson: '사격은 줄 위의 첫 번째 것만 맞힌다. 적을 등불 앞에 세우면 적이 대신 맞는다.',
    spec: {
      id: 'd06', name: '사격 등장',
      map: ['.....L', '...B..', 'a.SL..', 'L...b.', '.P....', '......'],
      enemies: { a: { kind: 'shooter', dirs: 'E' }, b: { kind: 'charger', dirs: 'W' } },
    },
    intended: [['S - swap:E4', 'P B4 skip'], ['P B3 push:W'], []],
  },
  {
    stage: I, level: 1, intendedStars: 3,
    lesson: '폭발은 적도 가리지 않는다. 폭발을 적 옆으로 옮기면 무기가 된다.',
    spec: {
      id: 'd07', name: '폭발 등장',
      map: ['S....B', '.L....', '.Pa.#.', 'L..b..', '......', '.....L'],
      enemies: { a: { kind: 'bomber' }, b: { kind: 'charger', dirs: 'W' } },
    },
    intended: [['P - push:E'], ['P C3 push:E'], []],
  },
  {
    stage: I, level: 1, intendedStars: 3,
    lesson: '출현 칸에 아무나 서 있으면 적이 나오지 않는다. 구멍을 없애면 남은 출현도 취소된다.',
    spec: {
      id: 'd08', name: '구멍 등장',
      map: ['L.....', '.....a', 'SB....', '...P..', '.....L', '..L...'],
      enemies: {
        a: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C3', kind: 'charger', dirs: 'S' },
            { turn: 2, at: 'C3', kind: 'charger', dirs: 'S' },
          ],
        },
      },
    },
    intended: [['B C3 skip', 'P E4 skip'], ['P E2 push:E'], []],
  },
  {
    stage: BASIC, level: 2, intendedStars: 3,
    lesson: '적 하나를 사선에 밀어 넣고, 다른 적은 맞바꿔 사격을 들이받게 한다.',
    spec: {
      id: 'd09', name: '몸으로 막는 화살',
      map: ['...P..', 'L..b..', '.LS.a.', 'cL.#..', '......', '.....B'],
      enemies: {
        a: { kind: 'shooter', dirs: 'W' },
        b: { kind: 'charger', dirs: 'W' },
        c: { kind: 'charger', dirs: 'E' },
      },
    },
    intended: [['P - push:S', 'S - swap:A4'], ['P D2 push:S'], []],
  },
  {
    stage: BASIC, level: 2, intendedStars: 3,
    lesson: '방패는 한 번만 막는다. 같은 등불을 두 적이 노리면 하나는 다른 방법으로 푼다.',
    spec: {
      id: 'd10', name: '두 번 노리는 등불',
      map: ['....L.', '...P..', '.BL..a', '......', '..b..S', 'L.....'],
      enemies: { a: { kind: 'shooter', dirs: 'W' }, b: { kind: 'charger', dirs: 'N' } },
    },
    intended: [['B - shield:C3', 'S - swap:C5'], ['P E2 skip'], ['P F2 push:N']],
  },
  {
    stage: BASIC, level: 2, intendedStars: 3,
    lesson: '돌진은 막히는 칸 바로 앞에서 멈춘다. 그 자리가 다른 적의 길이 되게 하라.',
    spec: {
      id: 'd11', name: '멈추는 칸을 읽어라',
      map: ['L..b.B', '......', '......', '....#.', '.a...L', 'SP.L..'],
      enemies: { a: { kind: 'charger', dirs: 'E' }, b: { kind: 'charger', dirs: 'SWW' } },
    },
    intended: [['P - push:N'], ['P B4 skip'], ['P B3 push:W']],
  },
  {
    stage: BASIC, level: 2, intendedStars: 3,
    lesson: '폭발은 적을 모아 두는 덫이다. 아군은 폭발 범위에서 빼고 적은 넣어라.',
    spec: {
      id: 'd12', name: '폭발 옆으로 모아라',
      map: ['L.....', '....cP', '.#a...', '...S..', 'L....b', '.B..L.'],
      enemies: {
        a: { kind: 'bomber' },
        b: { kind: 'charger', dirs: 'W' },
        c: { kind: 'charger', dirs: 'S' },
      },
    },
    intended: [['S - swap:F5', 'P - push:W'], ['P E3 skip'], ['P D3 push:W']],
  },
  {
    stage: BASIC, level: 2, intendedStars: 3,
    lesson: '출현 칸은 적이 서 있어도 막힌다. 움직이지 않는 사격 적은 좋은 마개다.',
    spec: {
      id: 'd13', name: '적으로 구멍을 막아라',
      map: ['..L...', '..S..L', '......', '.#.aP.', '.....B', '...Lb.'],
      enemies: {
        a: { kind: 'shooter', dirs: 'S' },
        b: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C4', kind: 'charger', dirs: 'N' },
            { turn: 2, at: 'C4', kind: 'charger', dirs: 'N' },
          ],
        },
      },
    },
    intended: [['P - push:W'], ['P D4 push:W', 'S C4 skip'], ['P E5 push:S']],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '맞바꾸기로 사격 적을 옮기면, 방향은 그대로라 새 줄의 적을 쏜다.',
    spec: {
      id: 'd14', name: '사격수 옮겨 놓기',
      map: ['...L..', 'a...L.', '.#....', '.S.b..', '......', 'L.P..B'],
      enemies: { a: { kind: 'shooter', dirs: 'E' }, b: { kind: 'charger', dirs: 'N' } },
    },
    intended: [['S - swap:A2'], ['P B5 push:N'], []],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '두 사격 사이의 것이 쓰러지면 다음 화살은 그 너머까지 날아간다.',
    spec: {
      id: 'd15', name: '사수끼리',
      map: ['L...P.', '......', 'a.S..b', '......', 'LB....', '..c..L'],
      enemies: {
        a: { kind: 'shooter', dirs: 'E' },
        b: { kind: 'shooter', dirs: 'W' },
        c: { kind: 'charger', dirs: 'E' },
      },
    },
    intended: [['S - swap:C6'], ['P E3 push:E'], []],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '방패로 공격을 막으면 돌진이 멈출 자리를 정할 수 있다.',
    spec: {
      id: 'd16', name: '방패로 멈춰 세우기',
      map: ['S.....', '..P..B', 'a....L', '...b..', '...#..', 'L....L'],
      enemies: { a: { kind: 'charger', dirs: 'ESS' }, b: { kind: 'bomber' } },
    },
    intended: [['B - shield:F3'], ['P D3 push:S'], []],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '막을 칸과 없앨 구멍을 나눠 맡고, 밀치기가 갈 길을 세 턴에 걸쳐 짠다.',
    spec: {
      id: 'd17', name: '구멍 두 개, 세 턴 계획',
      map: ['...L..', '.....L', '.....B', 'aS....', '....P.', 'L.b...'],
      enemies: {
        a: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'B2', kind: 'charger', dirs: 'E' },
            { turn: 2, at: 'B2', kind: 'charger', dirs: 'E' },
          ],
        },
        b: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'D3', kind: 'charger', dirs: 'N' },
            { turn: 2, at: 'D3', kind: 'charger', dirs: 'N' },
          ],
        },
      },
    },
    intended: [['S B2 skip', 'B D3 skip', 'P C5 skip'], ['P B4 push:W'], ['P C5 push:S']],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '폭발 둘이 붙어 있으면 먼저 터지는 쪽이 다른 쪽을 없앤다.',
    spec: {
      id: 'd18', name: '폭발끼리',
      map: ['.....L', '.a.#..', 'L..S..', '....b.', '..P..L', 'B.....'],
      enemies: { a: { kind: 'bomber' }, b: { kind: 'bomber' } },
    },
    intended: [['S - swap:B2'], ['P D4 push:N'], []],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '세 적을 하나씩 막지 말고 서로 맞물리게 놓아라.',
    spec: {
      id: 'd19', name: '세 방향의 위협',
      map: ['B.L...', '......', '....S#', 'L....a', '..b.c.', '..P..L'],
      enemies: {
        a: { kind: 'shooter', dirs: 'W' },
        b: { kind: 'charger', dirs: 'N' },
        c: { kind: 'bomber' },
      },
    },
    intended: [['P - push:N', 'S - swap:E5'], ['P C4 skip'], ['P D3 push:E']],
  },
  {
    stage: APP, level: 3, intendedStars: 3,
    lesson: '출현 칸은 미끼다. 구멍을 먼저 없애면 막을 필요가 없다.',
    spec: {
      id: 'd20', name: '중간 시험',
      map: ['..#..L', 'L.Sba.', '.P....', '......', 'c....B', 'd..L..'],
      enemies: {
        a: { kind: 'bomber' },
        b: { kind: 'charger', dirs: 'S' },
        c: { kind: 'shooter', dirs: 'N' },
        d: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C4', kind: 'shooter', dirs: 'E' },
            { turn: 2, at: 'C4', kind: 'shooter', dirs: 'E' },
          ],
        },
      },
    },
    intended: [['P A4 push:S', 'S - swap:E2'], ['P B4 skip'], ['P C3 push:N']],
  },
  {
    stage: ADV, level: 3, intendedStars: 3,
    lesson: '등불 쪽으로 밀면 등불이 꺼진다. 미는 방향 끝에 무엇이 있는지 먼저 본다.',
    spec: {
      id: 'd21', name: '등불 쪽으로 밀지 마라',
      map: ['a....L', '......', '.S.b..', 'L....c', 'B.....', '..PL..'],
      enemies: {
        a: { kind: 'shooter', dirs: 'E' },
        b: { kind: 'charger', dirs: 'S' },
        c: { kind: 'charger', dirs: 'W' },
      },
    },
    intended: [['S - swap:A1', 'B - shield:A4'], ['P B5 push:N'], []],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '방패 낀 아군을 벽 삼아 돌진이 멈출 칸을 고르면, 다음 턴 그 돌진이 대신 싸운다.',
    spec: {
      id: 'd22', name: '돌진 되돌려 치기',
      map: ['...#B.', 'a....L', '......', '...bSL', '...P..', 'L.....'],
      enemies: { a: { kind: 'charger', dirs: 'ESS' }, b: { kind: 'shooter', dirs: 'E' } },
    },
    intended: [['P - push:N', 'S E2 skip', 'B - shield:E2'], ['P C4 skip'], ['P D3 push:N']],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '출현 칸이 폭발 범위 안이면 막지 않아도 된다. 나온 적은 맨 뒤에 공격하니 먼저 터진다.',
    spec: {
      id: 'd23', name: '일부러 나오게 두기',
      map: ['..P...', '.....c', 'b..S.L', '...a..', '...#L.', '..L.B.'],
      enemies: {
        a: { kind: 'bomber' },
        b: { kind: 'charger', dirs: 'E' },
        c: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C3', kind: 'charger', dirs: 'S' },
            { turn: 2, at: 'C3', kind: 'charger', dirs: 'S' },
          ],
        },
      },
    },
    intended: [['S - swap:A3', 'B - shield:E5', 'P D2 skip'], ['P E2 push:E', 'B - shield:E5'], ['P D3 push:S']],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '맞바꾸기는 아군도 옮긴다. 맞바꾸기를 먼저 쓰면 다른 아군이 이번 턴에 더 멀리 간다.',
    spec: {
      id: 'd24', name: '아군끼리 맞바꾸기',
      map: ['a.LB..', '...#..', '......', 'LS..b.', '....PL', '......'],
      enemies: { a: { kind: 'charger', dirs: 'SES' }, b: { kind: 'bomber' } },
    },
    intended: [['P - push:N', 'S C3 swap:D1', 'B B4 shield:A4'], ['P D4 skip'], ['P - push:N']],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '적이 멈춘 자리가 출현 칸 마개가 되고, 그 마개는 다음 턴 망치가 된다.',
    spec: {
      id: 'd25', name: '돌진으로 구멍 막고 한꺼번에',
      map: ['L.a...', '......', '......', '.c...L', '..SB..', '..L.Pb'],
      enemies: {
        a: { kind: 'charger', dirs: 'S' },
        b: { kind: 'shooter', dirs: 'N' },
        c: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C4', kind: 'charger', dirs: 'E' },
            { turn: 2, at: 'C4', kind: 'charger', dirs: 'E' },
          ],
        },
      },
    },
    intended: [['P - push:E', 'B - shield:C5'], ['P E4 skip', 'B - shield:C5'], ['P D4 push:W']],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '왔다 갔다 하는 적은 다음 방향을 보고 미리 다른 줄로 옮겨 둔다.',
    spec: {
      id: 'd26', name: '왕복 돌진',
      map: ['......', 'B.....', 'L.a..L', '.S....', '..P.b#', '..L...'],
      enemies: { a: { kind: 'charger', dirs: 'WEW' }, b: { kind: 'bomber' } },
    },
    intended: [['B - shield:A3'], ['S - swap:B3'], ['P D5 push:E']],
  },
  {
    stage: ADV, level: 4, intendedStars: 3,
    lesson: '공격 순서를 읽고, 늦게 공격하는 적이 먼저 움직인 적을 치게 만든다.',
    spec: {
      id: 'd27', name: '네 개의 차례',
      map: ['...LB.', 'd....L', '....S.', '...b..', 'a.P..c', '.L....'],
      enemies: {
        a: { kind: 'bomber' },
        b: { kind: 'charger', dirs: 'N' },
        c: { kind: 'charger', dirs: 'WNE' },
        d: { kind: 'shooter', dirs: 'E' },
      },
    },
    intended: [['P B5 push:W', 'B - shield:D1', 'S - swap:F5'], ['P B4 skip'], ['P B3 push:W']],
  },
  {
    stage: FIN, level: 5, intendedStars: 3,
    lesson: '한 수로 적 셋을 줄 세운다. 사격→돌진→폭발로 이어지는 공격 순서가 열쇠다.',
    spec: {
      id: 'd28', name: '구멍 칸의 사수',
      map: ['..d..L', '..S#..', 'L....b', 'a.....', '...c..', '..LP.B'],
      enemies: {
        a: { kind: 'shooter', dirs: 'N' },
        b: { kind: 'charger', dirs: 'W' },
        c: { kind: 'bomber' },
        d: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C3', kind: 'charger', dirs: 'S' },
            { turn: 2, at: 'C3', kind: 'charger', dirs: 'S' },
          ],
        },
      },
    },
    intended: [['P - push:N', 'S C3 swap:A4'], ['P D5 push:N'], ['P D4 push:N']],
  },
  {
    stage: FIN, level: 5, intendedStars: 3,
    lesson: '사선 위에서만 방패를 놓을 수 있을 때, 놓은 뒤 밀치기로 비켜 주면 방패만 남는다.',
    spec: {
      id: 'd29', name: '방패를 놓고 비켜서기',
      map: ['..#L#.', '....P.', 'L.....', '...B..', '.#S.cL', 'b..a..'],
      enemies: {
        a: { kind: 'shooter', dirs: 'N' },
        b: { kind: 'charger', dirs: 'ENN' },
        c: { kind: 'bomber' },
      },
    },
    intended: [['S - swap:E5', 'B D2 shield:D1', 'P - push:W'], ['P E4 skip'], ['P D5 push:W']],
  },
  {
    stage: FIN, level: 5, intendedStars: 3,
    lesson: '28판의 연쇄에 방패 하나, 맞바꾸기로 폭발에 먹이 주기, 세 턴 마무리를 더한 종합판.',
    spec: {
      id: 'd30', name: '마지막 세 수',
      map: ['..e...', '..S#..', 'L....b', 'a.....', 'L..c.d', 'B.LP..'],
      enemies: {
        a: { kind: 'shooter', dirs: 'N' },
        b: { kind: 'charger', dirs: 'W' },
        c: { kind: 'bomber' },
        d: { kind: 'charger', dirs: 'WNE' },
        e: {
          kind: 'spawner',
          spawns: [
            { turn: 1, at: 'C3', kind: 'charger', dirs: 'S' },
            { turn: 2, at: 'C3', kind: 'charger', dirs: 'S' },
          ],
        },
      },
    },
    intended: [
      ['P - push:N', 'S C3 swap:A4', 'B - shield:A5'],
      ['P D5 push:N', 'S C4 swap:B5'],
      ['P D4 push:N'],
    ],
  },
];
