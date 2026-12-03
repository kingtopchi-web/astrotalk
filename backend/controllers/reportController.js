const mongoose = require('mongoose');
const Report = require('../models/Report');
const User = require('../models/User');
const Expert = require('../models/Expert');
const Setting = require('../models/Setting');
const { sendNotification } = require('../utils/notificationDispatcher');

const DEFAULT_REPORT_REASONS = [
  { label: 'Abusive or Harassing Behavior / अभद्र व्यवहार', category: 'HARASSMENT', severity: 'HIGH', forRole: 'ALL', isActive: true },
  { label: 'Fraud, Scam or Asking Money Outside Platform / धोखाधड़ी या बाहर पैसे मांगना', category: 'FRAUD_OR_SCAM', severity: 'CRITICAL', forRole: 'ALL', isActive: true },
  { label: 'Inappropriate Conduct During Call or Chat / कॉल या चैट में गलत आचरण', category: 'INAPPROPRIATE_BEHAVIOR', severity: 'HIGH', forRole: 'ALL', isActive: true },
  { label: 'No-Show / Did Not Join Session / समय पर सेशन में नहीं आए', category: 'NO_SHOW', severity: 'MEDIUM', forRole: 'USER', isActive: true },
  { label: 'Fake Credentials or Misleading Advice / गलत योग्यता या भ्रामक सलाह', category: 'POOR_QUALITY', severity: 'HIGH', forRole: 'USER', isActive: true },
  { label: 'Spam, Prank Call or Unwanted Messages / स्पैम या अनावश्यक मैसेज', category: 'SPAM', severity: 'LOW', forRole: 'EXPERT', isActive: true },
  { label: 'Billing / Payment / Refund Issue / पेमेंट या बिलिंग समस्या', category: 'PAYMENT_DISPUTE', severity: 'MEDIUM', forRole: 'ALL', isActive: true },
  { label: 'Other Issue / अन्य समस्या', category: 'OTHER', severity: 'LOW', forRole: 'ALL', isActive: true }
];

async function getOrSeedGlobalSettings() {
  let settings = await Setting.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
  if (!settings) {
    settings = await Setting.create({ singletonKey: 'GLOBAL_SETTINGS', reportReasons: DEFAULT_REPORT_REASONS });
  } else if (!Array.isArray(settings.reportReasons) || settings.reportReasons.length === 0) {
    settings.reportReasons = DEFAULT_REPORT_REASONS;
    await settings.save();
  }
  return settings;
}

// @route   GET /api/reports/reasons
// @desc    Get active dynamic report reasons (optionally filtered by reporter role)
// @access  Public / Authenticated
exports.getDynamicReportReasons = async (req, res) => {
  try {
    const settings = await getOrSeedGlobalSettings();
    const roleFilter = (req.query.role || '').toUpperCase();
    let reasons = (settings.reportReasons || []).filter((r) => r.isActive !== false);

    if (roleFilter === 'USER' || roleFilter === 'EXPERT') {
      reasons = reasons.filter((r) => !r.forRole || r.forRole === 'ALL' || r.forRole === roleFilter);
    }

    res.json({ success: true, reasons });
  } catch (error) {
    console.error('[ReportController] Error fetching reasons:', error);
    res.status(500).json({ success: false, message: 'Failed to load report reasons' });
  }
};

// @route   POST /api/reports
// @desc    Submit a report (User -> Expert, Expert -> User, or Expert -> Expert)
// @access  Private (USER or EXPERT)
exports.submitReport = async (req, res) => {
  try {
    const {
      reportedId,
      reportedRole: hintedRole,
      consultationId,
      conversationId,
      context,
      reason,
      category,
      severity,
      description
    } = req.body;

    if (!reportedId || !mongoose.Types.ObjectId.isValid(reportedId)) {
      return res.status(400).json({ success: false, message: 'Valid target user/expert ID is required.' });
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'Please select a report reason.' });
    }
    if (!description || typeof description !== 'string' || description.trim().length < 5) {
      return res.status(400).json({ success: false, message: 'Please describe the issue (minimum 5 characters).' });
    }
    if (description.trim().length > 2000) {
      return res.status(400).json({ success: false, message: 'Description exceeds 2000 characters limit.' });
    }
    if (reportedId.toString() === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'You cannot report your own account.' });
    }

    const reporterRole = req.user.role === 'EXPERT' ? 'EXPERT' : 'USER';
    const reporterModel = reporterRole === 'EXPERT' ? 'Expert' : 'User';

    // Resolve target account dynamically from User or Expert collections
    let targetAccount = null;
    let resolvedReportedRole = (hintedRole || '').toUpperCase();

    if (resolvedReportedRole === 'EXPERT') {
      targetAccount = await Expert.findById(reportedId).select('name email role');
      if (!targetAccount) {
        targetAccount = await User.findById(reportedId).select('name email role');
        if (targetAccount) resolvedReportedRole = 'USER';
      }
    } else if (resolvedReportedRole === 'USER') {
      targetAccount = await User.findById(reportedId).select('name email role');
      if (!targetAccount) {
        targetAccount = await Expert.findById(reportedId).select('name email role');
        if (targetAccount) resolvedReportedRole = 'EXPERT';
      }
    } else {
      targetAccount = await Expert.findById(reportedId).select('name email role');
      if (targetAccount) {
        resolvedReportedRole = 'EXPERT';
      } else {
        targetAccount = await User.findById(reportedId).select('name email role');
        if (targetAccount) resolvedReportedRole = 'USER';
      }
    }

    if (!targetAccount) {
      return res.status(404).json({ success: false, message: 'Reported account not found.' });
    }

    const reportedModel = resolvedReportedRole === 'EXPERT' ? 'Expert' : 'User';

    // Prevent duplicate spam reporting for exact same target within 30 minutes
    const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
    const duplicate = await Report.findOne({
      reporterId: req.user._id,
      reportedId: targetAccount._id,
      createdAt: { $gte: thirtyMinsAgo },
      ...(consultationId && mongoose.Types.ObjectId.isValid(consultationId) ? { consultationId } : {})
    });
    if (duplicate) {
      return res.status(429).json({
        success: false,
        message: 'You have already submitted a report for this account recently. Our moderation team is reviewing it.'
      });
    }

    // Match dynamic reason metadata if available
    const settings = await getOrSeedGlobalSettings();
    const matchedReason = (settings.reportReasons || []).find(
      (r) => r.label.toLowerCase() === reason.trim().toLowerCase()
    );

    const validCategories = ['HARASSMENT', 'FRAUD_OR_SCAM', 'INAPPROPRIATE_BEHAVIOR', 'NO_SHOW', 'POOR_QUALITY', 'PAYMENT_DISPUTE', 'SPAM', 'OTHER'];
    const validSeverities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const validContexts = ['PROFILE', 'CONSULTATION', 'CHAT', 'LIVE_CALL', 'CLIENT_LIST', 'GENERAL'];

    const finalCategory = matchedReason?.category || (validCategories.includes(category) ? category : 'OTHER');
    const finalSeverity = matchedReason?.severity || (validSeverities.includes(severity) ? severity : 'MEDIUM');
    const finalContext = validContexts.includes(context) ? context : 'GENERAL';

    const report = await Report.create({
      reporterId: req.user._id,
      reporterModel,
      reporterRole,
      reportedId: targetAccount._id,
      reportedModel,
      reportedRole: resolvedReportedRole,
      consultationId: (consultationId && mongoose.Types.ObjectId.isValid(consultationId)) ? consultationId : null,
      conversationId: (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) ? conversationId : null,
      context: finalContext,
      reason: reason.trim(),
      category: finalCategory,
      severity: finalSeverity,
      description: description.trim()
    });

    const populatedReport = await Report.findById(report._id)
      .populate('reporterId', 'name email mobile profileImage role')
      .populate('reportedId', 'name email mobile profileImage role status');

    const io = req.app.get('io');

    // Notify Admin in real-time
    sendNotification({
      recipientRole: 'ADMIN',
      recipientModel: 'Admin',
      title: `New ${finalSeverity} Report Submitted`,
      message: `${req.user.name || reporterRole} (${reporterRole}) reported ${targetAccount.name || resolvedReportedRole} (${resolvedReportedRole}): "${reason.trim()}"`,
      actionText: 'Review Report',
      link: '/reports',
      type: 'complaint_report',
      badge: finalSeverity === 'CRITICAL' || finalSeverity === 'HIGH' ? 'Urgent' : 'Report'
    }, io).catch((e) => console.error('[ReportController] Admin notif error:', e.message));

    if (io) {
      io.to('role_ADMIN').emit('new_report_submitted', {
        report: populatedReport
      });
    }

    res.status(201).json({
      success: true,
      message: 'Your report has been submitted to the Admin safety team. Thank you for helping keep ExpertHub safe.',
      report: populatedReport
    });
  } catch (error) {
    console.error('[ReportController] submitReport error:', error);
    res.status(500).json({ success: false, message: 'Failed to submit report', error: error.message });
  }
};

// @route   GET /api/reports/my-reports
// @desc    Get reports filed by logged-in User or Expert
// @access  Private (USER or EXPERT)
exports.getMySubmittedReports = async (req, res) => {
  try {
    const reports = await Report.find({ reporterId: req.user._id })
      .populate('reportedId', 'name profileImage role')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({ success: true, reports });
  } catch (error) {
    console.error('[ReportController] getMySubmittedReports error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reports' });
  }
};

// ─── ADMIN CONTROLLERS ───────────────────────────────────────────────────────

// @route   GET /api/admin/reports
// @desc    Fetch all submitted reports with filters, stats, and pagination
// @access  Admin
exports.getAllReportsAdmin = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;

    const query = {};
    if (req.query.status && req.query.status !== 'ALL') {
      query.status = req.query.status;
    }
    if (req.query.severity && req.query.severity !== 'ALL') {
      query.severity = req.query.severity;
    }
    if (req.query.direction === 'USER_TO_EXPERT') {
      query.reporterRole = 'USER';
      query.reportedRole = 'EXPERT';
    } else if (req.query.direction === 'EXPERT_TO_USER') {
      query.reporterRole = 'EXPERT';
      query.reportedRole = 'USER';
    } else if (req.query.direction === 'EXPERT_TO_EXPERT') {
      query.reporterRole = 'EXPERT';
      query.reportedRole = 'EXPERT';
    }

    if (req.query.search && typeof req.query.search === 'string' && req.query.search.trim()) {
      const clean = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(clean, 'i');
      const [matchingUsers, matchingExperts] = await Promise.all([
        User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id'),
        Expert.find({ $or: [{ name: regex }, { email: regex }] }).select('_id')
      ]);
      const matchedIds = [...matchingUsers, ...matchingExperts].map((d) => d._id);
      query.$or = [
        { reason: regex },
        { description: regex },
        { reporterId: { $in: matchedIds } },
        { reportedId: { $in: matchedIds } }
      ];
    }

    const [
      reports,
      total,
      totalReports,
      pendingCount,
      underReviewCount,
      resolvedCount,
      dismissedCount,
      criticalCount
    ] = await Promise.all([
      Report.find(query)
        .populate('reporterId', 'name email mobile profileImage role status')
        .populate('reportedId', 'name email mobile profileImage role status onlineStatus specialty')
        .populate('consultationId', 'type status cost startTime')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Report.countDocuments(query),
      Report.countDocuments(),
      Report.countDocuments({ status: 'PENDING' }),
      Report.countDocuments({ status: 'UNDER_REVIEW' }),
      Report.countDocuments({ status: 'RESOLVED' }),
      Report.countDocuments({ status: 'DISMISSED' }),
      Report.countDocuments({ severity: { $in: ['HIGH', 'CRITICAL'] }, status: { $in: ['PENDING', 'UNDER_REVIEW'] } })
    ]);

    res.json({
      success: true,
      reports,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
      stats: {
        totalReports,
        pendingCount,
        underReviewCount,
        resolvedCount,
        dismissedCount,
        criticalCount
      }
    });
  } catch (error) {
    console.error('[ReportController] getAllReportsAdmin error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reports', error: error.message });
  }
};

// @route   PATCH /api/admin/reports/:id
// @desc    Update report status and optionally apply warning / suspension / block on reported account
// @access  Admin
exports.updateReportStatusAdmin = async (req, res) => {
  try {
    const { status, actionTaken, adminNotes, suspensionDays } = req.body;
    const report = await Report.findById(req.params.id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    const validStatuses = ['PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'];
    const validActions = ['NONE', 'WARNING_SENT', 'TEMPORARY_SUSPENSION', 'PERMANENT_BAN', 'REINSTATE_ACCOUNT', 'DISMISSED'];

    if (status && validStatuses.includes(status)) {
      report.status = status;
    }
    if (actionTaken && validActions.includes(actionTaken)) {
      report.actionTaken = actionTaken;
    }
    if (typeof adminNotes === 'string') {
      report.adminNotes = adminNotes.trim();
    }
    report.reviewedBy = req.user?._id || null;
    report.reviewedAt = new Date();

    await report.save();

    const io = req.app.get('io');
    const TargetModel = report.reportedModel === 'Expert' ? Expert : User;
    const targetDoc = await TargetModel.findById(report.reportedId);

    // Execute account moderation action dynamically & broadcast in real time
    if (targetDoc && actionTaken && actionTaken !== 'NONE' && actionTaken !== 'DISMISSED') {
      if (actionTaken === 'WARNING_SENT') {
        const warningTitle = '⚠️ Official Conduct Warning';
        const warningMsg = `Administrator issued a formal warning regarding a report ("${report.reason}"). ${report.adminNotes ? `Note: ${report.adminNotes}` : 'Please adhere strictly to platform guidelines.'}`;

        sendNotification({
          recipient: targetDoc._id,
          recipientRole: report.reportedRole,
          recipientModel: report.reportedModel,
          title: warningTitle,
          message: warningMsg,
          actionText: 'View Notice',
          link: '',
          type: 'system_alert',
          badge: 'Warning'
        }, io).catch(() => {});

        if (io) {
          const warnPayload = {
            reportId: report._id.toString(),
            reason: report.reason,
            title: warningTitle,
            message: warningMsg,
            noticeMessage: report.adminNotes || ''
          };
          io.to(`user_${targetDoc._id}`).emit('account_warning', warnPayload);
          io.to(targetDoc._id.toString()).emit('account_warning', warnPayload);
        }
      } else if (actionTaken === 'REINSTATE_ACCOUNT') {
        targetDoc.status = 'ACTIVE';
        targetDoc.suspensionDetails = {
          ...(targetDoc.suspensionDetails || {}),
          isSuspended: false,
          type: 'NONE',
          reason: '',
          noticeMessage: ''
        };
        if (report.reportedRole === 'EXPERT' && Array.isArray(targetDoc.suspensionDetails.actionHistory)) {
          targetDoc.suspensionDetails.actionHistory.push({
            action: 'REINSTATED',
            type: 'NONE',
            reason: report.reason,
            noticeMessage: report.adminNotes || 'Account reinstated after report review.',
            actionAt: new Date(),
            actionBy: req.user?._id || null
          });
        }
        await targetDoc.save();

        sendNotification({
          recipient: targetDoc._id,
          recipientRole: report.reportedRole,
          recipientModel: report.reportedModel,
          title: '✅ Account Reinstated',
          message: `Your account has been restored to active status after administrative review. ${report.adminNotes || ''}`,
          actionText: 'Go to Dashboard',
          link: report.reportedRole === 'EXPERT' ? '/expert/dashboard' : '/dashboard',
          type: 'account_reinstated',
          badge: 'Restored'
        }, io).catch(() => {});

        if (io) {
          io.to(`user_${targetDoc._id}`).emit('account_reinstated', {
            userId: targetDoc._id.toString(),
            role: report.reportedRole,
            status: 'ACTIVE'
          });
        }
      } else if (actionTaken === 'TEMPORARY_SUSPENSION' || actionTaken === 'PERMANENT_BAN') {
        const isPermanent = actionTaken === 'PERMANENT_BAN';
        const days = Math.max(1, Number(suspensionDays) || 7);
        const suspendedUntil = isPermanent ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000);
        const noticeText = report.adminNotes || `Disciplinary action taken following safety report: ${report.reason}`;

        targetDoc.status = isPermanent ? 'BLOCKED' : 'SUSPENDED';
        if (report.reportedRole === 'EXPERT') {
          targetDoc.onlineStatus = 'offline';
        }
        targetDoc.suspensionDetails = {
          ...(targetDoc.suspensionDetails || {}),
          isSuspended: true,
          type: isPermanent ? 'PERMANENT' : 'TEMPORARY',
          reason: report.reason,
          noticeMessage: noticeText,
          suspendedAt: new Date(),
          suspendedUntil,
          suspendedBy: req.user?._id || null
        };
        if (report.reportedRole === 'EXPERT') {
          if (!Array.isArray(targetDoc.suspensionDetails.actionHistory)) {
            targetDoc.suspensionDetails.actionHistory = [];
          }
          targetDoc.suspensionDetails.actionHistory.push({
            action: isPermanent ? 'BLOCKED' : 'SUSPENDED',
            type: targetDoc.suspensionDetails.type,
            reason: report.reason,
            noticeMessage: noticeText,
            suspendedUntil,
            actionAt: new Date(),
            actionBy: req.user?._id || null
          });
        }
        await targetDoc.save();

        // Terminate any ongoing live consultations involving the suspended/blocked account
        try {
          const Consultation = require('../models/Consultation');
          const ongoingSessions = await Consultation.find({
            status: 'ongoing',
            $or: [{ user: targetDoc._id }, { expert: targetDoc._id }]
          });
          for (const sess of ongoingSessions) {
            sess.status = 'cancelled';
            await sess.save();
            if (io) {
              io.to(`call_room_${sess._id}`).emit('VIDEO_SESSION_ENDED', { consultationId: sess._id });
              io.to(`call_room_${sess._id}`).emit('session_ended', {
                consultationId: sess._id,
                reason: 'Session ended due to administrative moderation action.'
              });
            }
          }
        } catch (sessErr) {
          console.error('[ReportController] Error terminating active sessions:', sessErr.message);
        }

        if (io) {
          const actionPayload = {
            targetId: targetDoc._id.toString(),
            expertId: targetDoc._id.toString(),
            role: report.reportedRole,
            status: targetDoc.status,
            isSuspended: true,
            type: targetDoc.suspensionDetails.type,
            reason: report.reason,
            noticeMessage: noticeText,
            suspendedAt: targetDoc.suspensionDetails.suspendedAt,
            suspendedUntil,
            message: isPermanent
              ? `Your account has been permanently blocked by Administration. Reason: ${report.reason}`
              : `Your account has been suspended by Administration (${days} day(s)). Reason: ${report.reason}`
          };

          const eventName = isPermanent ? 'account_blocked' : 'account_suspended';
          io.to(`user_${targetDoc._id}`).emit(eventName, actionPayload);
          io.to(targetDoc._id.toString()).emit(eventName, actionPayload);

          if (report.reportedRole === 'EXPERT') {
            io.emit('expert_status_changed', { expertId: targetDoc._id.toString(), onlineStatus: 'offline' });
          }
        }

        sendNotification({
          recipient: targetDoc._id,
          recipientRole: report.reportedRole,
          recipientModel: report.reportedModel,
          title: isPermanent ? '🚫 Account Permanently Blocked' : '⚠️ Account Suspended by Administration',
          message: `Action taken following safety report (${report.reason}). ${noticeText}`,
          actionText: 'Contact Support',
          link: report.reportedRole === 'EXPERT' ? '/expert/dashboard' : '/support',
          type: 'account_suspended',
          badge: isPermanent ? 'Blocked' : 'Suspended'
        }, io).catch(() => {});
      }
    }

    // Notify reporter when resolved or dismissed
    if (status === 'RESOLVED' || status === 'DISMISSED') {
      sendNotification({
        recipient: report.reporterId,
        recipientRole: report.reporterRole,
        recipientModel: report.reporterModel,
        title: status === 'RESOLVED' ? '✅ Your Report Was Reviewed & Resolved' : 'Report Review Completed',
        message: `Your safety report regarding "${report.reason}" has been marked as ${status}.${report.adminNotes ? ` Admin note: ${report.adminNotes}` : ''}`,
        actionText: 'View Details',
        link: '',
        type: 'system_alert',
        badge: status === 'RESOLVED' ? 'Resolved' : 'Closed'
      }, io).catch(() => {});
    }

    const updatedReport = await Report.findById(report._id)
      .populate('reporterId', 'name email mobile profileImage role status')
      .populate('reportedId', 'name email mobile profileImage role status onlineStatus specialty')
      .populate('consultationId', 'type status cost startTime')
      .populate('reviewedBy', 'name email');

    res.json({
      success: true,
      message: 'Report updated successfully',
      report: updatedReport
    });
  } catch (error) {
    console.error('[ReportController] updateReportStatusAdmin error:', error);
    res.status(500).json({ success: false, message: 'Failed to update report', error: error.message });
  }
};

// @route   DELETE /api/admin/reports/:id
// @desc    Delete a report entry
// @access  Admin
exports.deleteReportAdmin = async (req, res) => {
  try {
    const deleted = await Report.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }
    res.json({ success: true, message: 'Report deleted successfully' });
  } catch (error) {
    console.error('[ReportController] deleteReportAdmin error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete report' });
  }
};

// @route   GET /api/admin/reports/reasons
// @desc    Get all dynamic report reasons (including inactive) for Admin management
// @access  Admin
exports.getAllReportReasonsAdmin = async (req, res) => {
  try {
    const settings = await getOrSeedGlobalSettings();
    res.json({ success: true, reasons: settings.reportReasons || [] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch report reasons' });
  }
};

// @route   PUT /api/admin/reports/reasons
// @desc    Update dynamic report reasons list from Admin
// @access  Admin
exports.updateReportReasonsAdmin = async (req, res) => {
  try {
    const { reasons } = req.body;
    if (!Array.isArray(reasons) || reasons.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one report reason is required.' });
    }

    const validCategories = ['HARASSMENT', 'FRAUD_OR_SCAM', 'INAPPROPRIATE_BEHAVIOR', 'NO_SHOW', 'POOR_QUALITY', 'PAYMENT_DISPUTE', 'SPAM', 'OTHER'];
    const validSeverities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const validRoles = ['ALL', 'USER', 'EXPERT'];

    const sanitized = reasons
      .filter((r) => r && typeof r.label === 'string' && r.label.trim())
      .map((r) => ({
        label: r.label.trim().slice(0, 250),
        category: validCategories.includes(r.category) ? r.category : 'OTHER',
        severity: validSeverities.includes(r.severity) ? r.severity : 'MEDIUM',
        forRole: validRoles.includes(r.forRole) ? r.forRole : 'ALL',
        isActive: r.isActive !== false
      }));

    if (sanitized.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid report reasons supplied.' });
    }

    const settings = await getOrSeedGlobalSettings();
    settings.reportReasons = sanitized;
    await settings.save();

    res.json({
      success: true,
      message: 'Dynamic report reasons updated successfully.',
      reasons: settings.reportReasons
    });
  } catch (error) {
    console.error('[ReportController] updateReportReasonsAdmin error:', error);
    res.status(500).json({ success: false, message: 'Failed to update report reasons' });
  }
};
