// Feeds Dead Heat's command line empty, broken, huge and random input. It must never crash, hang or exit with an unexpected code.
// Run from a checkout of the main branch: node hostile-check.mjs src/cli.js
import { spawn } from 'node:child_process';
const cli = process.argv[2];
const run = (args, input) => new Promise(res => {
  const t0 = Date.now(); const p = spawn(process.execPath, [cli, ...args], { stdio: ['pipe','pipe','pipe'] });
  let out='', err=''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d);
  const k = setTimeout(() => p.kill(), 20000);
  p.stdin.on('error', () => {}); p.stdin.end(input);
  p.on('close', (code, sig) => { clearTimeout(k); res({ code, sig, ms: Date.now()-t0, out, err }); });
});
let s = 12345; const r = n => (s = (s*1103515245+12345) & 0x7fffffff) % n;
const B = x => Buffer.from(x);
const cases = [
 ['empty', [], ''], ['spaces', [], '   \n\n\t\n'], ['bom only', [], B('\ufeff')], ['bom + valid', [], '\ufeffcandidates: A; B\n3: A > B\n'],
 ['crlf', [], 'candidates: A; B\r\n3: A > B\r\n2: B\r\n'], ['cr only', [], 'candidates: A; B\r3: A > B\r2: B\r'],
 ['no header', [], 'A > B\nB > A\n'], ['header twice', [], 'candidates: A; B\ncandidates: A; B\n1: A\n'], ['header only', [], 'candidates: A; B\n'],
 ['one candidate', [], 'candidates: A\n3: A\n'], ['31 candidates', [], 'candidates: '+Array.from({length:31},(_,i)=>'C'+i).join('; ')+'\n1: C0\n'],
 ['30 all tied', [], 'candidates: '+Array.from({length:30},(_,i)=>'C'+i).join('; ')+'\n'+Array.from({length:30},(_,i)=>'C'+i).join('\n')+'\n'],
 ['12 cyc ties', [], 'candidates: '+Array.from({length:12},(_,i)=>'C'+i).join('; ')+'\n'+Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>'C'+((i+j)%12)).join(' > ')).join('\n')+'\n'],
 ['neg count', [], 'candidates: A; B\n-3: A\n'], ['huge count', [], 'candidates: A; B\n9007199254740992: A\n'], ['max count', [], 'candidates: A; B\n9007199254740991: A\n'], ['sum overflow', [], 'candidates: A; B\n9007199254740991: A\n1: B\n'],
 ['dup rank', [], 'candidates: A; B\n1: A > A\n'], ['unknown', [], 'candidates: A; B\n1: D > A\n'], ['equals', [], 'candidates: A; B; C\n1: A = B > C\n'],
 ['trailing >', [], 'candidates: A; B\n1: A >\n'], ['only >', [], 'candidates: A; B\n>\n'], ['comma list', [], 'candidates: A, B\n1: A\n'],
 ['nul byte', [], B('candidates: A; B\n1: A\0\n')], ['ansi', [], 'candidates: A; \u001b[31mB\n1: A\n'], ['rtl', [], 'candidates: \u202eA; B\n1: B\n'], ['emoji', [], 'candidates: 🦊; 🐻\n2: 🦊 > 🐻\n1: 🐻\n'],
 ['proto', [], 'candidates: __proto__; constructor\n2: __proto__\n1: constructor\n'], ['utf16', [], Buffer.from('candidates: A; B\n1: A\n','utf16le')], ['latin1', [], Buffer.from([0x63,0xe9,0x0a])],
 ['long line', [], 'candidates: A; B\n1: '+'A > '.repeat(200000)+'B\n'], ['long name', [], 'candidates: '+'x'.repeat(500000)+'; B\n1: B\n'], ['11M chars', [], 'x'.repeat(11000000)],
 ['many lines', [], 'candidates: A; B; C\n'+'A > B\nB > C\nC > A\n'.repeat(60000)],
 ['grid empty', ['--grid'], ''], ['grid header', ['--grid'], 'A,B\n'], ['grid ok', ['--grid'], 'A,B\n1,2\n2,1\n1,\n'], ['grid tie rank', ['--grid'], 'A,B\n1,1\n'], ['grid skip', ['--grid'], 'A,B,C\n1,,3\n'], ['grid 0', ['--grid'], 'A,B\n0,1\n'], ['grid float', ['--grid'], 'A,B\n1.0,2\n'],
 ['grid quote', ['--grid'], 'A,B\n"1,2\n'], ['grid bad quote', ['--grid'], 'A,B\n1"x",2\n'], ['grid semis', ['--grid'], 'A;B\n1;2\n'], ['grid tabs', ['--grid'], 'A\tB\n1\t2\n'], ['grid ragged', ['--grid'], 'A,B\n1\n1,2,3\n'], ['grid words', ['--grid'], 'A,B\nfirst,second\n'], ['grid dup head', ['--grid'], 'A,a\n1,2\n'], ['grid blank head', ['--grid'], 'A,\n1,2\n'], ['grid wide digits', ['--grid'], 'A,B\n１,２\n'], ['grid list given', ['--grid'], 'candidates: A; B\n1: A\n'], ['list grid given', [], 'A,B\n1,2\n'],
 ['set-aside', ['--set-aside'], 'candidates: A; B\n2: A\nZ\n1: B > B\n'], ['set-aside all bad', ['--set-aside'], 'candidates: A; B\nZ\n'], ['json', ['--json'], 'candidates: A; B\n2: A\n1: B\n'], ['json bad', ['--json'], 'candidates: A; B\nZ\n'],
].map(([n,a,i]) => [n, [...a,'-'], i]);
const usage = [['no args',[]],['bad flag',['--nope','-']],['two files',['a','b']],['missing file',['nofile.txt']],['a folder',['.']],['help',['--help']],['-h',['-h']],['version',['--version']]].map(([n,a])=>[n,a,'']);
const alphabet = ['A','B','C',' > ','>',';',':','\n','\n','1','2','0','-','"',',','\t','#','candidates: ','candidates: A; B; C\n','=','é','\u200d','\r\n','3: ','1st'];
const fuzz = Array.from({length:300},(_,k)=>{ let t = k%3 ? 'candidates: A; B; C\n' : ''; const n = r(40); for(let i=0;i<n;i++) t += alphabet[r(alphabet.length)]; return ['fuzz'+k, (k%4===0?['--grid']:[]).concat(k%5===0?['--set-aside']:[], k%7===0?['--json']:[], '-'), t]; });
const all = [...cases, ...usage, ...fuzz]; const bad = []; const rows = [];
let i = 0; await Promise.all(Array.from({length:8}, async () => { while (i < all.length) { const [n,a,inp] = all[i++]; const x = await run(a, inp); const trace = /\n\s+at .*:\d+:\d+|TypeError|RangeError|ReferenceError|undefined|NaN/.test(x.out+x.err);
  let jsonBad = false; if (a.includes('--json') && (x.code === 0 || x.code === 3)) { try { JSON.parse(x.out); } catch { jsonBad = true; } }
  if (![0,1,2,3].includes(x.code) || trace || jsonBad || x.ms > 8000 || (!x.out && !x.err)) bad.push([n, x.code, x.sig, x.ms, jsonBad?'JSON?':'', (x.out+x.err).slice(0,200), n.startsWith('fuzz')?JSON.stringify(inp).slice(0,200):'']);
  if (!n.startsWith('fuzz')) rows.push(`${n.padEnd(17)} exit ${x.code} ${String(x.ms).padStart(5)}ms  ${(x.out||x.err).split('\n').filter(Boolean).slice(0,2).join(' | ').slice(0,150)}`); } }));
console.log(rows.sort().join('\n')); console.log(`\n${all.length} runs, ${bad.length} suspicious`); for (const b of bad.slice(0,12)) console.log(b);
