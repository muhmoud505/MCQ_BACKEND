// Use UTC day boundaries consistently for storage, grouping and streaks.
// A future timezone preference can change this convention explicitly.
const dayKey = (date) => date.toISOString().slice(0, 10);

function shiftDay(date, days) {
  const shifted = new Date(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted;
}

function summarizeStudyActivity(history, legacyDates, now = new Date()) {
  const days = new Map();

  for (const record of history) {
    const count = record.reviewCount || 0;
    days.set(record._id, {
      count,
      legacy: Boolean(record.hasLegacy),
    });
  }

  // Old questions can establish that a study day occurred. We never
  // invent the number of attempts from a lastReviewed timestamp.
  for (const { _id: date } of legacyDates) {
    if (!date) continue;
    const existing = days.get(date);
    if (!existing) days.set(date, { count: 0, legacy: true });
    else if (existing.count === 0) existing.legacy = true;
  }

  let date = new Date(now);
  if (!days.has(dayKey(date))) date = shiftDay(date, -1);

  let streak = 0;
  while (days.has(dayKey(date))) {
    streak += 1;
    date = shiftDay(date, -1);
  }

  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = dayKey(shiftDay(now, index - 6));
    const entry = days.get(date);
    return {
      date,
      count: entry?.count || 0,
      studied: Boolean(entry),
      hasLegacyEvidence: entry?.legacy || false,
    };
  });

  return { streak, weeklyActivity };
}

module.exports = { summarizeStudyActivity, dayKey };
