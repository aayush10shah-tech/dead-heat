import { BallotError, CountError, formatProblem } from './src/errors.js';
import { buildReport, describeOneBallot, describeRound, headline } from './src/report.js';

const MAX_PROBLEMS_SHOWN = 50;
const HELP = {
  list: 'Name everyone standing on the first line. Then one ballot per line, favorite first. "3:" means three identical ballots.',
  grid: 'Paste cells or CSV. One column per candidate, one row per voter, ranks (1, 2, 3) in the cells. Google Forms exports work as they are.',
};

const byId = (id) => document.getElementById(id);
const input = byId('input');
const example = byId('example');
const setAside = byId('set-aside');
const chosenFormat = () => document.querySelector('input[name="format"]:checked').value;

/**
 * Build an element. Text only ever goes in as text nodes, because candidate
 * names come from strangers and may contain HTML.
 */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

function render() {
  const format = chosenFormat();
  byId('format-help').textContent = HELP[format];
  try {
    const report = buildReport(input.value, { format, setAside: setAside.checked });
    show(headline(report), report.decided ? '' : 'open', reportBody(report));
  } catch (error) {
    if (error instanceof BallotError) show('Not counted yet', 'stopped', problemList(error.problems));
    else if (error instanceof CountError) show('Not counted', 'stopped', [el('p', {}, error.message)]);
    else throw error;
  }
}

function show(title, state, children) {
  const heading = byId('headline');
  // Writing the same text again would make screen readers repeat it on every key press.
  if (heading.textContent !== title) heading.textContent = title;
  heading.className = state;
  byId('details').replaceChildren(...children);
}

function reportBody(report) {
  const body = [];
  if (report.setAside.length) {
    const title = `${report.setAside.length} unclear ${report.setAside.length === 1 ? 'line is' : 'lines are'} left out of this count`;
    body.push(el('div', { class: 'left-out' }, el('h3', {}, title), ...problemList(report.setAside)));
  }
  for (const { name, chance, rounds } of report.winners) {
    const route = el('div', { class: 'route' });
    if (!report.decided) route.append(el('h3', {}, `If ${name} wins: chance ${chance} if every tie is drawn by lot`));
    route.append(countSheet(report.candidates, rounds), el('ol', {}, ...rounds.map((round) => (
      el('li', round.tie?.matters ? { class: 'matters' } : {}, describeRound(round))))));
    body.push(route);
  }
  body.push(el('div', { class: 'facts' },
    el('p', {}, `${report.ballots.total} ballots read, ${report.ballots.blank} blank.`),
    el('p', {}, describeOneBallot(report.oneBallot)),
    ...problemList(report.notes)));
  return body;
}

function countSheet(candidates, rounds) {
  const head = el('tr', {}, el('th', { scope: 'col' }, 'Candidate'),
    ...rounds.map((_, index) => el('th', { scope: 'col' }, `Round ${index + 1}`)));
  const rows = candidates.map((name) => el('tr', {}, el('th', { scope: 'row' }, name),
    ...rounds.map((round) => voteCell(name, round))));
  const spent = el('tr', { class: 'spent' }, el('th', { scope: 'row' }, 'Ran out of choices'),
    ...rounds.map(({ exhausted }) => el('td', {}, String(exhausted))));
  return el('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Votes in each round' },
    el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows, spent)));
}

function voteCell(name, { votes, elected, leaving }) {
  const entry = votes.find((vote) => vote.name === name);
  if (!entry) return el('td', { class: 'gone', 'aria-label': 'out' });
  if (name === elected) return el('td', { class: 'elected' }, String(entry.votes));
  return el('td', leaving.includes(name) ? { class: 'leaving' } : {}, String(entry.votes));
}

/** Returns an array so that callers can spread it, even when there is nothing to list. */
function problemList(problems) {
  if (!problems.length) return [];
  const items = problems.slice(0, MAX_PROBLEMS_SHOWN).map((problem) => el('li', {}, formatProblem(problem)));
  const hidden = problems.length - items.length;
  if (hidden) items.push(el('li', {}, `and ${hidden} more.`));
  return [el('ul', { class: 'problems' }, ...items)];
}

async function loadExample() {
  const file = example.value;
  const response = await fetch(`examples/${file}`);
  if (!response.ok) throw new Error(`Could not load ${file}`);
  const text = await response.text();
  if (example.value !== file) return; // a newer choice was made while this one loaded
  input.value = text;
  document.querySelector(`input[name="format"][value="${file.endsWith('.csv') ? 'grid' : 'list'}"]`).checked = true;
  setAside.checked = false;
  render();
}

let pending;
input.addEventListener('input', () => {
  example.value = '';
  clearTimeout(pending);
  pending = setTimeout(render, 250);
});
setAside.addEventListener('change', render);
for (const radio of document.querySelectorAll('input[name="format"]')) radio.addEventListener('change', render);
example.addEventListener('change', loadExample);
loadExample();
