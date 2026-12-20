// Dry-run by default. See MIGRATION.md before applying to a database.
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Subject = require('../models/Subject');
const Question = require('../models/Question');

function parseArgs(args) {
  const emailIndex = args.indexOf('--email');
  const email = args[emailIndex + 1]?.trim().toLowerCase();
  if (emailIndex < 0 || !email || !email.includes('@')) {
    throw new Error('Usage: node scripts/migrateLegacyOwnership.js --email YOUR_EMAIL [--apply]');
  }
  return { email, apply: args.includes('--apply') };
}

async function migrationPlan(userId, session) {
  // Raw collection operations intentionally bypass the immutable userId
  // schema rule only for this explicit maintenance script.
  const options = { session, projection: { _id: 1, userId: 1 } };
  const subjects = await Subject.collection.find({
    $or: [{ userId: null }, { userId }],
  }, options).toArray();

  const allowedIds = subjects.map((s) => s._id);
  const unownedIds = subjects.filter((s) => s.userId == null).map((s) => s._id);

  const orphanQuestions = await Question.collection.countDocuments({
    userId: null,
    subjectId: { $nin: allowedIds },
  }, { session });

  const conflictingQuestions = await Question.collection.countDocuments({
    subjectId: { $in: unownedIds },
    userId: { $exists: true, $nin: [null, userId] },
  }, { session });

  const unownedQuestions = await Question.collection.countDocuments({
    userId: null, subjectId: { $in: allowedIds },
  }, { session });

  return { allowedIds, unownedIds, unownedQuestions, orphanQuestions, conflictingQuestions };
}

function assertSafe(plan) {
  if (plan.orphanQuestions || plan.conflictingQuestions) {
    throw new Error(
      'Migration stopped: found orphaned questions or conflicting ownership. Resolve them manually; no data was assigned.'
    );
  }
}

function printPlan(plan) {
  console.log(JSON.stringify({
    unownedSubjects: plan.unownedIds.length,
    unownedQuestions: plan.unownedQuestions,
    orphanQuestions: plan.orphanQuestions,
    conflictingQuestions: plan.conflictingQuestions,
  }, null, 2));
}

async function main() {
  const { email, apply } = parseArgs(process.argv.slice(2));
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');

  await mongoose.connect(process.env.MONGODB_URI);
  const user = await User.findOne({ email }).select('_id').lean();
  if (!user) throw new Error('No account found for the specified email');

  const plan = await migrationPlan(user._id);
  printPlan(plan);
  assertSafe(plan);

  if (!apply) {
    console.log('Dry run only: no database writes. Add --apply only after checking the counts and backup.');
    return;
  }

  const result = await mongoose.connection.transaction(async (session) => {
    const fresh = await migrationPlan(user._id, session);
    assertSafe(fresh);

    const subjectResult = await Subject.collection.updateMany(
      { _id: { $in: fresh.unownedIds }, userId: null },
      { $set: { userId: user._id } }, { session }
    );

    const questionResult = await Question.collection.updateMany(
      { userId: null, subjectId: { $in: fresh.allowedIds } },
      { $set: { userId: user._id } }, { session }
    );

    // Recalculate counts for this account after ownership is established.
    for (const subjectId of fresh.allowedIds) {
      const questionCount = await Question.collection.countDocuments(
        { userId: user._id, subjectId }, { session }
      );
      await Subject.collection.updateOne(
        { _id: subjectId, userId: user._id },
        { $set: { questionCount } }, { session }
      );
    }

    return { subjectsAssigned: subjectResult.modifiedCount, questionsAssigned: questionResult.modifiedCount };
  });

  console.log('Migration committed:', result);
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  }).finally(() => mongoose.disconnect());
}

module.exports = { parseArgs, migrationPlan, assertSafe };
