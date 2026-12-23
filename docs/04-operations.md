# Operations

The live demo is one Docker container on Render, described by [`render.yaml`](../render.yaml). Merging to `main` deploys it once the checks pass.

## The site is down

1. Open `/api/health` on the site. A slow first answer usually means the free instance was asleep.
2. In the Render dashboard, read the service's **Logs** and **Events**. Server errors are logged as JSON with a `requestId` and a stack.
3. If a deploy caused it, roll back.

## Rolling back

1. Render dashboard → the service → **Deploys** → **Rollback** next to the last good deploy.
2. A rollback turns automatic deploys off. Revert the bad commit through a pull request, then turn automatic deploys back on.

## The AI quota is used up

Local commands, the simulator, sharing and export keep working; only AI commands, the interview and AI review stop.

- Daily quotas reset at midnight: Gemini on Pacific time, Groq and Archie's own caps on UTC.
- `ARCHIE_DAILY_CAP` limits all AI calls per day and `ARCHIE_VISITOR_DAILY_CAP` limits one visitor. Change them in the service's environment.
- Real provider limits are shown at aistudio.google.com/rate-limit and console.groq.com/settings/limits.
- If someone is abusing the demo, set `ARCHIE_ACCESS_CODE`.

## Rotating keys

1. Create a new key at the provider (Google AI Studio or the Groq console).
2. Replace `GEMINI_API_KEY` or `GROQ_API_KEY` in Render's environment and save, which redeploys.
3. Check that an AI command works, then delete the old key.

A key that may have leaked: delete it first, then do the steps above.

## Restoring boards

Boards live only in the visitor's browser; the server has no copy.

- **Download all boards** on the home page saves every design to one file. Chat and history are not in it.
- **Open saved board** restores that file. It always adds new boards and never overwrites.
- Without a backup, a cleared browser's boards are gone. A share link someone kept still opens that snapshot.
