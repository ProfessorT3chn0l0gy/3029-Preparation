# EET 127 · NOCTI 3029 Study Arena

The student site runs on GitHub Free in a public Pages repository. It includes both 225-question exams and the visuals. Cloudflare Workers Free handles sign-in and instructor reports. D1 Free stores the private roster, attempts, and active time. Use an account showing **Workers Free** with no payment method for this classroom. This project uses the included github.io and workers.dev addresses. The deployment commands create no subscriptions.

Start with [the $0 instructor setup guide](GitHub_Setup_Guide.pdf). It includes a Windows walkthrough, Git commands and a two-device check.

## Publish on the free plans

1. Publish the extracted project to a public GitHub Free repository named `nocti-3029`, on `main`. Select **Settings → Pages → Source → GitHub Actions**.
2. Use a Cloudflare account on Workers Free with no card. If your existing account has paid Workers, use a separate free account. In the dashboard, create one D1 database named `vtl-3029-classroom`. Copy the account ID and D1 database ID. Choose a free workers.dev subdomain in Workers & Pages if prompted.
3. Install Node 24 on Windows. In the project folder run the commands below. The configuration prompt asks for the two IDs and the full student URL, e.g. `https://YOUR-ACCOUNT.github.io/nocti-3029/`. Sign in to the same free account. The password command is where you type your private instructor password.

```powershell
npm.cmd ci
npm.cmd run class:configure
npx.cmd wrangler login
npm.cmd run class:publish
npm.cmd run class:pin-key
npm.cmd run class:password
```

4. Copy the Worker HTTPS URL printed by the publish command. Open its `/healthz` page and confirm **Ready**. In GitHub **Settings → Secrets and variables → Actions → Variables**, create a repository variable named `ARENA_API_URL` containing the Worker origin, e.g. `https://vtl-3029-classroom.YOUR-SUBDOMAIN.workers.dev`. Then run **Actions → Publish 3029 classroom → Run workflow → main**.
5. Give students the GitHub Pages URL. Backend credentials and student data live outside the public repository. The login round trip uses a short-lived, single-use code. The instructor pixel opens the credential form on the Worker.

GitHub Pages updates after pushes to main. When the class service code or migrations change, run `npm.cmd run class:publish` from the same project directory using the existing database. Keep `PIN_KEY` in the Worker's secrets. The initialization command keeps an existing key. If your Pages URL changes, rerun the configuration and publish steps with the same account ID and D1 database ID.

## Free limits

Cloudflare currently includes 100,000 dynamic Worker requests per day, 5 million D1 rows read per day, and 100,000 D1 rows written per day on Workers Free. Daily quotas reset at midnight UTC. Exhausting a daily allowance can interrupt sign-in, saving, or reports until reset. The saved data stays in D1. After service resumes, reopen the attempt and confirm the question count before continuing. Storage limits require freeing space and do not reset daily. GitHub Pages also has bandwidth and usage limits. The workflow uses a standard Linux GitHub-hosted runner and one-day Pages artifact retention. A free plan is an account choice; the app cannot change or verify a host's billing plan. Keep billing and plan upgrades disabled for the classroom.

[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) · [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) · [D1 Free pricing and quotas](https://developers.cloudflare.com/d1/platform/pricing/)

## Instructor access

Click the single bottom-left pixel on the student workspace, or privately bookmark `/instructor/` on your class service. In **Manage student access**, assign a unique 2–16 digit student number, class section, and a 4–12 digit PIN. Keep the mapping from numbers to names offline. Students reuse their pair on each device. Resetting a PIN preserves attempts and ends existing sessions.

**Class roster** shows progress, attempts, latest rehearsal score, last activity, and estimated active time. Select a student for attempt history, elapsed time, and first-answer strengths and weaknesses. Select an attempt to see individual responses. **First-answer analysis** counts only the first submitted response for each student and question across attempts. Filter by section to narrow the dashboard and its CSV exports. Open student-number columns as text in Excel to preserve leading zeroes.

Active time counts focused study, answering, and feedback review. It pauses for background tabs, lost focus or about five minutes of inactivity. Elapsed time tracks the interval between the start and completion or most recent saved answer. A student who steps away may accumulate elapsed time while active time pauses. The two full-length modes use all 225 questions; targeted drills are shorter.

## Local preview

With Node 24, copy `.env.example` to `.env` and enter a private test instructor password. Run `npm start` and open `http://localhost:8787/`. The same-origin preview includes sign-in and a local database. Run `npm test` for automated checks covering 225-question plans, duplicate submissions, timed activity, instructor access, first-answer reports, exports, Pages sign-in and cross-device resume after restarting a disk-backed service. No npm package installation is required. Keep private credentials, real student records, and CSV exports outside source control.
