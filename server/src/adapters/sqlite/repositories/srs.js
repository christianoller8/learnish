// SrsRepository over SQLite (Leitner cards and their review log).

const cardFromRow = (row) => ({
  id: row.id,
  kind: row.kind,
  refId: row.ref_id,
  box: row.box,
  dueDay: row.due_day,
  retired: row.retired === 1,
  lapses: row.lapses,
  reviews: row.reviews,
  createdAt: row.created_at,
  lastReviewedAt: row.last_reviewed_at,
});

/**
 * @param {import('../driver.js').Db} db
 * @returns {import('../../../ports/srs.js').SrsRepository}
 */
export function createSrsRepository(db) {
  const byKey = (kind, refId) => db.prepare('SELECT * FROM srs_card WHERE kind = @kind AND ref_id = @refId').get({ kind, refId });
  return {
    get(kind, refId) {
      const row = byKey(kind, refId);
      return row ? cardFromRow(row) : null;
    },
    getById(id) {
      const row = db.prepare('SELECT * FROM srs_card WHERE id = @id').get({ id });
      return row ? cardFromRow(row) : null;
    },
    upsert(card) {
      const existing = byKey(card.kind, card.refId);
      if (!existing) {
        db.prepare(
          `INSERT INTO srs_card (kind, ref_id, box, due_day, retired, lapses, reviews, created_at, created_day, last_reviewed_at)
           VALUES (@kind, @refId, @box, @dueDay, @retired, @lapses, @reviews, @createdAt, @createdDay, @lastReviewedAt)`,
        ).run({
          kind: card.kind, refId: card.refId, box: card.box, dueDay: card.dueDay, retired: card.retired ?? false, lapses: card.lapses ?? 0,
          reviews: card.reviews ?? 0, createdAt: card.createdAt, createdDay: card.createdDay, lastReviewedAt: card.lastReviewedAt ?? null,
        });
      } else {
        db.prepare(
          `UPDATE srs_card SET box = @box, due_day = @dueDay, retired = @retired, lapses = @lapses, reviews = @reviews, last_reviewed_at = @lastReviewedAt
           WHERE id = @id`,
        ).run({
          id: existing.id,
          box: card.box,
          dueDay: card.dueDay,
          retired: card.retired ?? existing.retired === 1,
          lapses: card.lapses ?? existing.lapses,
          reviews: card.reviews ?? existing.reviews,
          lastReviewedAt: card.lastReviewedAt === undefined ? existing.last_reviewed_at : card.lastReviewedAt,
        });
      }
      return cardFromRow(byKey(card.kind, card.refId));
    },
    listDue(kind, today, limit) {
      return db.prepare(
        'SELECT * FROM srs_card WHERE kind = @kind AND retired = 0 AND due_day <= @today ORDER BY due_day, box, id LIMIT @limit',
      ).all({ kind, today, limit }).map(cardFromRow);
    },
    summary(kind, today) {
      const row = db.prepare(
        `SELECT COUNT(*) AS total, COALESCE(SUM(retired = 0 AND due_day <= @today), 0) AS due, COALESCE(SUM(retired), 0) AS retired
         FROM srs_card WHERE kind = @kind`,
      ).get({ kind, today });
      return { total: row.total, due: row.due, retired: row.retired };
    },
    countCreatedOn(kind, day) {
      return db.prepare('SELECT COUNT(*) AS n FROM srs_card WHERE kind = @kind AND created_day = @day').get({ kind, day }).n;
    },
    insertReview(r) {
      return db.prepare(
        `INSERT INTO srs_review (card_id, kind, grade, box_before, box_after, reviewed_at, day_key)
         VALUES (@cardId, @kind, @grade, @boxBefore, @boxAfter, @reviewedAt, @dayKey)`,
      ).run({ cardId: r.cardId, kind: r.kind, grade: r.grade, boxBefore: r.boxBefore, boxAfter: r.boxAfter, reviewedAt: r.reviewedAt, dayKey: r.dayKey }).lastInsertRowid;
    },
    countReviews({ kind, day }) {
      const row = day === undefined
        ? db.prepare('SELECT COUNT(*) AS n FROM srs_review WHERE kind = @kind').get({ kind })
        : db.prepare('SELECT COUNT(*) AS n FROM srs_review WHERE kind = @kind AND day_key = @day').get({ kind, day });
      return row.n;
    },
    listRefIds(kind) {
      return db.prepare('SELECT ref_id FROM srs_card WHERE kind = @kind ORDER BY id').all({ kind }).map((r) => r.ref_id);
    },
  };
}
