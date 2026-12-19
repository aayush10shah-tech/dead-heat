# Dead Heat

**A ranked-choice vote counter that never flips a hidden coin.**

Code Olympics Winter Championship 2026. Discipline: **Precision**.

Live page: https://aayush10shah-tech.github.io/dead-heat/

Demo video (94 seconds): https://youtu.be/fX7QnOinyy8

In ranked-choice voting the last-placed candidate goes out each round and their votes move on. Small elections, such as a club choosing a president, often have two candidates tied for last. A counter has to drop one of them, and that choice can decide the election. If it goes by list order or a random number without saying so, nobody finds out.

Dead Heat follows every way each tie could break. Then it tells you one of two things:

- The tie does not matter: the same person wins either way.
- The tie decides it: here is every possible winner, the rounds that lead to each, and their exact chance if ties are drawn by lot.

It treats unclear ballots the same way. It names the line and the problem, and does not guess.

## Run it

You need Node 20 or newer. There is nothing to install, because the project has no dependencies.

| To do this | Run |
| --- | --- |
| **Run all the tests** | `npm test` |
| Count a file | `node src/cli.js examples/dead-heat.txt` |
| Count a Google Forms export | `node src/cli.js --grid examples/google-form.csv` |
| See mistakes being refused | `node src/cli.js examples/broken.txt` |
| Open the page on your computer | `npm start` |
| Test the tests (about a minute) | `npm run mutants` |

Use `-` as the file name to read standard input. `--json` prints the full result. `--set-aside` leaves unclear ballots out and lists every one of them.

Exit codes: `0` one winner, `1` unreadable or uncountable ballots, `2` wrong usage, `3` a tie decides it.

## Input

**List.** Everyone standing goes on the first line, so a misspelled name is caught and not counted as a new candidate.

```
candidates: Ana; Ben; Cy
8: Ana > Ben
6: Ben > Cy
Cy
2:
```

`8:` means eight identical ballots. `2:` with no names is two blank ballots. Lines starting with `#` are comments.

**Spreadsheet** (`--grid`). CSV or tab-separated cells, one column per candidate, ranks in the cells (`1`, `1st` or `1st choice`). In a Google Forms export only the `Question [Name]` columns are read.

## How it is tested

`npm test` runs 123 tests. Four kinds of evidence back the count:

1. **Elections worked out by hand**, including the textbook Tennessee capital example, checked round by round.
2. **A second counter.** [`test/oracle.js`](test/oracle.js) is a slow brute-force counter that shares no code with `src/`. Both count 3,000 random elections, and winners and exact chances must match.
3. **Rules that must always hold.** No vote appears or vanishes in any round. Reordering the ballots or the candidates, or multiplying every ballot by seven, changes nothing.
4. **Bugs added on purpose.** `npm run mutants` puts 31 small bugs into copies of the source, one at a time, and the suite must fail for each one. On its first run it found two gaps: no test noticed `ß` and `SS` being treated as different letters, or bad bytes being silently replaced. Both now have tests.

### Edge cases, and where they are tested

| Case | What happens | Test file |
| --- | --- | --- |
| Tie for last that changes the winner | Every possible winner, with exact chances | `count` |
| Tie for last that changes nothing | One winner, and the tie is still shown | `count` |
| Exactly half the votes | Not a majority | `count` |
| Ballots that run out of choices | Leave the majority total, shown each round | `count` |
| All ballots blank, or none | Refused | `count` |
| Candidate ranked twice, or two sharing a rank | Refused, with the line number | `list`, `grid` |
| Skipped rank (1 then 3) | Counted, because the order is clear, with a note | `grid` |
| Rank 0, -1, 1.0, `1th`, or above the number of candidates | Refused | `grid` |
| Row with too few or too many cells | Refused | `grid` |
| Two ranking questions in one export, or ranks as columns | Refused | `grid` |
| Unclosed or stray quote in a CSV | Refused, since repairing it can swallow ballots | `csv` |
| Names differing only by case, width, accents typed two ways, or invisible joiners | Treated as one name, so listing both is refused | `list` |
| Invisible characters or terminal codes in a candidate's name | Refused | `list` |
| Candidates called `__proto__`, `3` or `Dr: No` | Work normally | `list` |
| Counts of 0, 1.5, -3, 1,000 or 16 digits | Refused | `list` |
| Totals past the largest exact integer | Refused | `list` |
| Empty input, UTF-16, or a bad byte | Refused with a message | `cli` |
| 200,000 ballots | Counted | `cli` |
| Ties too numerous to follow | Says so and gives no winner | `count` |

## Main decisions

- **One stage per set of candidates.** The votes in a round depend only on who is still standing, not on the order the others left. Different tie-breaks therefore often meet again, and each stage is counted once. See [`src/count.js`](src/count.js).
- **Hopeless ties leave together.** If a tied group's votes added together are still below the next candidate, the whole group must go out, in any order. Without this shortcut, 28 candidates with no votes would create millions of stages. The brute-force counter does not use it, so the random tests check it.
- **Exact fractions.** Chances are kept as whole-number fractions, so a three-way tie is `1/3`.
- **One-ballot check.** Every distinct ballot is removed once and the election is counted again. If one ballot could change the result, the report says so.
- **One report for both.** The command line and the page show the same report object, so they cannot disagree.
- **No dependencies, no build tools.** Judges can read all the code that runs.

## Limits

- It counts single-winner instant runoff only, not multi-seat elections.
- Rules differ between organizations. Some break a tie by looking at earlier rounds, and some count skipped or shared ranks differently. Check your own rules first.
- It cannot tell whether someone voted twice or was allowed to vote.
- Letters that look alike in different alphabets, such as Latin `A` and Cyrillic `А`, are not detected as the same name.
- Candidate names cannot contain `;` or `>` or start with `#` in list format. Use a spreadsheet for those.
- At most 30 candidates and 10 million characters. In very large elections the one-ballot check is skipped, and the report says so.
- The page itself has no automated tests. The counter behind it does.

## How AI was used

This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up, slides and demo video. For this project there are no slides, and the video's narration is a computer voice (Kokoro). No AI runs inside the program.

All code was written after kickoff on 18 December 2026, and the commit history shows the build. The MIT license text is standard.
