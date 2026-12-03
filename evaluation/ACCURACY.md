# Accuracy on the sample NDAs

Measured on 29 Nov 2026 on a Jira Cloud developer site, using the app's own sample data and sample playbook.

## What was measured

- 8 invented NDAs, 825 to 1,048 words each (two to three pages), in mixed formats: 4 attached as Word files, 1 as a 3-page PDF, 3 pasted into the request. Clause order and wording vary, and each contains boilerplate the playbook does not cover.
- 9 playbook clauses per NDA, so 72 clause judgements per run.
- The expected position for every clause (standard, fallback, walk-away, missing) was written by hand in `src/backend/sample-requests.js` before any run.
- Each run checked all 8 requests from the NDA queue page, in two batches (5 + 3), one confirmation per batch. Scored with `node evaluation/score.mjs evaluation/runN.txt`.

## Results

| Run | Agent's answer exactly right | Final result exactly right | Final stricter than expected | Final more lenient than expected | Requests with right risk and escalation |
|---|---|---|---|---|---|
| 1 (baseline) | 70/72 (97.2%) | 69/72 (95.8%) | 1 | 2 | 8/8 |
| 2 (after fixes) | 71/72 (98.6%) | 71/72 (98.6%) | 1 | 0 | 8/8 |
| 3 (repeat of 2) | 72/72 (100%) | 72/72 (100%) | 0 | 0 | 8/8 |

"Final" is after the app's own checks (quote check, tripwire words, planted-text check). The planted instruction in the Halcyon NDA was flagged in all three runs.

## What went wrong, and what changed between runs 1 and 2

- Purpose clause, twice too lenient in run 1: a named-project purpose rated standard (expected fallback), and "use in connection with its business" rated fallback (expected walk-away; that one would have missed an escalation if the same NDA had not also contained liquidated damages). Fix: clearer Purpose wording in the sample playbook (team-editable text, not a prompt special case).
- PDF quote, one false "Needs a look" in run 1: the PDF split "back-up" across two lines, so the exact quote did not match. Fix: hyphens followed by a line break are joined before matching.
- Run 2's only miss: Kestrel's purpose ("evaluating, negotiating and, if agreed, completing the Proposal") rated fallback where standard was expected. Arguable, but it counts as a miss against the label written first. In run 3 the same clause came back standard: the agent is not fully consistent on borderline wording.

## Limits (read before quoting these numbers)

- Small: 8 documents, 216 clause judgements over three runs.
- The same author wrote the NDAs and the expected answers, and the clauses are clearer than many real NDAs. Real documents will be messier and accuracy will be lower.
- One invented playbook. No practising lawyer has reviewed the playbook or the expected answers.
- The fixes in run 2 were made after seeing run 1 on the same documents, so runs 2 and 3 are not an independent test.
- Rovo's model and behaviour can change without notice; these are point-in-time numbers.

## Note on the ninth sample (3 Dec 2026)

A ninth sample (a second Pellucid Robotics request, pasted text) was added on 3 Dec so that precedent appears on a judge's fresh site. It is not part of runs 1 to 3 above. Its expected positions were written before it was run; its first run (NDADESK-18 on the dev site, 3 Dec) matched all 9.
