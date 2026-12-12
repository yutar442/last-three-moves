// design/icons 의 SVG 를 임시 그림으로 그대로 쓴다(빌드 때 문자열로 묶임, 원본은 고치지 않음).
import allyPush from '../design/icons/ally-push.svg?raw';
import allySwap from '../design/icons/ally-swap.svg?raw';
import allyGuard from '../design/icons/ally-guard.svg?raw';
import enemyDash from '../design/icons/enemy-dash.svg?raw';
import enemyBomb from '../design/icons/enemy-bomb.svg?raw';
import enemyShooter from '../design/icons/enemy-shooter.svg?raw';
import enemyHole from '../design/icons/enemy-hole.svg?raw';
import lantern from '../design/icons/lantern.svg?raw';
import shield from '../design/icons/shield.svg?raw';
import type { UnitKind } from '../src/engine';

/** 여러 번 넣어도 id 가 겹치지 않게 <title> 과 aria 참조를 떼고, 크기는 CSS 가 정하게 한다. */
function clean(svg: string): string {
  return svg
    .replace(/<title[^>]*>.*?<\/title>/s, '')
    .replace(/\s(role|aria-labelledby|width|height)="[^"]*"/g, '')
    .replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
}

export const ICON: Record<UnitKind | 'lantern' | 'shield', string> = {
  pusher: clean(allyPush),
  swapper: clean(allySwap),
  blocker: clean(allyGuard),
  charger: clean(enemyDash),
  bomber: clean(enemyBomb),
  shooter: clean(enemyShooter),
  spawner: clean(enemyHole),
  lantern: clean(lantern),
  shield: clean(shield),
};
