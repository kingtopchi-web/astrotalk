const accountService = require('../services/RazorpayAccountService');
const payoutService = require('../services/RazorpayPayoutService');
const Payment = require('../models/Payment');
const WalletTransaction = require('../models/WalletTransaction');
const PayoutTransaction = require('../models/PayoutTransaction');

/**
 * GET /api/admin/razorpay/accounts
 * Return sanitized list of all 3 accounts, active defaults, and audit logs
 */
exports.getAccounts = async (req, res) => {
  try {
    const accounts = await accountService.getSanitizedAccountList();
    const settings = await accountService.getSettings();

    res.json({
      success: true,
      defaultPaymentAccount: settings.defaultPaymentAccount,
      defaultPayoutAccount: settings.defaultPayoutAccount,
      enablePaymentFallback: settings.enablePaymentFallback,
      accounts,
      auditLogs: settings.auditLogs
    });
  } catch (error) {
    console.error('Error fetching Razorpay accounts:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve Razorpay accounts', error: error.message });
  }
};

/**
 * PUT /api/admin/razorpay/accounts
 * Update account settings, active defaults, and fallback preferences
 */
exports.updateSettings = async (req, res) => {
  try {
    const { defaultPaymentAccount, defaultPayoutAccount, enablePaymentFallback, accounts } = req.body;

    const updatedAccounts = await accountService.updateSettings({
      defaultPaymentAccount,
      defaultPayoutAccount,
      enablePaymentFallback,
      accounts,
      adminUser: req.user
    });

    res.json({
      success: true,
      message: 'Razorpay configuration updated successfully',
      accounts: updatedAccounts
    });
  } catch (error) {
    console.error('Error updating Razorpay settings:', error);
    res.status(500).json({ success: false, message: 'Failed to update settings', error: error.message });
  }
};

/**
 * POST /api/admin/razorpay/accounts/:accountCode/test
 * Test credentials and API connectivity for a specific account safely
 */
exports.testConnection = async (req, res) => {
  try {
    const { accountCode } = req.params;
    const result = await accountService.testConnection(accountCode);

    res.json(result);
  } catch (error) {
    console.error('Error testing Razorpay connection:', error);
    res.status(500).json({ success: false, message: 'Connection test failed', error: error.message });
  }
};

/**
 * GET /api/admin/razorpay/reports
 * Comprehensive account-wise transaction reporting
 */
exports.getReports = async (req, res) => {
  try {
    const { accountCode, startDate, endDate, transactionType } = req.query;

    const dateFilter = {};
    if (startDate || endDate) {
      dateFilter.createdAt = {};
      if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateFilter.createdAt.$lte = end;
      }
    }

    // 1. Payment Query
    const paymentQuery = { ...dateFilter };
    if (accountCode && accountCode !== 'ALL') {
      paymentQuery.accountCode = accountCode;
    }

    const payments = await Payment.find(paymentQuery).select('amount currency status accountCode mode createdAt');

    // 2. Wallet Transactions (Top-ups)
    const walletQuery = { type: 'CREDIT', ...dateFilter };
    if (accountCode && accountCode !== 'ALL') {
      walletQuery.accountCode = accountCode;
    }
    const walletTopups = await WalletTransaction.find(walletQuery).select('amount currency status accountCode mode createdAt');

    // 3. Payout Transactions
    const payoutQuery = { ...dateFilter };
    if (accountCode && accountCode !== 'ALL') {
      payoutQuery.accountCode = accountCode;
    }
    const payouts = await PayoutTransaction.find(payoutQuery).populate('expert', 'name email mobile');

    // Aggregate statistics account-wise
    const accountStats = {
      RAZORPAY_1: { paymentsCount: 0, paymentsAmount: 0, successCount: 0, failedCount: 0, payoutsCount: 0, payoutsAmount: 0 },
      RAZORPAY_2: { paymentsCount: 0, paymentsAmount: 0, successCount: 0, failedCount: 0, payoutsCount: 0, payoutsAmount: 0 },
      RAZORPAY_3: { paymentsCount: 0, paymentsAmount: 0, successCount: 0, failedCount: 0, payoutsCount: 0, payoutsAmount: 0 }
    };

    let totalPaymentVolume = 0;
    let totalPayoutVolume = 0;
    let totalSuccessPayments = 0;
    let totalFailedPayments = 0;

    payments.forEach(p => {
      const code = p.accountCode || 'RAZORPAY_1';
      if (accountStats[code]) {
        accountStats[code].paymentsCount++;
        const inRupees = p.amount / 100;
        if (p.status === 'SUCCESS') {
          accountStats[code].successCount++;
          accountStats[code].paymentsAmount += inRupees;
          totalPaymentVolume += inRupees;
          totalSuccessPayments++;
        } else if (p.status === 'FAILED') {
          accountStats[code].failedCount++;
          totalFailedPayments++;
        }
      }
    });

    walletTopups.forEach(w => {
      const code = w.accountCode || 'RAZORPAY_1';
      if (accountStats[code]) {
        accountStats[code].paymentsCount++;
        if (w.status === 'SUCCESS') {
          accountStats[code].successCount++;
          accountStats[code].paymentsAmount += w.amount;
          totalPaymentVolume += w.amount;
          totalSuccessPayments++;
        } else if (w.status === 'FAILED') {
          accountStats[code].failedCount++;
          totalFailedPayments++;
        }
      }
    });

    payouts.forEach(po => {
      const code = po.accountCode || 'RAZORPAY_1';
      if (accountStats[code]) {
        accountStats[code].payoutsCount++;
        if (po.status === 'PROCESSED') {
          accountStats[code].payoutsAmount += po.amount;
          totalPayoutVolume += po.amount;
        }
      }
    });

    res.json({
      success: true,
      summary: {
        totalPaymentVolume,
        totalPayoutVolume,
        totalSuccessPayments,
        totalFailedPayments,
        totalPayoutsCount: payouts.length,
        payoutsPending: payouts.filter(p => p.status === 'PENDING' || p.status === 'QUEUED' || p.status === 'PROCESSING').length,
        payoutsFailed: payouts.filter(p => p.status === 'FAILED' || p.status === 'REVERSED').length
      },
      accountStats,
      recentPayouts: payouts.slice(0, 20)
    });
  } catch (error) {
    console.error('Error fetching Razorpay reports:', error);
    res.status(500).json({ success: false, message: 'Failed to generate report', error: error.message });
  }
};

/**
 * POST /api/admin/razorpay/payouts/initiate
 * Trigger payout to expert using selected or default account
 */
exports.initiateExpertPayout = async (req, res) => {
  try {
    const { expertId, amount, accountCode, notes } = req.body;
    if (!expertId || !amount) {
      return res.status(400).json({ success: false, message: 'expertId and amount are required' });
    }

    const result = await payoutService.initiatePayout({
      expertId,
      amount,
      overrideAccountCode: accountCode,
      notes,
      adminUser: req.user
    });

    res.json({
      success: true,
      message: 'Payout initiated successfully',
      payout: result
    });
  } catch (error) {
    console.error('Error initiating payout:', error);
    res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * GET /api/admin/razorpay/payouts
 * List all expert payout requests
 */
exports.getPayouts = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== 'ALL') {
      filter.status = status;
    }
    const payouts = await PayoutTransaction.find(filter)
      .populate('expert', 'name email phone mobile specialty bankDetails')
      .populate('recipientId', 'name email phone mobile role bankDetails')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      payouts
    });
  } catch (error) {
    console.error('Error fetching payouts:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch payouts', error: error.message });
  }
};

/**
 * POST /api/admin/razorpay/payouts/:id/process
 * Approve and execute payout (either via RazorpayX auto-transfer or Manual bank transfer confirmation)
 */
exports.processPayoutRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { mode = 'auto_razorpay', overrideAccountCode, referenceNumber } = req.body;

    const payout = await PayoutTransaction.findById(id).populate('expert');
    if (!payout) return res.status(404).json({ success: false, message: 'Payout record not found' });

    if (payout.status === 'PROCESSED') {
      return res.status(400).json({ success: false, message: 'Payout is already processed and completed.' });
    }

    const io = req.app.get('io');
    const { sendNotification } = require('../utils/notificationDispatcher');

    const recipientId = payout.recipientId || payout.expert?._id || payout.expert;
    const recipientRole = payout.recipientModel === 'User' ? 'USER' : 'EXPERT';
    const recipientModel = payout.recipientModel || 'Expert';
    const targetLink = recipientRole === 'EXPERT' ? '/expert/earnings' : '/marketplace/seller';

    // Verify bank approval before any payout processing (Admin must approve passbook first)
    if (recipientModel === 'User' || (!payout.expert && recipientId)) {
      const User = require('../models/User');
      const userDoc = await User.findById(recipientId);
      if (!userDoc || userDoc.bankDetails?.verificationStatus !== 'APPROVED') {
        const currentStatus = userDoc?.bankDetails?.verificationStatus || payout.bankDetails?.bankVerificationStatus || 'NOT_SUBMITTED';
        return res.status(400).json({
          success: false,
          message: `Cannot process payout. User's bank passbook is not approved by Admin yet (Current Status: ${currentStatus}). Please review and approve the passbook under User Management first.`
        });
      }
    } else if (payout.expert) {
      if (payout.expert.bankDetails?.verificationStatus !== 'APPROVED') {
        const currentStatus = payout.expert.bankDetails?.verificationStatus || 'NOT_SUBMITTED';
        return res.status(400).json({
          success: false,
          message: `Cannot process payout. Expert's bank details are not approved by Admin yet (Current Status: ${currentStatus}).`
        });
      }
    }
    
    // Deduct ₹1 only if ₹1 penny-drop verification transfer was actually sent earlier
    const hasPennyDrop = Boolean(
      payout.pennyDropConfirmed ||
      payout.pennyDropTransactionRef ||
      payout.pennyDropDeducted > 0 ||
      payout.notes?.pennyDropInitiatedAt
    );
    const pennyDeduct = hasPennyDrop ? Math.min(payout.pennyDropAmount || 1, payout.amount || 0) : 0;
    const finalDisbursedAmount = hasPennyDrop
      ? Math.max(0, payout.remainingAmount !== undefined ? payout.remainingAmount : (payout.amount || 0) - pennyDeduct)
      : Number(payout.amount || 0);

    payout.pennyDropDeducted = pennyDeduct;

    if (finalDisbursedAmount <= 0 || mode === 'manual_transfer') {
      // Mark as paid manually (or already 100% settled via ₹1 verification transfer)
      payout.status = 'PROCESSED';
      payout.providerPayoutId = referenceNumber || (finalDisbursedAmount <= 0 ? (payout.pennyDropTransactionRef || `PENNY_FULL_${Date.now()}`) : `MANUAL_${Date.now()}`);
      payout.processedAt = new Date();
      payout.notes = {
        ...payout.notes,
        manualApproval: mode === 'manual_transfer',
        referenceNumber,
        finalDisbursedAmount,
        pennyDropDeducted: pennyDeduct,
        processedBy: req.user?.email || 'admin'
      };
      await payout.save();

      // Notify Recipient (Expert or Marketplace User)
      await sendNotification({
        recipient: recipientId,
        recipientRole,
        recipientModel,
        title: 'Payout Disbursed Successfully',
        message: pennyDeduct > 0
          ? `Aapka requested payout transfer ho gaya hai: ₹${finalDisbursedAmount} credited to bank account ending in ****${payout.bankDetails?.accountNumber?.slice(-4) || '****'} (₹${pennyDeduct} verification already credited). Ref: ${payout.providerPayoutId}`
          : `Aapka requested payout transfer ho gaya hai: ₹${finalDisbursedAmount} credited to bank account ending in ****${payout.bankDetails?.accountNumber?.slice(-4) || '****'}. Ref: ${payout.providerPayoutId}`,
        actionText: 'View Payout',
        link: targetLink,
        type: 'payout_processed',
        badge: 'Completed'
      }, io).catch(() => {});

      return res.json({
        success: true,
        message: pennyDeduct > 0
          ? `Payout of ₹${finalDisbursedAmount} (₹${pennyDeduct} verification already sent from total ₹${payout.amount}) marked as successfully processed!`
          : `Payout of ₹${finalDisbursedAmount} marked as successfully processed!`,
        payout
      });
    }

    // Auto transfer via RazorpayX
    const targetAccountCode = overrideAccountCode || payout.accountCode;
    const result = await payoutService.initiatePayout({
      expertId: recipientId,
      recipientModel,
      amount: finalDisbursedAmount,
      overrideAccountCode: targetAccountCode,
      notes: {
        payoutRecordId: payout._id.toString(),
        internalId: payout.internalTransactionId,
        finalDisbursedAmount,
        pennyDropDeducted: pennyDeduct
      },
      adminUser: req.user,
      existingPayoutId: payout._id
    });

    payout.status = result.status || 'PROCESSED';
    payout.accountCode = result.accountCode;
    payout.providerPayoutId = result.providerPayoutId;
    payout.failureReason = undefined;
    payout.processedAt = new Date();
    await payout.save();

    await sendNotification({
      recipient: recipientId,
      recipientRole,
      recipientModel,
      title: 'Payout Disbursed via RazorpayX',
      message: pennyDeduct > 0
        ? `Aapka payout transfer complete ho gaya hai: ₹${finalDisbursedAmount} has been processed via RazorpayX (₹${pennyDeduct} verification already credited). Ref: ${result.providerPayoutId}`
        : `Aapka payout transfer complete ho gaya hai: ₹${finalDisbursedAmount} has been processed via RazorpayX. Ref: ${result.providerPayoutId}`,
      actionText: 'View Payout',
      link: targetLink,
      type: 'payout_processed',
      badge: 'Completed'
    }, io).catch(() => {});

    res.json({
      success: true,
      message: result.isSimulated
        ? `Payout of ₹${finalDisbursedAmount}${pennyDeduct > 0 ? ` (+₹${pennyDeduct} verified)` : ''} processed successfully in Test Mode (Ref: ${result.providerPayoutId})!`
        : `Payout of ₹${finalDisbursedAmount}${pennyDeduct > 0 ? ` (+₹${pennyDeduct} verified)` : ''} successfully dispatched via RazorpayX!`,
      payout
    });
  } catch (error) {
    console.error('Error processing payout:', error);
    try {
      const payout = await PayoutTransaction.findById(req.params.id);
      if (payout && payout.status !== 'PROCESSED') {
        payout.status = 'FAILED';
        payout.failureReason = error.message;
        await payout.save();
      }
    } catch (e) {}
    res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/admin/razorpay/payouts/:id/bank-details
 * Admin quick fix for expert bank details / IFSC code
 */
exports.updatePayoutBankDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const { ifscCode, accountNumber, accountHolderName, bankName } = req.body;

    const payout = await PayoutTransaction.findById(id).populate('expert');
    if (!payout) return res.status(404).json({ success: false, message: 'Payout record not found' });

    const cleanIfsc = (ifscCode || '').replace(/\s+/g, '').toUpperCase();
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (ifscCode && !ifscRegex.test(cleanIfsc)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid IFSC format. Must be an 11-character code (e.g., HDFC0001234 or test IFSC RAZR0000001).'
      });
    }

    if (cleanIfsc) payout.bankDetails.ifscCode = cleanIfsc;
    if (accountNumber) payout.bankDetails.accountNumber = accountNumber.trim();
    if (accountHolderName) payout.bankDetails.accountHolderName = accountHolderName.trim();
    if (bankName) payout.bankDetails.bankName = bankName.trim();
    payout.failureReason = undefined;
    if (payout.status === 'FAILED') {
      payout.status = 'PENDING';
    }
    await payout.save();

    // Also update expert document
    const Expert = require('../models/Expert');
    const expert = await Expert.findById(payout.expert._id || payout.expert);
    if (expert && expert.bankDetails) {
      if (cleanIfsc) expert.bankDetails.ifscCode = cleanIfsc;
      if (accountNumber) expert.bankDetails.accountNumber = accountNumber.trim();
      if (accountHolderName) {
        expert.bankDetails.accountName = accountHolderName.trim();
        expert.bankDetails.accountHolderName = accountHolderName.trim();
      }
      if (bankName) expert.bankDetails.bankName = bankName.trim();
      await expert.save();
    }

    res.json({
      success: true,
      message: 'Bank details updated successfully. You can now retry payout dispatch.',
      payout
    });
  } catch (error) {
    console.error('Error updating payout bank details:', error);
    res.status(400).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/admin/razorpay/payouts/:id/reject
 * Reject a payout request
 */
exports.rejectPayoutRequest = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const payout = await PayoutTransaction.findById(id).populate('expert');
    if (!payout) return res.status(404).json({ success: false, message: 'Payout not found' });

    if (payout.status === 'PROCESSED') {
      return res.status(400).json({ success: false, message: 'Cannot reject an already completed payout.' });
    }

    const wasPennyDropSent = Boolean(
      payout.pennyDropTransactionRef ||
      payout.pennyDropConfirmed ||
      payout.pennyDropDeducted > 0 ||
      payout.status === 'VERIFICATION_PENDING' ||
      payout.notes?.pennyDropInitiatedAt
    );
    const pennyDeducted = wasPennyDropSent ? Math.min(payout.pennyDropAmount || 1, payout.amount || 0) : 0;
    const restoredAmount = Math.max(0, (payout.amount || 0) - pennyDeducted);

    payout.status = 'CANCELLED';
    payout.pennyDropDeducted = pennyDeducted;
    payout.failureReason = reason || 'Rejected by Administrator';
    payout.notes = {
      ...payout.notes,
      pennyDropDeducted: pennyDeducted,
      restoredAmount
    };
    await payout.save();
    const { restoreExpertWalletOnPayoutCancel } = require('../utils/expertWalletSync');
    await restoreExpertWalletOnPayoutCancel(payout);

    const io = req.app.get('io');
    const { sendNotification } = require('../utils/notificationDispatcher');
    const recipientId = payout.recipientId?._id || payout.recipientId || payout.expert?._id || payout.expert;
    const recipientRole = payout.recipientModel === 'User' ? 'USER' : 'EXPERT';
    const recipientModel = payout.recipientModel || 'Expert';
    const targetLink = (payout.payoutType === 'MARKETPLACE_SELLER' || recipientRole === 'USER')
      ? '/marketplace/seller'
      : '/expert/earnings';

    if (recipientId) {
      await sendNotification({
        recipient: recipientId,
        recipientRole,
        recipientModel,
        title: 'Payout Request Rejected',
        message: pennyDeducted > 0
          ? `Your payout request of ₹${payout.amount} was rejected: "${payout.failureReason}". Since ₹${pennyDeducted} bank verification transfer was already sent, ₹${restoredAmount} has been restored to your earnings balance.`
          : `Your payout request of ₹${payout.amount} was rejected: "${payout.failureReason}". Funds remain in your earnings balance.`,
        actionText: 'View Reason & Balance',
        link: targetLink,
        type: 'payout_failed',
        badge: 'Rejected'
      }, io).catch((err) => console.error('Payout rejection notification failed:', err.message));
    }

    res.json({
      success: true,
      message: pennyDeducted > 0
        ? `Payout request rejected. ₹${pennyDeducted} verification transfer retained; ₹${restoredAmount} restored to seller balance.`
        : 'Payout request rejected.',
      payout
    });
  } catch (error) {
    console.error('Error rejecting payout:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

