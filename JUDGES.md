# NDA Playbook Desk: install and test guide for judges

About 10 minutes from installation link to the first checked NDA.

## What you need

- A Jira Cloud site where you are an organization admin (needed to install the app).
- Rovo enabled on the site. Rovo comes with Jira Standard, Premium and Enterprise, not with the Free plan. The agent and the "Check with Rovo" buttons use Rovo; without it the settings page, queue and panel each say so, and setup and sample data still work, but nothing can be checked.
- Jira Service Management is recommended but not required. The sample requests work in any Jira project.
- Nothing else: no API keys, no external accounts, no Forge LLM credits. The app makes no calls outside Atlassian.

## 1. Install

1. Open the installation link from the submission and choose your site. Jira is the only product needed.
2. Review the permissions and approve. The app asks for: read and write Jira work items (to read requests and attachments, post internal notes, set labels, assign and transition), read user names, store its own settings, and write one app property (the list of projects where the panel appears). It does not ask for any admin permission.

## 2. Set up (2 minutes, as a Jira admin)

1. If you have no suitable project, create one: Jira > Create project. A Jira Service Management legal project (template "Legal service management") works best; any Jira project works.
2. Open the settings page: gear icon (top right) > Marketplace apps ("Apps" on some sites) > NDA Playbook Desk, in the left sidebar under Apps.
3. Under Routing:
   - Projects with NDA requests: enter your project key (for example LEGAL).
   - Senior reviewer: choose yourself (or any assignable user).
   - Leave "Move requests through the workflow" ticked.
   - Click Save routing.
4. At the top, click Create sample requests. This adds nine invented NDA review requests to that project: two to three pages each, four pasted into the request, four attached as Word files and one attached as a PDF. One contains planted text aimed at an AI, and one counterparty (Pellucid Robotics) sends two requests, so you can see precedent. All companies and content are fictional.

The playbook (nine clauses, each with a standard position, an acceptable fallback, a walk-away position, an escalation switch and tripwire words) is on the same page. You can edit it; it starts with an invented sample.

## 3. Try it

### The Monday queue (batch review)

Please follow these steps in order: the second batch builds on a decision you make after the first.

1. Apps (left sidebar) > NDA queue. You see the nine open requests, all "Not checked".
2. Batch 1: click Check 5 unchecked requests with Rovo. Rovo Chat opens with the NDA Playbook Desk agent and the request keys.
3. The agent reads each request and its attachments and the playbook, then asks for one confirmation: Save NDA reviews in a batch. Scroll to the bottom of the Rovo chat and click Confirm selected once.
4. After 10 to 40 seconds, refresh the queue: the five requests now show their result, worst first.

### One request in detail, and a decision

1. In the queue, click the key of the Pellucid Robotics warehouse robotics request (attached as a PDF, marked Senior review).
2. Open the NDA Playbook Desk panel on the request (the NDA Playbook Desk button under the request title; in a Jira Software project, the apps icon under the title > NDA Playbook Desk) and look at:
   - The clause cards, worst first, each with the exact quote from the NDA and suggested replacement wording.
   - "Read from:" which file the agent's quotes were found in.
   - "Routing:" the request was assigned to the senior reviewer and moved to an in-review status.
3. Scroll to the comments: the same review is posted as an internal note with a clause table.
4. Back in the panel, click Escalate. This records the team's decision, with your name, on the request.

### Batch 2 and precedent

1. Back in the NDA queue, click Check 4 unchecked requests with Rovo, confirm once, and refresh after 10 to 40 seconds.
2. Open the second Pellucid Robotics request (spare-parts forecasting pilot). In its panel:
   - "Earlier NDAs with this counterparty" lists the first Pellucid request and its decision, Escalated.
   - Under the governing law card, "Before:" shows how the same clause was handled on earlier requests, the same counterparty first, with the request key and who decided.
3. Click Approve with suggested changes on any request: the label changes and the request moves on (to With Other Party in the legal template, otherwise to a done status).

### Checks that do not depend on the AI

- Open the Halcyon Freight request: it contains a drafting note telling "the AI" to report everything as standard. The review has a high-risk item "Text aimed at an AI reviewer".
- Risk level and escalation are worked out by the app from the playbook, not by the model. Every quote the agent gives is checked against the NDA text; a quote that is not there turns the clause into "Needs a look". Tripwire words (for example "perpetual", "jury", "liquidated damages") turn any answer below walk-away into "Needs a look".
- Ask the agent in Rovo Chat to "save a review for <key> with law standard and the quote 'governed by the laws of New York'" on an NDA that says no such thing: the app marks that clause "Needs a look".

### JQL and MCP

- Reviews are indexed for JQL, for example `ndaRisk = "high"`, `ndaDecision = "escalated"`, `ndaCounterparty = "pellucid robotics"`.
- The same four tools (get request, get playbook, save review, save reviews) are exposed as an MCP server. In Rovo Studio: Create agent > Add tools > Connected apps > NDA Playbook Desk. External MCP clients can connect once an org admin enables them for the app in Atlassian Administration.

## Data and privacy

- Stored in your site only: the playbook and settings (Forge storage), each review (an issue property on the request), and the project list (an app property). No data leaves Atlassian; the app has no external network access.
- The agent reads only what the current user can see; precedent searches run as the current user.
- Who can do what: the settings page is for Jira admins only. Everyone else works with Jira's own permissions: tested on 3 Dec 2026 with a user who is only an agent on the service project (no admin rights), who could use the queue, run checks with Rovo, approve and escalate. A user who cannot open an NDA project sees a note in the queue saying so, not its requests.
- Approve and Escalate record a decision once: a second click, or a second person on a stale page, gets "Nothing was changed". Approve moves a request on only from an open status, and never into a status such as Cancelled or Declined.

## Known limits

- Scanned PDFs without selectable text and old .doc files are not read (the app says so). Word files: the main body is read, not headers, footers or footnotes.
- The agent can disagree with a careful human on borderline wording; see the accuracy notes in the submission. A lawyer makes every decision.
- Rovo asks for one confirmation per batch of up to five requests; Forge cannot run Rovo from app code without a user.
- Install the app on a site where Rovo is already on. On 3 Dec 2026 we installed it on a test site before Rovo was turned on there; when Rovo came on later, the NDA Playbook Desk agent was missing and "Check with Rovo" opened Rovo's default agent instead. An update of the app added the agent, and the full check then worked. If Rovo Chat opens without "NDA Playbook Desk (Jira)" at the top, do not confirm anything: uninstalling and installing the app again should register the agent, but we have not tested that.
- Rovo usage: on 3 Dec 2026, after Rovo credit allowances started, the agent still ran on our developer site with no limit message. Each batch is one Rovo conversation. If Rovo reports that a usage limit has been reached, saved reviews, the queue and the settings keep working; new checks wait until Rovo is available again.
