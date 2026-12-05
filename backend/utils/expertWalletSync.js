const Expert = require('../models/Expert');
const PayoutTransaction = require('../models/PayoutTransaction');
const WalletTransaction = require('../models/WalletTransaction');

const CLAIMED_PAYOUT_STATUSES = [
  'VERIFICATION_PENDING',
  'PENDING',
  'QUEUED',
  'PROCESSING',
  'PROCESSED',
  'FAILED'
];

const getClaimedAmountFromPayout = (payout) => {
  if (!payout) return 0;
  if (CLAIMED_PAYOUT_STATUSES.includes(payout.status)) {
    return Number(payout.amount || 0);
  }
  return Number(payout.pennyDropDeducted || 0);
};

/**
 * Reconciles any legacy Consultation PayoutTransactions that haven't yet
 * decremented the Expert's walletBalance. Atomic per-payout lock guarantees
 * each payout is deducted from Expert.walletBalance at most once.
 */
async function syncExpertWalletWithPayouts(expertId) {
  if (!expertId) return 0;

  const pendingSyncPayouts = await PayoutTransaction.find({
    expert: expertId,
    payoutType: { $ne: 'MARKETPLACE_SELLER' },
    walletDeducted: { $ne: true },
    $or: [
      { status: { $in: CLAIMED_PAYOUT_STATUSES } },
      { pennyDropDeducted: { $gt: 0 } }
    ]
  }).lean();

  if (pendingSyncPayouts.length > 0) {
    let totalToDeduct = 0;

    for (const p of pendingSyncPayouts) {
      const locked = await PayoutTransaction.findOneAndUpdate(
        { _id: p._id, walletDeducted: { $ne: true } },
        { $set: { walletDeducted: true } },
        { new: false }
      );
      if (locked) {
        totalToDeduct += getClaimedAmountFromPayout(p);
      }
    }

    if (totalToDeduct > 0) {
      const expert = await Expert.findById(expertId);
      if (expert) {
        const before = Number(expert.walletBalance || 0);
        const after = Math.max(0, Number((before - totalToDeduct).toFixed(2)));
        expert.walletBalance = after;
        await expert.save();
        return after;
      }
    }
  }

  const expert = await Expert.findById(expertId).select('walletBalance').lean();
  return Math.max(0, Number(expert?.walletBalance || 0));
}

/**
 * Restores remaining balance to Expert.walletBalance when a Consultation payout
 * is cancelled or rejected (preserving any ₹1 penny-drop deduction already sent).
 */
async function restoreExpertWalletOnPayoutCancel(payout) {
  if (!payout || payout.payoutType === 'MARKETPLACE_SELLER' || !payout.walletDeducted) {
    return 0;
  }

  const expertId = payout.expert?._id || payout.expert;
  if (!expertId) return 0;

  const pennyDeduct = Number(payout.pennyDropDeducted || 0);
  const restoredAmount = Math.max(0, Number(((payout.amount || 0) - pennyDeduct).toFixed(2)));
  if (restoredAmount <= 0) return 0;

  const prevExpert = await Expert.findOneAndUpdate(
    { _id: expertId },
    { $inc: { walletBalance: restoredAmount } },
    { new: false }
  );

  if (prevExpert) {
    const balanceBefore = Number(prevExpert.walletBalance || 0);
    const balanceAfter = Number((balanceBefore + restoredAmount).toFixed(2));
    await WalletTransaction.create({
      user: expertId,
      type: 'REFUND',
      amount: restoredAmount,
      status: 'SUCCESS',
      balanceBefore,
      balanceAfter,
      description: `Payout cancelled/rejected refund - Ref #${payout.internalTransactionId || payout._id}`,
      transactionType: 'PAYOUT_REFUND',
      internalTransactionId: `PAYOUT_REFUND_${Date.now()}`
    }).catch((err) => console.error('Payout refund wallet tx log failed:', err.message));
  }

  return restoredAmount;
}

/**
 * Startup reconciliation across all experts that have un-synced consultation payouts.
 */
async function reconcileAllLegacyExpertWallets() {
  const expertIds = await PayoutTransaction.distinct('expert', {
    expert: { $ne: null },
    payoutType: { $ne: 'MARKETPLACE_SELLER' },
    walletDeducted: { $ne: true },
    $or: [
      { status: { $in: CLAIMED_PAYOUT_STATUSES } },
      { pennyDropDeducted: { $gt: 0 } }
    ]
  });

  for (const expId of expertIds) {
    await syncExpertWalletWithPayouts(expId);
  }

  if (expertIds.length > 0) {
    console.log(`[WalletSync] Reconciled legacy payout deductions for ${expertIds.length} expert account(s).`);
  }
}

module.exports = {
  CLAIMED_PAYOUT_STATUSES,
  getClaimedAmountFromPayout,
  syncExpertWalletWithPayouts,
  restoreExpertWalletOnPayoutCancel,
  reconcileAllLegacyExpertWallets
};
