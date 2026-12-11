import { DELTA, SIZE, type Cell, type Dir } from './types';

export const cellOf = (x: number, y: number): Cell => y * SIZE + x;
export const xOf = (c: Cell): number => c % SIZE;
export const yOf = (c: Cell): number => Math.floor(c / SIZE);
export const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < SIZE && y < SIZE;

/** c 에서 dir 로 한 칸. 판 밖이면 -1. */
const STEP: Record<Dir, Int8Array> = { N: new Int8Array(SIZE * SIZE), E: new Int8Array(SIZE * SIZE), S: new Int8Array(SIZE * SIZE), W: new Int8Array(SIZE * SIZE) };
for (const dir of Object.keys(DELTA) as Dir[])
  for (let c = 0; c < SIZE * SIZE; c++) {
    const [dx, dy] = DELTA[dir];
    const x = (c % SIZE) + dx;
    const y = Math.floor(c / SIZE) + dy;
    STEP[dir][c] = x >= 0 && y >= 0 && x < SIZE && y < SIZE ? y * SIZE + x : -1;
  }

export function step(c: Cell, dir: Dir): Cell {
  return STEP[dir][c];
}

export const manhattan = (a: Cell, b: Cell): number =>
  Math.abs(xOf(a) - xOf(b)) + Math.abs(yOf(a) - yOf(b));

/** 'C4' 같은 이름: 열 A-F(왼→오), 행 1-6(위→아래). */
export function cellName(c: Cell): string {
  return String.fromCharCode(65 + xOf(c)) + String(yOf(c) + 1);
}

export function parseCell(name: string): Cell {
  const m = /^([A-Fa-f])([1-6])$/.exec(name.trim());
  if (!m) throw new Error(`잘못된 칸 이름: ${name}`);
  return cellOf(m[1].toUpperCase().charCodeAt(0) - 65, Number(m[2]) - 1);
}

/** 주변 8칸(판 안만), 북서부터 시계 방향이 아니라 행 순서. */
export function neighbors8(c: Cell): Cell[] {
  const out: Cell[] = [];
  const x = xOf(c);
  const y = yOf(c);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (inBounds(x + dx, y + dy)) out.push(cellOf(x + dx, y + dy));
    }
  return out;
}

export const DIR_NAME: Record<Dir, string> = { N: '북', E: '동', S: '남', W: '서' };
