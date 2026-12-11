// 화면은 다음 세션에서 만든다. 지금은 규칙 엔진만 불러와 빌드가 되는지 확인하는 자리.
import { EXAMPLE_PUZZLES } from './puzzles/examples';

const app = document.querySelector<HTMLDivElement>('#app');
if (app) app.textContent = `마지막 세 수 — 규칙 엔진 준비됨 (예제 퍼즐 ${EXAMPLE_PUZZLES.length}개). 화면은 아직 없음.`;
