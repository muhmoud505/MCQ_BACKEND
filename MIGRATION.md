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
