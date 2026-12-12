// art/ 의 PNG 그림을 쓴다. 없는 그림은 design/icons 의 SVG(icons.ts)로 대신한다.
// art/ 는 다른 세션이 계속 채우는 중이라, 있는 파일만 빌드 때 모아 쓰는 import.meta.glob 을 쓴다.
import { ICON } from './icons';

const files = import.meta.glob('../art/**/*.png', { eager: true, query: '?url', import: 'default' }) as Record<
  string,
  string
>;

/** 그림 이름 → art/ 안 경로(art/README.md 목록). */
const PATHS = {
  pusher: 'units/ally-push',
  swapper: 'units/ally-swap',
  blocker: 'units/ally-guard',
  charger: 'enemies/enemy-dash',
  bomber: 'enemies/enemy-bomb',
  shooter: 'enemies/enemy-shooter',
  spawner: 'enemies/enemy-hole',
  lantern: 'items/lantern-lit',
  lanternOut: 'items/lantern-out',
  shield: 'items/shield',
  arrow: 'items/telegraph-arrow',
  board: 'tiles/board',
  boardAlt: 'tiles/board-alt',
  rock: 'tiles/rock',
  warning: 'tiles/tile-warning',
  moveDot: 'tiles/move-dot',
  logo: 'logo/logo',
} as const;
export type ArtName = keyof typeof PATHS;

/** 그림 URL. 파일이 없으면 undefined. */
export function artUrl(name: ArtName): string | undefined {
  return files[`../art/${PATHS[name]}.png`];
}

type IconName = keyof typeof ICON;

/**
 * 유닛·등불·방패 그림 HTML. PNG 가 있으면 <img>(그림이 틀의 80% 라 칸에 꽉 채움),
 * 없으면 SVG(칸의 80% 로 그림). 꺼진 등불 PNG 가 없으면 켜진 등불 SVG 를 CSS 로 어둡게 한다.
 */
export function pic(name: IconName | 'lanternOut'): string {
  const url = artUrl(name);
  if (url) return `<img class="art" src="${url}" alt="" draggable="false">`;
  return name === 'lanternOut' ? ICON.lantern : ICON[name];
}

/** 칸 그림을 CSS 변수로 넣는다(없으면 style.css 의 색이 그대로 쓰임). */
export function applyTileArt(root: HTMLElement = document.documentElement): void {
  const set = (v: string, name: ArtName) => {
    const u = artUrl(name);
    if (u) root.style.setProperty(v, `url("${u}")`);
  };
  set('--tile-board', 'board');
  set('--tile-board-alt', 'boardAlt');
  set('--tile-rock', 'rock');
  set('--tile-move-dot', 'moveDot');
  root.classList.toggle('art-move-dot', artUrl('moveDot') !== undefined);
}
