**Tracks:** FRONTIER//26: SHIP. GenHacks: Open. ConstructEd 2026: App/Software Development · Explain and Explore.

**Also entered in:** Code Olympics Winter Championship 2026, the event it was built for (December 18–21, 2026).

## The problem
In November 2021, a city council race in Portland, Maine, ended in an exact tie after the ranked-choice rounds: [8,529 votes each](https://www.bangordailynews.com/2021/11/03/portland/portland-at-large-council-race-ends-in-a-tie-between-2-candidates-city-says). The winner's name was drawn from a bowl. [A recount then gave the seat to the other candidate](https://bangordailynews.com/2021/11/10/news/portland/roberto-rodriguez-officially-wins-portlands-at-large-council-race/).

That draw was held in public. Ties can also happen earlier. In ranked-choice voting, the last-placed candidate goes out each round and their votes move on. If two candidates tie for last, somebody has to pick who goes, and that pick can decide the election. Maine law says such a tie is [decided by lot and written down](https://legislature.maine.gov/statutes/21-A/title21-Asec723-A.html). A small counting script may just follow list order and never mention it.

Small votes are where ties are most likely: a student council, a club president, a class choosing a project. The people running them often work from a spreadsheet, with no rule for ties written down.

## What it does
Dead Heat counts ranked ballots in your browser. When candidates tie for last, it follows every way the tie could break and tells you one of two things:

- **The tie does not matter.** The same person wins either way.
- **The tie decides it.** Here is every possible winner, the rounds that lead to each, and their exact chance if ties are drawn by lot.

It also:

- reads a Google Forms export as it is, or a simple typed list
- refuses unclear ballots and names the line and the problem, so nothing is guessed
- checks whether taking away a single ballot would change the result
- runs on the command line too, with the same report

## Who it helps, and how a class could use it
**Who:** teachers, students and club officers who run small elections.

**The learning problem:** ranked-choice voting sounds like a simple recipe: drop the last candidate, move the votes, repeat. The recipe hides the hard step, which is what to do when there is no single last candidate. It is easy to trust whatever a program prints without asking how it got there. More people will need to understand this: [Seattle holds its first ranked-choice primary in August 2027](https://kingcounty.gov/en/dept/elections/ranked-choice-voting-in-seattle).

**A 20-minute lesson idea:**

1. Open "A clear win" and predict the winner from round 1. Memphis leads, and still loses.
2. Open "A tie that decides it". Before reading the result, decide who should go out, and why.
3. Read both outcomes. Ana leads round 1 and loses in both.
4. Change one ballot and see whether the result moves.
5. Discuss: what is a fair way to break a tie, and who should get to choose it?

**How I would check that it works:** before and after the lesson, ask students to count a short election that has a tie for last, and score whether they notice the tie and say how they broke it. I have not tested it with a class yet.

## How it was built
- **JavaScript with no dependencies.** The page and the command line share one counter and one report.
- **Grouped by who is still standing.** The votes in a round depend only on who is left, so tie-breaks that lead to the same place are counted once.
- **Exact fractions.** A three-way tie is 1/3, with no rounding.
- **Private.** Ballots stay in the browser tab. Nothing is uploaded.

## How it was tested
- **123 tests** run with `npm test`.
- **3,000 random elections** are counted twice, once by Dead Heat and once by a slow brute-force counter that shares no code with it. Winners and exact chances must match.
- **31 small bugs planted on purpose** (`npm run mutants`). The tests catch all 31.
- **364 more runs** with empty, broken, huge or random input on the command line. No crash and no hang ([the script](https://github.com/aayush10shah-tech/dead-heat/blob/media/hostile-check.mjs)).

## Challenges
Following every tie can explode. Without a shortcut, 28 candidates with no votes would create millions of stages. Two ideas prevent that: count each group of remaining candidates once, and drop a tied group together when its votes combined still can't catch the next candidate.

Planting bugs also found two gaps in the tests: nothing noticed `ß` and `SS` being treated as different letters, or damaged bytes being silently replaced. Both now have tests.

## Limits
- It counts single-winner elections only.
- Rules differ between organizations, so check your own first. Some break ties by looking at earlier rounds.
- It cannot tell whether someone voted twice or was allowed to vote.
- Very large sets of tied candidates are refused, with a message, instead of guessed.

## What's next
- A choice of tie-breaking rules, so a club can match its own bylaws
- A printable count sheet to pin up after a vote
- A trial with a real class or club election

## AI statement
This project was made by Aayush Shah with the assistance of Claude Code. Claude was used to propose the idea, write the code and test features, and draft the write-up and demo video. The app itself uses no AI. The video's narration is a computer voice (Kokoro).
