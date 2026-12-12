// 〈마지막 세 수〉 화면 시작점. 퍼즐 목록 → 한 판 화면.
import './style.css';
import { EXAMPLE_PUZZLES } from '../src/puzzles/examples';
import type { Puzzle } from '../src/engine';
import { applyTileArt, artUrl, pic } from './art';
import { loadBest, PlayView } from './view';

const PUZZLES: Puzzle[] = EXAMPLE_PUZZLES;
applyTileArt();
const app = document.querySelector<HTMLDivElement>('#app')!;
let current: PlayView | null = null;

function showList(): void {
  current = null;
  history.replaceState(null, '', location.pathname + location.search);
  const items = PUZZLES.map((p, i) => {
    const best = loadBest(p.id);
    return (
      `<li><button class="pcard" data-i="${i}">` +
      `<span class="pid">${p.id.toUpperCase()}</span>` +
      `<span class="pbody"><b>${p.name}</b>${p.note ? `<small>${p.note}</small>` : ''}</span>` +
      `<span class="pbest" aria-label="최고 별 ${best}개">${best ? '★'.repeat(best) : '—'}</span>` +
      `</button></li>`
    );
  }).join('');
  app.innerHTML =
    `<div class="screen list">` +
    (artUrl('logo')
      ? `<header class="hero"><h1><img class="logo" src="${artUrl('logo')}" alt="마지막 세 수"></h1>`
      : `<header class="hero">${pic('lantern')}<h1>마지막 세 수</h1>`) +
    `<p>세 턴 동안 등불을 지켜라. 적은 무엇을 할지 미리 알려 준다.</p></header>` +
    `<ul class="plist">${items}</ul>` +
    `<button class="btn wide" data-help>규칙 보기</button></div>`;
  app.querySelectorAll<HTMLButtonElement>('.pcard').forEach((b) => (b.onclick = () => play(Number(b.dataset.i))));
  app.querySelector<HTMLButtonElement>('[data-help]')!.onclick = showHelp;
}

function play(i: number): void {
  history.replaceState(null, '', `#${PUZZLES[i].id}`);
  current = new PlayView(PUZZLES, i, showList, showHelp);
  app.innerHTML = '';
  app.append(current.root);
}

function showHelp(): void {
  const d = document.createElement('div');
  d.className = 'overlay';
  d.setAttribute('role', 'dialog');
  d.setAttribute('aria-modal', 'true');
  d.innerHTML = `<div class="result help">
    <h2>규칙</h2>
    <ul>
      <li>6×6 판, <b>3턴</b>. 끝까지 등불(${pic('lantern')})이 하나도 꺼지지 않으면 클리어. 하나라도 꺼지면 바로 실패.</li>
      <li>턴마다 적이 이번 공격을 <b>미리 보여 줍니다</b>(빗금·화살표). 공격은 적이 그 순간 서 있는 자리에서 예고된 방향으로 나갑니다.</li>
      <li>아군은 <b>한 명씩</b>: 이동(0~2칸) → 행동 한 번. 행동을 확정하기 전까지 이동은 되돌릴 수 있습니다.</li>
      <li>${pic('pusher')}<b>밀치기</b>: 옆 유닛을 한 칸 밉니다. 막히면 둘 다 피해 1(등불에 부딪히면 등불이 꺼짐).</li>
      <li>${pic('swapper')}<b>맞바꾸기</b>: 3칸 안의 유닛과 자리를 바꿉니다.</li>
      <li>${pic('blocker')}<b>막기</b>: 옆 칸에 방패. 그 칸이 이번 턴 받는 첫 피해 한 번을 막습니다.</li>
      <li>적은 <b>번호 순서</b>로 공격합니다. ${pic('charger')}돌진 ${pic('shooter')}사격 ${pic('bomber')}폭발(주변 8칸) ${pic('spawner')}구멍(턴 끝에 적을 내보냄, 칸을 막거나 구멍을 없애면 취소).</li>
      <li>별: 클리어 ★ + 아군 무피해 ★ + 적 전멸 ★.</li>
    </ul>
    <div class="rbtns"><button class="btn primary" data-close>닫기</button></div></div>`;
  d.onclick = (e) => {
    if (e.target === d || (e.target as HTMLElement).closest('[data-close]')) d.remove();
  };
  document.body.append(d);
}

const start = PUZZLES.findIndex((p) => `#${p.id}` === location.hash);
if (start >= 0) play(start);
else showList();

// 개발·자동 테스트용: 지금 판의 컨트롤러에 접근
(window as unknown as { __ltm: () => PlayView | null }).__ltm = () => current;
