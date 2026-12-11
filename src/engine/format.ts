import { cellName, DIR_NAME } from './board';
import { occupancy, LANTERN, ROCK, EMPTY } from './rules';
import { SIZE, type Action, type Activation, type Puzzle, type State } from './types';

const KIND_KO: Record<string, string> = {
  pusher: '밀치기',
  swapper: '맞바꾸기',
  blocker: '막기',
  charger: '돌진',
  bomber: '폭발',
  shooter: '사격',
  spawner: '구멍',
};

export const kindName = (k: string): string => KIND_KO[k] ?? k;

export function unitName(p: Puzzle, slot: number): string {
  const d = p.slots[slot];
  return `${kindName(d.kind)}(${d.id})`;
}

/**
 * 텍스트 판: 열 A-F, 행 1-6. 칸마다 3글자.
 * 아군 P/S/B, 적은 지도 글자(소환된 적은 'a1' 처럼 두 글자), L 등불, # 바위, + 는 방패가 놓인 칸.
 */
export function renderBoard(p: Puzzle, s: State): string {
  const g = occupancy(p, s);
  const lines = ['   ' + Array.from({ length: SIZE }, (_, x) => ` ${String.fromCharCode(65 + x)} `).join('')];
  for (let y = 0; y < SIZE; y++) {
    let line = `${y + 1}  `;
    for (let x = 0; x < SIZE; x++) {
      const c = y * SIZE + x;
      const o = g[c];
      let id = '.';
      if (o === ROCK) id = '#';
      else if (o === LANTERN) id = 'L';
      else if (o !== EMPTY) id = p.slots[o].id;
      line += (s.shield === c ? '+' : ' ') + id.padEnd(2);
    }
    lines.push(line.trimEnd());
  }
  return lines.join('\n');
}

export function describeAction(p: Puzzle, s: State, _slot: number, a: Action): string {
  switch (a.type) {
    case 'skip':
      return '행동 안 함';
    case 'push':
      return `${DIR_NAME[a.dir]}쪽 밀기`;
    case 'swap': {
      const g = occupancy(p, s);
      const o = g[a.target];
      return `${cellName(a.target)}${o >= 0 ? `의 ${unitName(p, o)}` : ''} 와 자리 바꾸기`;
    }
    case 'shield':
      return `${cellName(a.target)} 에 방패`;
  }
}

/** s 는 이 차례 직전 상태. */
export function describeActivation(p: Puzzle, s: State, a: Activation): string {
  const from = s.pos[a.slot];
  const move = a.dest === from ? `${cellName(from)} 제자리` : `${cellName(from)}→${cellName(a.dest)}`;
  // 행동 설명은 이동 후 기준
  const moved = { ...s, pos: new Int8Array(s.pos) };
  moved.pos[a.slot] = a.dest;
  return `${unitName(p, a.slot)}: ${move}, ${describeAction(p, moved, a.slot, a.action)}`;
}
