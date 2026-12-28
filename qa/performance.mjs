import { performance } from 'node:perf_hooks';
import { checkIdentifiers } from '../js/engine.js';
import { normalizeIdentifier } from '../js/parser.js';

const workloads=[
  ['5,000 unique CINs',Array.from({length:5000},(_,i)=>'U62013MH2023PTC'+String(i+1).padStart(6,'0')).join('\n')],
  ['5,000 mixed inputs',Array.from({length:5000},(_,i)=>['AAA-1234','AAA1234','U62013ZZ2023PTC411571','L17110MH1973PLC019786'][i%4]).join('\n')],
  ['100,000 internal spaces','A'+' '.repeat(100000)+'B'],
  ['500,001 characters rejected','A'.repeat(500001)]
];
for(const [name,input] of workloads){
  const timings=[];let result;
  for(let i=0;i<5;i++){
    const start=performance.now();result=checkIdentifiers(input,{year:2026});timings.push(performance.now()-start);
  }
  console.log(JSON.stringify({name,ms:timings.map(x=>+x.toFixed(2)),average_ms:+(timings.reduce((a,b)=>a+b,0)/5).toFixed(2),summary:result.summary,error:result.batchError?.code??null}));
}
for(const len of [1000,5000,10000,20000,100000]){
  const input='A'+' '.repeat(len)+'B';const start=performance.now();normalizeIdentifier(input);
  console.log('normalization',len,(performance.now()-start).toFixed(3),'ms');
}
