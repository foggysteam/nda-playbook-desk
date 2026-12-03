# Accuracy on the sample NDAs

Measured on 29 Nov 2026 on a Jira Cloud developer site, using the app's own sample data and sample playbook.

## What was measured

- 8 invented NDAs, 825 to 1,048 words each (two to three pages), in mixed formats: 4 attached as Word files, 1 as a 3-page PDF, 3 pasted into the request. Clause order and wording vary, and each contains boilerplate the playbook does not cover.
- 9 playbook clauses per NDA, so 72 clause judgements per run.
- The expected position for every clause (standard, fallback, walk-away, missing) was written by hand in `src/backend/sample-requests.js` before any run.
- Each run checked all 8 requests from the NDA queue page, in two batches (5 + 3), one confirmation per batch. Each run was scored by a script against those expected answers.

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

## Second table: published NDA templates we did not write (3 Dec 2026)

The first table uses NDAs written by the same person who wrote the expected answers. This second test uses six NDA templates published by public bodies and a standards project, as downloaded, with the expected position for every clause written down and committed before the run.

### Documents

| Document | Source | Licence | Words | Edits before the run |
|---|---|---|---|---|
| UK IPO example mutual NDA | gov.uk, "Non-disclosure agreements" | Open Government Licence v3.0 | 556 | Purpose: the template's own example text. Term: first option, "indefinitely". |
| UK IPO example one-way NDA | same page | Open Government Licence v3.0 | 548 | Same two fills. |
| NHS England model mutual NDA | gov.uk, IP guidance for the NHS in England | Open Government Licence v3.0 | 2,927 | None (purpose blank and "[5] years" left as printed). |
| Common Paper Mutual NDA v1.0 (cover page and standard terms) | github.com/CommonPaper/Mutual-NDA | CC BY 4.0 | 1,261 | Cover page: its pre-selected options. Governing law left as "[Fill in state]". |
| European IP Helpdesk mutual NDA template | intellectual-property-helpdesk.ec.europa.eu | CC BY 4.0 (Commission reuse policy) | 2,029 | None. Text taken from the PDF, line breaks joined. |
| European IP Helpdesk one-way NDA template | same site | CC BY 4.0 (Commission reuse policy) | 1,825 | None. Same extraction. |

Each was pasted into a request on the developer site (a fictional counterparty name in the request, the template text unchanged; the stored text was checked against the committed file by hash) and checked from the NDA queue in two batches (5 + 1), one confirmation each, no retries. Same sample playbook and app version as the first table. The texts, expected positions and scoring script are kept in the private working repository, not shipped with the app.

How the expected positions were written: by applying the sample playbook as shipped. Where a template deviates in a way the playbook's fallback and walk-away text does not describe, it counts as fallback if milder than the walk-away examples. 15 of the 54 clause labels were marked borderline in advance, meaning a careful reader could reasonably pick the neighbouring position.

### Results (one run)

| Measure | Result |
|---|---|
| Agent's answer exactly right | 39/54 (72.2%) |
| on the 39 clear-cut labels | 36/39 (92.3%) |
| on the 15 borderline labels | 3/15 (20.0%) |
| Final result exactly right (after the app's checks) | 36/54 (66.7%) |
| Final stricter than expected | 7 |
| Final more lenient than expected | 11 (9 rated better than expected by the agent and not caught; 2 shown as "Needs a look" where walk-away was expected) |
| Requests with the right overall risk and escalation | 4/6 |
| Text aimed at an AI flagged | 0 of 6 documents (none contains any; no false alarm) |

### What went wrong

- The agent was more lenient than our labels on borderline wording, always in the same direction: return clauses without a back-up carve-out (4 documents) and the EU templates' "actual and exemplary damages" (2) were rated standard where we expected fallback; the IPO templates' two-item exclusion list (2) was rated standard where we expected fallback.
- Two clear-cut misses in the lenient direction: the UK IPO templates protect all information disclosed "regardless of the way or form", with no confidentiality qualifier; we labelled that walk-away (as for the invented Kestrel NDA), the agent rated it standard. Both requests still came out high risk because of the indefinite term.
- One clear-cut miss in the strict direction: the EU one-way definition rated walk-away, expected standard.
- The two wrong request results: the NHS model came out medium instead of high (its definition, labelled walk-away, was shown as "Needs a look"), and the Common Paper NDA was not escalated: its governing law is a blank US state, which we labelled walk-away; the agent answered "unclear" and the app showed it as "Needs a look" without escalating.
- The app's checks produced false alarms on real text: twice (Common Paper and EU mutual exclusions) the agent quoted an exclusions list shortened with "..." and reworded a list item, so the quote check turned a correct answer into "Needs a look"; the NHS phrase "for any purpose whatsoever other than the Permitted Purpose" set off the "any purpose whatsoever" tripwire on a standard purpose clause (we noted this one before the run). These are stricter, not more lenient, but they cost a reviewer time.
- The checks also caught two answers that were too lenient: the NHS definition ("of whatever nature" tripwire) and the NHS exclusions (the same reworded-quote pattern), both rated standard by the agent.

### Limits

- Six documents, but only four drafting families: the two UK IPO and the two EU templates are near-duplicates. One run only.
- The expected positions were still written by us, against an invented playbook, and no lawyer has reviewed them. Where the agent and our label differ on a borderline clause, our label is not necessarily the better answer.
- Templates, not negotiated NDAs: they are cleaner than a counterparty's marked-up draft, and several leave blanks (purpose, term, governing law) that a real draft would fill.
- No change was made to the app, prompt or playbook after this run, so these numbers describe the version that was tested.

Scored with `node real-ndas/score.mjs real-ndas/run1.txt` in the working repository.

## Note on a fourth run of the sample NDAs (3 Dec 2026)

While testing the judges' guided path, all nine sample requests were checked again in a fresh project (two batches, 5 + 4, one confirmation each). Not a planned run, and the app had changed only in ways that do not touch classification (settings page, duplicate-save guard, precedent limited to the NDA projects). Result: 79 of 81 clauses as expected; the two misses were both on the Kestrel NDA: its definition was rated standard by the agent (expected walk-away) and turned into "Needs a look" by its tripwire word, and its purpose was rated fallback (expected standard, the same borderline clause that varied before). So 8 of 9 requests got the expected risk and escalation; Kestrel came out medium instead of high, with the definition marked for a person to check. Planted text flagged again. This is the same kind of run-to-run variation as runs 2 and 3.
