const mongoose = require('mongoose');

const reviewHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, immutable: true },
  questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true, immutable: true },
  reviewedAt: { type: Date, required: true, immutable: true },
  // Legacy evidence establishes a study date, not a known review attempt.
  kind: { type: String, enum: ['review', 'legacy'], default: 'review', required: true },
  rating: { type: Number, enum: [1, 2, 3, 4] },
  isCorrect: { type: Boolean },
}, { timestamps: true });

reviewHistorySchema.index({ userId: 1, reviewedAt: -1 });
reviewHistorySchema.index({ userId: 1, questionId: 1, reviewedAt: 1 });

module.exports = mongoose.model('ReviewHistory', reviewHistorySchema);
