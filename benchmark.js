import { performance } from 'node:perf_hooks';
import { checkIdentifiers } from './js/engine.js';

const input = Array.from({ length: 5000 }, (_, i) =>
  `U62013MH2023PTC${String(i + 1).padStart(6, '0')}`).join('\n');
const timings = [];
for (let i = 0; i < 5; i++) {
  const start = performance.now();
  const result = checkIdentifiers(input);
  timings.push(performance.now() - start);
  if (result.summary.valid !== 5000) throw new Error('Benchmark check failed.');
}
console.log('5000 unique format-valid test identifiers, five runs (milliseconds):', timings.map(n => n.toFixed(2)).join(', '));
console.log('Logic only; browser rendering and responsiveness have not been tested.');
