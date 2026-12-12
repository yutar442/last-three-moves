// 휴대폰 크기 브라우저에서 화면을 실제로 눌러 예제 퍼즐을 끝까지 푼다(검증기의 최고 별 풀이를 탭으로 옮김).
// npm run e2e [-- ex1 ex3] [--shots 폴더]
// 미리 빌드된 dist/ 를 vite preview 로 띄우고 Playwright(Chromium)로 누른다.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { step, type Activation, type Cell } from '../src/engine';
import { EXAMPLE_PUZZLES } from '../src/puzzles/examples';
import { solve } from '../src/solver/solver';

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { chromium, devices } = require('playwright') as any;

const args = process.argv.slice(2);
const shotsAt = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : '';
const ids = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--shots');
const puzzles = ids.length ? EXAMPLE_PUZZLES.filter((p) => ids.includes(p.id)) : EXAMPLE_PUZZLES;
const PORT = 4179;
const URL = `http://localhost:${PORT}/`;

function fail(msg: string): never {
  throw new Error(msg);
}

async function main(): Promise<void> {
  if (shotsAt) mkdirSync(shotsAt, { recursive: true });
  const server = spawn('node_modules/.bin/vite', ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
  await new Promise<void>((res, rej) => {
    server.stdout.on('data', (d: Buffer) => d.toString().includes(String(PORT)) && res());
    server.on('exit', (c) => rej(new Error(`vite preview 종료 ${c}`)));
  });
  const browser = await chromium.launch();
  let failures = 0;
  try {
    // 1) 배치: 여러 휴대폰 크기에서 가로로 넘치지 않고, 아래 버튼까지 한 화면에 들어오는지
    for (const name of ['iPhone SE', 'iPhone 13', 'Pixel 7', 'Galaxy S9+']) {
      const ctx = await browser.newContext({ ...devices[name], deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(URL + '#ex1');
      await page.waitForSelector('.board');
      const m = await page.evaluate(() => {
        const b = document.querySelector('.actions')!.getBoundingClientRect();
        const board = document.querySelector('.board')!.getBoundingClientRect();
        return {
          vw: innerWidth,
          vh: innerHeight,
          sw: document.documentElement.scrollWidth,
          bottom: Math.round(b.bottom),
          cell: Math.round(board.width / 6),
        };
      });
      const ok = m.sw <= m.vw && m.bottom <= m.vh;
      console.log(`${ok ? '통과' : '실패'} 배치 ${name} ${m.vw}×${m.vh}: 칸 ${m.cell}px, 버튼 아래끝 ${m.bottom}px`);
      if (!ok) failures++;
      await ctx.close();
    }

    // 2) 예제마다 끝까지 풀기
    for (const p of puzzles) {
      const r = solve(p);
      if (!r.bestLine) fail(`${p.id}: 풀이 없음`);
      const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e: Error) => errors.push(e.message));
      page.on('console', (m: { type(): string; text(): string }) => m.type() === 'error' && errors.push(m.text()));
      await page.goto(URL);
      await page.tap(`.pcard >> nth=${EXAMPLE_PUZZLES.indexOf(p)}`);
      await page.waitForSelector('.board');
      const idle = () => page.waitForFunction(() => !document.querySelector('.board.animating'));
      const tapCell = async (c: Cell) => {
        await page.tap(`.cell[data-cell="${c}"]`);
        await idle();
      };
      const pos = (slot: number): Promise<number> =>
        page.evaluate((s: number) => Number(document.querySelector(`.unit[data-slot="${s}"]`)!.getAttribute('data-cell')), slot);

      let shot = 0;
      const snap = async (label: string) => {
        if (!shotsAt) return;
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${shotsAt}/${p.id}-${String(shot++).padStart(2, '0')}-${label}.png` });
      };
      await snap('start');
      for (const turn of r.bestLine) {
        for (const { act } of turn.steps as { act: Activation }[]) {
          await tapCell(await pos(act.slot));
          await tapCell(act.dest);
          if (act.action.type === 'skip') {
            await page.tap('.actions .btn >> nth=1');
            await idle();
          } else {
            const cell = act.action.type === 'push' ? step(act.dest, act.action.dir) : act.action.target;
            await tapCell(cell);
            if (turn.turn === 0 && shot < 3) await snap('preview');
            await tapCell(cell);
          }
        }
        await snap(`turn${turn.turn + 1}-before-end`);
        await page.tap('.actions .btn.primary');
        if ((await page.textContent('.actions .btn.primary'))?.includes('정말')) await page.tap('.actions .btn.primary');
        await idle();
      }
      await page.waitForSelector('.overlay:not(.hidden) .result');
      const title = await page.textContent('.result h2');
      const stars = ((await page.textContent('.rstars')) ?? '').replace(/☆/g, '').length;
      await snap('result');
      const ok = title === '클리어!' && stars === r.bestStars && errors.length === 0;
      console.log(`${ok ? '통과' : '실패'} ${p.id} ${p.name}: ${title} 별 ${stars}/${r.bestStars}${errors.length ? ` 오류: ${errors.join(' | ')}` : ''}`);
      if (!ok) failures++;
      await ctx.close();
    }

    // 3) 아무것도 안 하고 턴만 넘기면 실패 화면이 나오는지(ex1)
    {
      const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(URL + '#ex1');
      for (let i = 0; i < 3 && !(await page.isVisible('.overlay:not(.hidden) .result')); i++) {
        await page.tap('.actions .btn.primary');
        await page.tap('.actions .btn.primary');
        await page.waitForFunction(() => !document.querySelector('.board.animating'));
      }
      const title = await page.textContent('.result h2').catch(() => null);
      const ok = title === '실패';
      console.log(`${ok ? '통과' : '실패'} 아무것도 안 하면 실패 화면: ${title}`);
      if (!ok) failures++;
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.kill();
  }
  if (failures) {
    console.log(`실패 ${failures}건`);
    process.exit(1);
  }
  console.log('모두 통과');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
