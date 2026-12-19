import { BallotError } from './errors.js';

/**
 * Strict RFC 4180 reader. Lenient CSV readers "repair" a stray quote by
 * swallowing the rows after it, which here would mean silently losing votes,
 * so a broken quote stops the read instead.
 *
 * @param {string} text
 * @param {string} delimiter a single character
 * @returns {{line: number, cells: string[]}[]} line = where the row starts
 */
export function parseCsv(text, delimiter) {
  const rows = [];
  let cells = [];
  let line = 1;
  let rowLine = 1;
  let i = 0;

  const fail = (at, message) => {
    throw new BallotError([{ line: at, code: 'broken-csv', message }]);
  };

  while (i < text.length) {
    let cell = '';
    if (text[i] === '"') {
      const openedAt = line;
      i++;
      for (;;) {
        if (i >= text.length) fail(openedAt, 'a quoted cell is opened here and never closed.');
        if (text[i] === '"' && text[i + 1] === '"') {
          cell += '"';
          i += 2;
        } else if (text[i] === '"') {
          i++;
          break;
        } else {
          const size = newlineSize(text, i);
          if (size) {
            line++;
            cell += '\n';
            i += size;
          } else {
            cell += text[i++];
          }
        }
      }
      if (i < text.length && text[i] !== delimiter && !newlineSize(text, i)) {
        fail(line, 'there is text after a closing quote.');
      }
    } else {
      while (i < text.length && text[i] !== delimiter && !newlineSize(text, i)) {
        if (text[i] === '"') fail(line, 'there is a quote mark in the middle of an unquoted cell.');
        cell += text[i++];
      }
    }
    cells.push(cell);

    if (text[i] === delimiter) {
      i++;
      // A delimiter at the very end of the file still opens one last empty cell.
      if (i === text.length) cells.push('');
      else continue;
    }
    rows.push({ line: rowLine, cells });
    cells = [];
    i += newlineSize(text, i);
    line++;
    rowLine = line;
  }
  return rows;
}

/** CRLF, LF and the old Mac CR each count as one line break. */
function newlineSize(text, i) {
  if (text[i] === '\r') return text[i + 1] === '\n' ? 2 : 1;
  return text[i] === '\n' ? 1 : 0;
}
