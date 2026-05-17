import Student from '../models/Student.js';
import Transaction from '../models/Transaction.js';

const SERVICE_CREATORS = ['canteen', 'library', 'stationary', 'stationery'];

let lastRunAt = 0;
let inFlight = null;

async function resolveValidStudentSetsFromTransactions(transactions = []) {
  const studentIdSet = new Set();
  const rollSet = new Set();

  for (const tx of transactions) {
    if (tx?.studentId) studentIdSet.add(String(tx.studentId));
    if (tx?.studentRoll) rollSet.add(String(tx.studentRoll).trim());
  }

  const studentIds = Array.from(studentIdSet);
  const rolls = Array.from(rollSet).filter(Boolean);

  if (studentIds.length === 0 && rolls.length === 0) {
    return { validIdSet: new Set(), validRollSet: new Set() };
  }

  const students = await Student.find({
    $or: [
      ...(studentIds.length > 0 ? [{ _id: { $in: studentIds } }] : []),
      ...(rolls.length > 0 ? [{ roll: { $in: rolls } }] : [])
    ]
  })
    .select({ _id: 1, roll: 1 })
    .lean();

  const validIdSet = new Set((students || []).map((s) => String(s._id)));
  const validRollSet = new Set((students || []).map((s) => String(s.roll || '').trim()).filter(Boolean));

  return { validIdSet, validRollSet };
}

export async function filterTransactionsForExistingStudents(transactions = []) {
  if (!Array.isArray(transactions) || transactions.length === 0) return [];

  const { validIdSet, validRollSet } = await resolveValidStudentSetsFromTransactions(transactions);

  return transactions.filter((tx) => {
    const txId = tx?.studentId ? String(tx.studentId) : '';
    const txRoll = tx?.studentRoll ? String(tx.studentRoll).trim() : '';
    const hasValidId = txId && validIdSet.has(txId);
    const hasValidRoll = txRoll && validRollSet.has(txRoll);
    return Boolean(hasValidId || hasValidRoll);
  });
}

export async function cleanupOrphanServiceTransactions({ force = false, minIntervalMs = 60000 } = {}) {
  const now = Date.now();

  if (!force && now - lastRunAt < minIntervalMs) {
    return { skipped: true, reason: 'throttled', deletedCount: 0 };
  }

  if (inFlight) {
    return inFlight;
  }

  inFlight = (async () => {
    try {
      const txs = await Transaction.find({
        createdBy: { $in: SERVICE_CREATORS }
      })
        .select({ _id: 1, studentId: 1, studentRoll: 1, createdBy: 1 })
        .lean();

      if (!txs || txs.length === 0) {
        lastRunAt = Date.now();
        return { skipped: false, totalChecked: 0, deletedCount: 0 };
      }

      const { validIdSet, validRollSet } = await resolveValidStudentSetsFromTransactions(txs);

      const orphanIds = [];

      for (const tx of txs) {
        const txId = tx?.studentId ? String(tx.studentId) : '';
        const txRoll = tx?.studentRoll ? String(tx.studentRoll).trim() : '';

        const hasValidId = txId && validIdSet.has(txId);
        const hasValidRoll = txRoll && validRollSet.has(txRoll);

        if (!hasValidId && !hasValidRoll) {
          orphanIds.push(tx._id);
        }
      }

      let deletedCount = 0;
      if (orphanIds.length > 0) {
        const result = await Transaction.deleteMany({ _id: { $in: orphanIds } });
        deletedCount = Number(result?.deletedCount || 0);
      }

      lastRunAt = Date.now();
      return {
        skipped: false,
        totalChecked: txs.length,
        orphanFound: orphanIds.length,
        deletedCount
      };
    } catch (err) {
      return {
        skipped: false,
        error: err?.message || 'cleanup failed',
        deletedCount: 0
      };
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}
