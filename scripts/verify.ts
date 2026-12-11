// 사용법: npm run verify            (예제 퍼즐 전부)
//         npm run verify -- ex2     (id 로 골라서)
//         npm run verify -- --brief (풀이 수순 출력 생략)
import { EXAMPLE_PUZZLES } from '../src/puzzles/examples';
import { solve } from '../src/solver/solver';
import { formatReport } from '../src/solver/report';

const args = process.argv.slice(2);
const brief = args.includes('--brief');
const ids = args.filter((a) => !a.startsWith('--'));
const list = ids.length ? EXAMPLE_PUZZLES.filter((p) => ids.includes(p.id)) : EXAMPLE_PUZZLES;
if (list.length === 0) {
  console.error(`퍼즐 없음: ${ids.join(', ')}`);
  process.exit(1);
}
for (const p of list) {
  console.log(formatReport(p, solve(p), !brief));
  console.log();
}
