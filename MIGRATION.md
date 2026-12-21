# Account ownership and review history

## Before deployment

MongoDB Atlas or another transaction-capable MongoDB deployment (replica
set or sharded cluster) is required for review progress and review history
to commit together. A standalone MongoDB process does not support these
transactions. Configure `MONGODB_URI` locally; never commit its value.
Back up the database before running a migration.

## Restore pre-authentication learning records

This migration is ONLY for an existing account that genuinely owns every
previously unassigned subject and question. Register or identify that
account first. The script never assigns an already-owned record to a
different user, and stops if there are orphaned or conflicting questions.

From the backend directory, preview using the actual account email:

```bash
node scripts/migrateLegacyOwnership.js --email you@example.com
```

Review the displayed counts. Only after confirming ownership and a backup,
pause writes to the application and run:

```bash
node scripts/migrateLegacyOwnership.js --email you@example.com --apply
```

The migration runs in a database transaction, sets the missing owner, and
recalculates question counts for that account. The dry run is read-only.
Repeating a completed migration does not reassign any owned records.

## Review history

Each new review saves its rating, result and timestamp in ReviewHistory
in the same transaction as the question's review update. Statistics group
these dates in UTC. Existing lastReviewed dates count as evidence of
activity but cannot establish the original number of attempts or recover
dates that were overwritten before this release.

## Existing sessions

The auth model now uses `revokedAt`, matching middleware and controllers.
Earlier sessions whose revocation update was discarded cannot be reliably
identified by the renamed schema. If required, explicitly revoke old
sessions via database maintenance (this signs affected devices out).

## Idempotent quiz review submissions

Update the backend and mobile app together; deploy the backend first and
start a fresh quiz on the updated app. Older apps that omit the required
reviewId will receive HTTP 400 when submitting a review.

Both GET /api/questions/quiz and GET /api/questions/daily return a new
UUID v4 reviewId for each item, including fallback questions. Keep this
ID and the original answer/rating unchanged when retrying an uncertain
request. The PATCH /api/questions/:id/review body now includes reviewId.

- First accepted attempt: HTTP 200, replayed: false.
- Same account, ID, question, rating and optional isCorrect: HTTP 200,
  replayed: true, with current question progress but no extra review.
- Same account and ID with different request fields: HTTP 409.
- Missing or invalid ID: HTTP 400.

The partial unique index unique_review_attempt_per_user on ReviewHistory
covers new keyed rows, without requiring changes to old history. Server
startup explicitly awaits index creation, even if autoIndex is disabled.
Confirm this index exists in the deployment before accepting traffic.
The ID is not an authorization credential: normal user ownership checks
still apply. Pending retries live in the active quiz screen, not in
durable offline storage.

### Verify against your development database

Obtain a quiz question and its reviewId, then send the same authenticated
PATCH request twice (also try two simultaneous identical PATCH requests).
Only one review row and one counter increment should be recorded; both
responses should succeed, with one replayed response. Change the rating
while keeping reviewId and confirm HTTP 409. Start a new quiz and confirm
a fresh ID accepts a new review. Test the mobile Retry review control by
interrupting the connection during submission.

The Node tests use mocked database transactions; they do not replace
this live replica-set test.
