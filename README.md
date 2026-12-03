# NDA Playbook Desk

A Forge app for Jira, built for Atlassian Codegeist 2026.

In-house legal teams get a steady queue of NDA review requests. NDA Playbook Desk adds a Rovo agent, an NDA queue, an issue panel and a settings page to Jira. The agent reads each request and its Word, PDF or text attachments, compares every clause with the team's editable playbook and saves a clause-by-clause review. The app then checks the work: every quote must appear in the NDA, tripwire words and text aimed at an AI reviewer are flagged, risk and escalation are worked out from the playbook (not by the model), walk-away terms are assigned to a senior reviewer, and earlier requests show how the same clause was handled before.

Not legal advice. The legal team makes every decision. All sample companies and NDA content are invented.

## Install and try it

- Requirements: a Jira Cloud site with Rovo enabled (Rovo comes with Jira Standard and above, not the Free plan); you need to be an org admin to install. No API keys, external accounts or Forge LLM credits.
- Step-by-step guide, including sample data: [JUDGES.md](JUDGES.md).

## Develop

```
npm install
npm test
forge deploy
forge install
```

## Privacy

NDA Playbook Desk does not collect, send or store any data outside the customer's own Atlassian site.

- What it stores, all inside the customer's Atlassian site: the playbook and settings (Forge storage), each review (an issue property on the Jira request), and the list of NDA projects (a Jira app property).
- What it reads: the Jira requests and attachments the current user can already see, only when a user asks for a check.
- No external network calls: the app has no egress permissions, no analytics and no tracking.
- The developer receives no customer data and has no access to the customer's site.

## Support

Questions or problems: open an issue on this repository.
