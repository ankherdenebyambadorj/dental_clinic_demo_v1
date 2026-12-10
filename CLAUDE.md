@AGENTS.md

## Notes for Claude Code (these win over AGENTS.md where they conflict)
- I work in a cloud session. There are no real Supabase keys here and supabase.co is not reachable. Never ask me to paste keys or passwords in chat.
- Where a prompt says "Secrets", read the same names from process.env and list them in .env.example. A missing variable is expected in development: do not stop. Fail with a clear Mongolian message only when NODE_ENV=production.
- Develop and run database tests on local PostgreSQL 16 (start it with: service postgresql start) with fake data. Supabase-only objects (the auth schema, auth.uid(), storage) are stubbed in a test-only SQL file so every migration runs on plain PostgreSQL 16.
- Write Supabase Auth and Storage code behind small interfaces with a fake implementation for tests. I will check real Google sign-in and file upload on the deployed app and send you the errors.
- Migrations in supabase/migrations/ run in file-name order. I paste them into the Supabase SQL editor myself.
- Playwright: use the installed Chrome (CHROME_PATH) instead of downloading browsers.
- One branch and one pull request per prompt. Never commit .env or any key.
- Talk to me in Mongolian Cyrillic. Code, comments and commits are English.
