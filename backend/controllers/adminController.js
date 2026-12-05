const User = require('../models/User');
const Expert = require('../models/Expert');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Admin = require('../models/Admin');
const Consultation = require('../models/Consultation');
const Payment = require('../models/Payment');
const WalletTransaction = require('../models/WalletTransaction');
const Setting = require('../models/Setting');
const ContactInquiry = require('../models/ContactInquiry');
const ExpertDocument = require('../models/ExpertDocument');
const Review = require('../models/Review');
const { getRequirementsForCategory } = require('../utils/documentRequirementsHelper');
const { invalidatePublicSettingsCache } = require('./userController');

exports.getSettings = async (req, res) => {
  try {
    let settings = await Setting.findOne({ singletonKey: 'GLOBAL_SETTINGS' });
    if (!settings) {
      settings = await Setting.create({ singletonKey: 'GLOBAL_SETTINGS' });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching settings', error: error.message });
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const updateData = { ...req.body };
    delete updateData._id;
    delete updateData.singletonKey;
    delete updateData.createdAt;
    delete updateData.updatedAt;
    delete updateData.__v;

    const settings = await Setting.findOneAndUpdate(
      { singletonKey: 'GLOBAL_SETTINGS' },
      { $set: updateData },
      { new: true, upsert: true }
    );
    invalidatePublicSettingsCache();
    const io = req.app.get('io');
    if (io) {
      io.emit('platform_settings_updated', {
        platformName: settings.platformName,
        platformLogo: settings.platformLogo,
      });
    }
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: 'Error updating settings', error: error.message });
  }
};

exports.getAllPayments = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    let query = {};
    if (req.query.status) query.status = req.query.status;

    const payments = await Payment.find(query)
      .populate('user', 'name email')
      .populate('expert', 'name email')
      .populate('consultation')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Payment.countDocuments(query);

    res.json({
      data: payments,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching payments', error: error.message });
  }
};

const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.getAllTransactions = async (req, res) => {
  try {
    const isExport = req.query.export === 'true';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = isExport ? 5000 : Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = isExport ? 0 : (page - 1) * limit;

    const andConditions = [];

    const type = String(req.query.type || '').trim().toUpperCase();
    if (type && type !== 'ALL') {
      andConditions.push({ type });
    }

    const status = String(req.query.status || '').trim().toUpperCase();
    if (status && status !== 'ALL') {
      andConditions.push({ status });
    }

    const transactionType = String(req.query.transactionType || '').trim().toUpperCase();
    if (transactionType && transactionType !== 'ALL') {
      andConditions.push({ transactionType });
    }

    const ownerType = String(req.query.ownerType || '').trim().toUpperCase();
    if (ownerType === 'USER') {
      const userIds = await User.find({}).distinct('_id');
      andConditions.push({ user: { $in: userIds } });
    } else if (ownerType === 'EXPERT') {
      const expertIds = await Expert.find({}).distinct('_id');
      andConditions.push({ user: { $in: expertIds } });
    }

    const startDateRaw = String(req.query.startDate || '').trim();
    const endDateRaw = String(req.query.endDate || '').trim();
    if (startDateRaw || endDateRaw) {
      const dateFilter = {};
      if (startDateRaw) {
        const start = new Date(startDateRaw);
        if (!Number.isNaN(start.getTime())) {
          start.setHours(0, 0, 0, 0);
          dateFilter.$gte = start;
        }
      }
      if (endDateRaw) {
        const end = new Date(endDateRaw);
        if (!Number.isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          dateFilter.$lte = end;
        }
      }
      if (Object.keys(dateFilter).length > 0) {
        andConditions.push({ createdAt: dateFilter });
      }
    }

    const minAmount = req.query.minAmount !== undefined && req.query.minAmount !== '' ? Number(req.query.minAmount) : null;
    const maxAmount = req.query.maxAmount !== undefined && req.query.maxAmount !== '' ? Number(req.query.maxAmount) : null;
    if ((minAmount !== null && !Number.isNaN(minAmount)) || (maxAmount !== null && !Number.isNaN(maxAmount))) {
      const amountFilter = {};
      if (minAmount !== null && !Number.isNaN(minAmount)) amountFilter.$gte = minAmount;
      if (maxAmount !== null && !Number.isNaN(maxAmount)) amountFilter.$lte = maxAmount;
      andConditions.push({ amount: amountFilter });
    }

    const searchRaw = String(req.query.search || '').trim();
    if (searchRaw) {
      const regex = new RegExp(escapeRegex(searchRaw), 'i');
      const [matchedSearchUsers, matchedSearchExperts] = await Promise.all([
        ownerType === 'EXPERT'
          ? []
          : User.find({ $or: [{ name: regex }, { email: regex }, { phone: regex }] }).distinct('_id'),
        ownerType === 'USER'
          ? []
          : Expert.find({ $or: [{ name: regex }, { email: regex }, { phone: regex }] }).distinct('_id')
      ]);

      const searchOr = [
        { description: regex },
        { razorpayOrderId: regex },
        { razorpayPaymentId: regex },
        { internalTransactionId: regex },
        { providerOrderId: regex },
        { providerPaymentId: regex },
        { couponCode: regex },
        { transactionType: regex }
      ];

      const matchedOwnerIds = [...matchedSearchUsers, ...matchedSearchExperts];
      if (matchedOwnerIds.length > 0) {
        searchOr.push({ user: { $in: matchedOwnerIds } });
      }

      const numericSearch = Number(searchRaw);
      if (!Number.isNaN(numericSearch) && searchRaw !== '') {
        searchOr.push({ amount: numericSearch });
      }

      if (/^[a-fA-F0-9]{24}$/.test(searchRaw)) {
        searchOr.push({ _id: searchRaw });
      }

      andConditions.push({ $or: searchOr });
    }

    const query = andConditions.length > 0 ? { $and: andConditions } : {};

    const sortDir = String(req.query.sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;
    const allowedSortFields = new Set(['createdAt', 'amount', 'type', 'status']);
    const sortField = allowedSortFields.has(req.query.sortBy) ? req.query.sortBy : 'createdAt';

    const [rawTransactions, total, summaryAgg, distinctTxTypes] = await Promise.all([
      WalletTransaction.find(query)
        .populate('consultation', 'type duration startTime status')
        .sort({ [sortField]: sortDir, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      WalletTransaction.countDocuments(query),
      WalletTransaction.aggregate([
        { $match: query },
        {
          $group: {
            _id: '$type',
            totalAmount: { $sum: '$amount' },
            count: { $sum: 1 }
          }
        }
      ]),
      WalletTransaction.distinct('transactionType')
    ]);

    // WalletTransaction.user can reference either a User or an Expert account
    const ownerIds = [...new Set(rawTransactions.map(t => t.user?.toString()).filter(Boolean))];
    const [matchedUsers, matchedExperts] = ownerIds.length > 0
      ? await Promise.all([
          User.find({ _id: { $in: ownerIds } }).select('name email phone role').lean(),
          Expert.find({ _id: { $in: ownerIds } }).select('name email phone').lean()
        ])
      : [[], []];

    const userMap = new Map(matchedUsers.map(u => [u._id.toString(), u]));
    const expertMap = new Map(matchedExperts.map(e => [e._id.toString(), { ...e, role: 'EXPERT' }]));

    const transactions = rawTransactions.map((txn) => {
      const ownerId = txn.user ? txn.user.toString() : null;
      const foundUser = ownerId ? userMap.get(ownerId) : null;
      const foundExpert = !foundUser && ownerId ? expertMap.get(ownerId) : null;

      return {
        ...txn,
        user: foundUser || null,
        expert: foundExpert || null
      };
    });

    const summary = {
      creditTotal: 0,
      creditCount: 0,
      debitTotal: 0,
      debitCount: 0,
      refundTotal: 0,
      refundCount: 0
    };
    summaryAgg.forEach((item) => {
      if (item._id === 'CREDIT') {
        summary.creditTotal = Number((item.totalAmount || 0).toFixed(2));
        summary.creditCount = item.count || 0;
      } else if (item._id === 'DEBIT') {
        summary.debitTotal = Number((item.totalAmount || 0).toFixed(2));
        summary.debitCount = item.count || 0;
      } else if (item._id === 'REFUND') {
        summary.refundTotal = Number((item.totalAmount || 0).toFixed(2));
        summary.refundCount = item.count || 0;
      }
    });

    res.json({
      data: transactions,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      summary,
      filterOptions: {
        transactionTypes: distinctTxTypes.filter(Boolean).sort()
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching transactions', error: error.message });
  }
};

exports.getRevenue = async (req, res) => {
  try {
    const revenueStats = await Consultation.aggregate([
      { $match: { status: 'completed', paymentStatus: 'paid' } },
      {
        $group: {
          _id: null,
          totalConsultations: { $sum: 1 },
          totalRevenue: { $sum: "$cost" },
          totalPlatformFee: { $sum: "$platformFee" },
          totalExpertEarnings: { $sum: "$expertEarning" }
        }
      }
    ]);
    
    // Also get revenue grouped by month
    const monthlyRevenue = await Consultation.aggregate([
      { $match: { status: 'completed', paymentStatus: 'paid' } },
      {
        $group: {
          _id: { $month: "$createdAt" },
          platformFee: { $sum: "$platformFee" },
          totalRevenue: { $sum: "$cost" }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Get recent consultations for details table
    const recentConsultations = await Consultation.find({ status: 'completed', paymentStatus: 'paid' })
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      success: true,
      data: revenueStats.length > 0 ? revenueStats[0] : { totalConsultations: 0, totalRevenue: 0, totalPlatformFee: 0, totalExpertEarnings: 0 },
      monthly: monthlyRevenue,
      recentConsultations
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching revenue', error: error.message });
  }
};

// Dashboard Stats
exports.getDashboardStats = async (req, res) => {
  try {
    // 1. Fetch summary counts in parallel
    const summaryPromise = Promise.all([
      User.countDocuments(),
      Expert.countDocuments(),
      Expert.countDocuments({ verificationStatus: 'PENDING' }),
      Expert.countDocuments({ verificationStatus: 'APPROVED' }),
      Expert.countDocuments({ verificationStatus: 'REJECTED' }),
      Expert.countDocuments({ status: 'ACTIVE' }),
      Expert.countDocuments({ status: 'SUSPENDED' }),
      Category.countDocuments(),
      SubCategory.countDocuments()
    ]);

    // 2. Build last 7 days parallel promises
    const daysPromises = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const nextD = new Date(d);
      nextD.setDate(nextD.getDate() + 1);

      daysPromises.push(
        Promise.all([
          User.countDocuments({ createdAt: { $gte: d, $lt: nextD } }),
          Expert.countDocuments({ createdAt: { $gte: d, $lt: nextD } })
        ]).then(([userCount, expertCount]) => ({
          name: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          users: userCount,
          experts: expertCount,
          total: userCount + expertCount
        }))
      );
    }

    // 3. Build last 6 months parallel promises
    const monthsPromises = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      d.setDate(1);
      d.setHours(0, 0, 0, 0);
      const nextMonth = new Date(d);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      monthsPromises.push(
        Promise.all([
          User.countDocuments({ createdAt: { $gte: d, $lt: nextMonth } }),
          Expert.countDocuments({ createdAt: { $gte: d, $lt: nextMonth } })
        ]).then(([userCount, expertCount]) => ({
          name: d.toLocaleDateString('en-US', { month: 'short' }),
          users: userCount,
          experts: expertCount,
        }))
      );
    }

    // Run all tasks in parallel
    const [
      [
        totalUsers,
        totalExperts,
        pendingExperts,
        approvedExperts,
        rejectedExperts,
        activeExperts,
        suspendedExperts,
        totalCategories,
        totalSubCategories
      ],
      last7Days,
      last6Months
    ] = await Promise.all([
      summaryPromise,
      Promise.all(daysPromises),
      Promise.all(monthsPromises)
    ]);

    res.json({
      totalUsers,
      totalExperts,
      pendingExperts,
      approvedExperts,
      rejectedExperts,
      activeExperts,
      suspendedExperts,
      totalCategories,
      totalSubCategories,
      last7Days,
      last6Months
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching dashboard stats', error: error.message });
  }
};

// --- Users ---
exports.getUsers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    let query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.bankVerificationStatus) {
      if (req.query.bankVerificationStatus === 'NOT_SUBMITTED') {
        query.$or = [
          { 'bankDetails.verificationStatus': 'NOT_SUBMITTED' },
          { 'bankDetails.verificationStatus': { $exists: false } },
          { 'bankDetails.accountNumber': { $exists: false } },
          { 'bankDetails.accountNumber': '' }
        ];
      } else {
        query['bankDetails.verificationStatus'] = req.query.bankVerificationStatus;
      }
    }
    
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, 'i');
      query.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { mobile: searchRegex }
      ];
    }

    const users = await User.find(query).select('-password').skip(skip).limit(limit).sort({ createdAt: -1 });
    const total = await User.countDocuments(query);

    res.json({
      data: users,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching users', error: error.message });
  }
};

exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching user', error: error.message });
  }
};

exports.updateUserStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['ACTIVE', 'SUSPENDED', 'BLOCKED'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const updatePayload = { status };
    if (status === 'ACTIVE') {
      updatePayload['suspensionDetails.isSuspended'] = false;
      updatePayload['suspensionDetails.type'] = 'NONE';
      updatePayload['suspensionDetails.suspendedUntil'] = null;
    }

    const user = await User.findByIdAndUpdate(req.params.id, updatePayload, { new: true }).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    const io = req.app.get('io');
    if (io) {
      if (status === 'ACTIVE') {
        io.to(`user_${user._id}`).emit('account_reinstated', { userId: user._id.toString(), status: 'ACTIVE' });
      } else if (status === 'BLOCKED') {
        io.to(`user_${user._id}`).emit('account_blocked', { targetId: user._id.toString(), role: 'USER', status: 'BLOCKED', message: 'Your account has been blocked by Administration.' });
      } else if (status === 'SUSPENDED') {
        io.to(`user_${user._id}`).emit('account_suspended', { targetId: user._id.toString(), role: 'USER', status: 'SUSPENDED', message: 'Your account has been suspended by Administration.' });
      }
    }
    
    res.json({ message: 'User status updated', user });
  } catch (error) {
    res.status(500).json({ message: 'Error updating user status', error: error.message });
  }
};

/**
 * POST /api/admin/users/:id/suspend
 * Enforce temporary or indefinite suspension on a User account with notice & live kick
 */
exports.suspendUser = async (req, res) => {
  try {
    const {
      type = 'TEMPORARY',
      durationDays = 3,
      customUntilDate,
      suspendedUntil: explicitUntil,
      reason,
      noticeMessage
    } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Violation reason is required' });
    }

    if (!noticeMessage || !noticeMessage.trim()) {
      return res.status(400).json({ message: 'A detailed notice message explaining the action is required' });
    }

    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    let suspendedUntil = null;
    let durationText = 'Indefinite / Permanent';

    if (type === 'TEMPORARY') {
      const dateInput = explicitUntil || customUntilDate;
      if (dateInput) {
        suspendedUntil = new Date(dateInput);
      } else {
        const days = Math.max(1, Number(durationDays) || 3);
        suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      }
      durationText = `Until ${suspendedUntil.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    }

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    user.status = 'SUSPENDED';
    user.suspensionDetails = {
      isSuspended: true,
      type: type === 'PERMANENT' ? 'PERMANENT' : 'TEMPORARY',
      reason: reason.trim(),
      noticeMessage: noticeMessage.trim(),
      suspendedAt: new Date(),
      suspendedUntil,
      suspendedBy: adminId
    };

    await user.save();

    const io = req.app.get('io');

    // Terminate any ongoing live consultations involving the suspended user
    try {
      const ongoingSessions = await Consultation.find({
        status: 'ongoing',
        user: user._id
      });
      for (const sess of ongoingSessions) {
        sess.status = 'cancelled';
        await sess.save();
        if (io) {
          io.to(`call_room_${sess._id}`).emit('VIDEO_SESSION_ENDED', { consultationId: sess._id });
          io.to(`call_room_${sess._id}`).emit('session_ended', {
            consultationId: sess._id,
            reason: 'Session ended due to administrative suspension.'
          });
        }
      }
    } catch (sessErr) {
      console.error('Error cancelling active consultations on user suspend:', sessErr.message);
    }

    // Dispatch In-App Notification
    try {
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: user._id,
        recipientRole: 'USER',
        recipientModel: 'User',
        title: '⚠️ Account Action: Suspension Notice',
        message: `Your account has been suspended by Administrator. Reason: ${reason.trim()}. Notice: "${noticeMessage.trim()}". Duration: ${durationText}.`,
        actionText: 'View Notice',
        link: '',
        type: 'account_suspended',
        badge: 'Suspended'
      }, io).catch(() => {});
    } catch (notifErr) {
      console.error('In-app notification error on user suspend:', notifErr.message);
    }

    // Dispatch Mobile Push Notification
    try {
      const pushService = require('../services/pushNotificationService');
      pushService.sendPushToUser(user._id, {
        title: '⚠️ Account Suspended by Admin',
        body: `Aapka account suspend kiya gaya hai. Reason: ${reason.trim()}.`,
        url: '/login',
        tag: 'user-suspension'
      }).catch(() => {});
    } catch (pushErr) {
      console.error('Push notification error on user suspend:', pushErr.message);
    }

    // Real-time Socket.IO Broadcast to immediately enforce logout & alert on user client
    if (io) {
      const payload = {
        targetId: user._id.toString(),
        userId: user._id.toString(),
        role: 'USER',
        status: 'SUSPENDED',
        isSuspended: true,
        type: user.suspensionDetails.type,
        reason: reason.trim(),
        noticeMessage: noticeMessage.trim(),
        suspendedAt: user.suspensionDetails.suspendedAt,
        suspendedUntil,
        durationText,
        message: `Your account has been suspended by Administrator: "${reason.trim()}". Notice: ${noticeMessage.trim()}`
      };

      io.to(`user_${user._id}`).emit('account_suspended', payload);
      io.to(user._id.toString()).emit('account_suspended', payload);
    }

    res.json({
      success: true,
      message: `User account suspended successfully (${durationText}). Disciplinary notice delivered.`,
      user
    });
  } catch (error) {
    console.error('suspendUser error:', error);
    res.status(500).json({ message: 'Error suspending user', error: error.message });
  }
};

/**
 * POST /api/admin/users/:id/reinstate
 * Lift an active suspension and restore User to ACTIVE status
 */
exports.reinstateUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.status = 'ACTIVE';
    user.suspensionDetails = {
      isSuspended: false,
      type: 'NONE',
      reason: '',
      noticeMessage: '',
      suspendedUntil: null
    };

    await user.save();

    const io = req.app.get('io');

    try {
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: user._id,
        recipientRole: 'USER',
        recipientModel: 'User',
        title: '✅ Account Suspension Lifted / अकाउंट पुनः सक्रिय',
        message: 'Aapke account par lagaya gaya suspension administrator dwara hata diya gaya hai. Ab aap platform ki sabhi services use kar sakte hain.',
        actionText: 'Go to Dashboard',
        link: '/dashboard',
        type: 'account_reinstated',
        badge: 'Active'
      }, io).catch(() => {});
    } catch (e) {}

    try {
      const pushService = require('../services/pushNotificationService');
      pushService.sendPushToUser(user._id, {
        title: '✅ Account Suspension Lifted',
        body: 'Aapka account fir se active ho gaya hai.',
        url: '/dashboard',
        tag: 'user-reinstated'
      }).catch(() => {});
    } catch (e) {}

    if (io) {
      const payload = {
        userId: user._id.toString(),
        role: 'USER',
        status: 'ACTIVE',
        isSuspended: false,
        message: 'Your account suspension has been lifted by Administrator. You are now active.'
      };
      io.to(`user_${user._id}`).emit('account_reinstated', payload);
      io.to(user._id.toString()).emit('account_reinstated', payload);
    }

    res.json({
      success: true,
      message: 'User suspension lifted. Account reinstated to ACTIVE status successfully.',
      user
    });
  } catch (error) {
    console.error('reinstateUser error:', error);
    res.status(500).json({ message: 'Error reinstating user', error: error.message });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting user', error: error.message });
  }
};

exports.approveUserBankDetails = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!user.bankDetails || !user.bankDetails.accountNumber) {
      return res.status(400).json({ message: 'No bank details submitted for this user.' });
    }

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    const updated = await User.findByIdAndUpdate(
      user._id,
      {
        $set: {
          'bankDetails.verificationStatus': 'APPROVED',
          'bankDetails.rejectionReason': '',
          'bankDetails.verifiedAt': new Date(),
          'bankDetails.verifiedBy': adminId,
          'bankDetails.isVerified': true
        }
      },
      { new: true, runValidators: false }
    ).select('-password');

    // Notify user via In-App / Push Notification
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: user._id,
        recipientRole: 'USER',
        recipientModel: 'User',
        title: 'Marketplace Bank Passbook Approved',
        message: 'Your bank passbook and account details have been verified and approved by Administrator. Marketplace payouts are now enabled.',
        actionText: 'View Earnings',
        link: '/marketplace/seller?tab=earnings',
        type: 'bank_verified',
        badge: 'Verified'
      }, io).catch(() => {});

      if (io) {
        io.to(`user_${user._id}`).emit('bank_status_updated', {
          userId: user._id,
          verificationStatus: 'APPROVED',
          bankDetails: updated.bankDetails,
          message: 'Your marketplace bank passbook has been approved by Administrator!'
        });
        io.to(user._id.toString()).emit('bank_status_updated', {
          userId: user._id,
          verificationStatus: 'APPROVED',
          bankDetails: updated.bankDetails,
          message: 'Your marketplace bank passbook has been approved by Administrator!'
        });
      }
    } catch (e) {}

    res.json({ message: 'User bank details approved successfully', user: updated });
  } catch (error) {
    console.error('approveUserBankDetails error:', error);
    res.status(500).json({ message: 'Error approving user bank details', error: error.message });
  }
};

exports.rejectUserBankDetails = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Rejection reason is required.' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    const updated = await User.findByIdAndUpdate(
      user._id,
      {
        $set: {
          'bankDetails.verificationStatus': 'REJECTED',
          'bankDetails.rejectionReason': reason.trim(),
          'bankDetails.verifiedAt': new Date(),
          'bankDetails.verifiedBy': adminId,
          'bankDetails.isVerified': false
        }
      },
      { new: true, runValidators: false }
    ).select('-password');

    // Notify user
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: user._id,
        recipientRole: 'USER',
        recipientModel: 'User',
        title: 'Bank Passbook Verification Rejected',
        message: `Your bank verification was rejected. Reason: ${reason.trim()}. Please re-upload a clear passbook or cancelled cheque copy.`,
        actionText: 'Update Bank Details',
        link: '/marketplace/seller?tab=earnings',
        type: 'bank_rejected',
        badge: 'Rejected'
      }, io).catch(() => {});

      if (io) {
        io.to(`user_${user._id}`).emit('bank_status_updated', {
          userId: user._id,
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          bankDetails: updated.bankDetails,
          message: `Your bank verification was rejected: ${reason.trim()}`
        });
        io.to(user._id.toString()).emit('bank_status_updated', {
          userId: user._id,
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          bankDetails: updated.bankDetails,
          message: `Your bank verification was rejected: ${reason.trim()}`
        });
      }
    } catch (e) {}

    res.json({ message: 'User bank details rejected successfully', user: updated });
  } catch (error) {
    console.error('rejectUserBankDetails error:', error);
    res.status(500).json({ message: 'Error rejecting user bank details', error: error.message });
  }
};

// --- Experts ---
exports.getExperts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    let query = {};
    if (req.query.verificationStatus) query.verificationStatus = req.query.verificationStatus;
    if (req.query.bankVerificationStatus) query['bankDetails.verificationStatus'] = req.query.bankVerificationStatus;
    if (req.query.status) query.status = req.query.status;
    if (req.query.categoryId) query.categoryId = req.query.categoryId;
    if (req.query.subCategoryId) query.subCategoryId = req.query.subCategoryId;
    
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, 'i');
      query.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { mobile: searchRegex }
      ];
    }

    // Auto-lift expired temporary suspensions
    await Expert.updateMany(
      {
        status: 'SUSPENDED',
        'suspensionDetails.type': 'TEMPORARY',
        'suspensionDetails.suspendedUntil': { $lte: new Date() }
      },
      {
        $set: {
          status: 'ACTIVE',
          'suspensionDetails.isSuspended': false,
          'suspensionDetails.type': 'NONE'
        }
      }
    ).exec().catch(() => {});

    const experts = await Expert.find(query)
      .select('-password')
      .populate('categoryId', 'name')
      .populate('subCategoryId', 'name')
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });
      
    const total = await Expert.countDocuments(query);

    res.json({
      data: experts,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching experts', error: error.message });
  }
};

exports.getExpertById = async (req, res) => {
  try {
    const expert = await Expert.findById(req.params.id)
      .select('-password')
      .populate('categoryId', 'name')
      .populate('subCategoryId', 'name');
    if (!expert) return res.status(404).json({ message: 'Expert not found' });
    res.json(expert);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching expert', error: error.message });
  }
};

exports.approveExpert = async (req, res) => {
  try {
    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    // Strict validation: check all mandatory documents for this expert
    let requirements = [];
    if (expert.categoryId) {
      requirements = await getRequirementsForCategory(expert.categoryId, expert.subCategoryId);
    }

    const mandatoryReqs = requirements.filter(r => r.isMandatory);
    if (mandatoryReqs.length > 0) {
      const documents = await ExpertDocument.find({ expertId: expert._id });
      
      const unverifiedMandatory = mandatoryReqs.filter(reqItem => {
        const doc = documents.find(d => 
          d.docKey === reqItem.docKey || 
          (d.requirementId && d.requirementId.toString() === reqItem._id.toString())
        );
        return !doc || doc.status !== 'VERIFIED';
      });

      if (unverifiedMandatory.length > 0) {
        return res.status(400).json({
          message: `Cannot approve expert: All mandatory category qualification documents must be verified first. Unverified document(s): ${unverifiedMandatory.map(m => m.name).join(', ')}`,
          unverifiedDocuments: unverifiedMandatory.map(m => ({ docKey: m.docKey, name: m.name }))
        });
      }
    }

    const adminId = (req.user && req.user._id) ? req.user._id : null;
    const updateFields = {
      verificationStatus: 'APPROVED',
      status: 'ACTIVE',
      approvedAt: new Date(),
      approvedBy: adminId,
      rejectionReason: '',
      isAutoApproved: false,
      approvalSource: 'MANUAL_ADMIN',
      manuallyApprovedAt: new Date(),
      manuallyApprovedBy: adminId
    };

    if (!expert.rates || expert.rates.chat < 5 || expert.rates.audio < 10 || expert.rates.video < 20) {
      updateFields.rates = {
        chat: Math.max(5, expert.rates?.chat || 5),
        audio: Math.max(10, expert.rates?.audio || 10),
        video: Math.max(20, expert.rates?.video || 20)
      };
      updateFields.pricePerMinute = Math.max(5, expert.pricePerMinute || 5);
    }

    const updated = await Expert.findByIdAndUpdate(
      expert._id,
      { $set: updateFields },
      { new: true, runValidators: false }
    ).select('-password');

    // Send notifications to expert
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: 'Expert Application Approved!',
        message: 'Congratulations! Your qualifications and professional documents have been verified. Your profile is now approved and active to receive consultation bookings.',
        type: 'expert_approved',
        badge: 'Approved',
        actionText: 'Go to dashboard',
        link: '/expert/dashboard'
      }, io).catch(() => {});

      if (io) {
        io.to(`user_${expert._id}`).emit('expert_status_updated', {
          verificationStatus: 'APPROVED',
          status: 'ACTIVE',
          message: 'Your expert application and qualification documents have been approved by Administrator.'
        });
      }
    } catch (e) {}

    res.json({ message: 'Expert approved successfully', expert: updated });
  } catch (error) {
    console.error('approveExpert error:', error);
    res.status(500).json({ message: 'Error approving expert', error: error.message });
  }
};

exports.rejectExpert = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || reason.trim() === '') {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    const updated = await Expert.findByIdAndUpdate(
      expert._id,
      {
        $set: {
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          rejectedAt: new Date(),
          rejectedBy: adminId,
          isAutoApproved: false,
          approvalSource: 'NOT_APPROVED'
        }
      },
      { new: true, runValidators: false }
    ).select('-password');

    // Send notification to expert
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: 'Expert Application Review Update',
        message: `Your application could not be approved at this time: "${reason.trim()}". Please review your documents and update as requested.`,
        type: 'expert_rejected',
        badge: 'Alert',
        actionText: 'Review documents',
        link: '/expert/settings'
      }, io).catch(() => {});

      if (io) {
        io.to(`user_${expert._id}`).emit('expert_status_updated', {
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          message: `Your application was rejected: "${reason.trim()}".`
        });
      }
    } catch (e) {}

    res.json({ message: 'Expert rejected', expert: updated });
  } catch (error) {
    console.error('rejectExpert error:', error);
    res.status(500).json({ message: 'Error rejecting expert', error: error.message });
  }
};

exports.approveExpertBankDetails = async (req, res) => {
  try {
    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    if (!expert.bankDetails || !expert.bankDetails.accountNumber) {
      return res.status(400).json({ message: 'No bank details submitted for this expert.' });
    }

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    const updated = await Expert.findByIdAndUpdate(
      expert._id,
      {
        $set: {
          'bankDetails.verificationStatus': 'APPROVED',
          'bankDetails.rejectionReason': '',
          'bankDetails.verifiedAt': new Date(),
          'bankDetails.verifiedBy': adminId
        }
      },
      { new: true, runValidators: false }
    ).select('-password');

    // Notify expert via In-App / Email Notification
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: 'Bank Details Approved',
        message: 'Your bank details and passbook document have been verified and approved by the Administrator. Payouts are now enabled.',
        actionText: 'View Bank Settings',
        link: '/expert/settings',
        type: 'bank_verified',
        badge: 'Verified'
      }, io).catch(() => {});

      // Instant Real-time Socket broadcast directly to expert
      if (io) {
        io.to(`user_${expert._id}`).emit('bank_status_updated', {
          expertId: expert._id,
          verificationStatus: 'APPROVED',
          bankDetails: updated.bankDetails,
          message: 'Your bank details and passbook have been verified and approved by Administrator!'
        });
        io.to(expert._id.toString()).emit('bank_status_updated', {
          expertId: expert._id,
          verificationStatus: 'APPROVED',
          bankDetails: updated.bankDetails,
          message: 'Your bank details and passbook have been verified and approved by Administrator!'
        });
      }
    } catch (e) {}

    res.json({ message: 'Bank details approved successfully', expert: updated });
  } catch (error) {
    console.error('approveExpertBankDetails error:', error);
    res.status(500).json({ message: 'Error approving bank details', error: error.message });
  }
};

exports.rejectExpertBankDetails = async (req, res) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Rejection reason is required.' });
    }

    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    const updated = await Expert.findByIdAndUpdate(
      expert._id,
      {
        $set: {
          'bankDetails.verificationStatus': 'REJECTED',
          'bankDetails.rejectionReason': reason.trim(),
          'bankDetails.verifiedAt': new Date(),
          'bankDetails.verifiedBy': adminId
        }
      },
      { new: true, runValidators: false }
    ).select('-password');

    // Notify expert via In-App / Email Notification
    try {
      const io = req.app.get('io');
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: 'Bank Details Verification Rejected',
        message: `Your bank verification was rejected: "${reason.trim()}". Please update your details and re-upload your passbook image.`,
        actionText: 'Update Bank Details',
        link: '/expert/settings',
        type: 'bank_rejected',
        badge: 'Alert'
      }, io).catch(() => {});

      // Instant Real-time Socket broadcast directly to expert
      if (io) {
        io.to(`user_${expert._id}`).emit('bank_status_updated', {
          expertId: expert._id,
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          bankDetails: updated.bankDetails,
          message: `Your bank verification was rejected: "${reason.trim()}". Please update and re-upload your passbook.`
        });
        io.to(expert._id.toString()).emit('bank_status_updated', {
          expertId: expert._id,
          verificationStatus: 'REJECTED',
          rejectionReason: reason.trim(),
          bankDetails: updated.bankDetails,
          message: `Your bank verification was rejected: "${reason.trim()}". Please update and re-upload your passbook.`
        });
      }
    } catch (e) {}

    res.json({ message: 'Bank details rejected', expert: updated });
  } catch (error) {
    console.error('rejectExpertBankDetails error:', error);
    res.status(500).json({ message: 'Error rejecting bank details', error: error.message });
  }
};

exports.updateExpertStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['ACTIVE', 'SUSPENDED', 'BLOCKED'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const expert = await Expert.findByIdAndUpdate(req.params.id, { status }, { new: true }).select('-password');
    if (!expert) return res.status(404).json({ message: 'Expert not found' });
    
    res.json({ message: 'Expert status updated', expert });
  } catch (error) {
    res.status(500).json({ message: 'Error updating expert status', error: error.message });
  }
};

/**
 * POST /api/admin/experts/:id/suspend
 * Temporarily suspend or indefinitely terminate an expert on disciplinary grounds,
 * and dispatch an official explanation notice explaining what mistake they made.
 */
exports.suspendExpert = async (req, res) => {
  try {
    const {
      type = 'TEMPORARY',
      durationDays = 3,
      customUntilDate,
      reason,
      noticeMessage
    } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Violation reason / category is required' });
    }

    if (!noticeMessage || !noticeMessage.trim()) {
      return res.status(400).json({ message: 'A detailed notice message explaining what mistake was made is required' });
    }

    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    let suspendedUntil = null;
    let durationText = 'Indefinite / Permanent';

    if (type === 'TEMPORARY') {
      if (customUntilDate) {
        suspendedUntil = new Date(customUntilDate);
      } else {
        const days = Math.max(1, Number(durationDays) || 3);
        suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
      }
      durationText = `Until ${suspendedUntil.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    }

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    expert.status = 'SUSPENDED';
    expert.onlineStatus = 'offline';
    
    if (!expert.suspensionDetails) {
      expert.suspensionDetails = {};
    }

    expert.suspensionDetails.isSuspended = true;
    expert.suspensionDetails.type = type === 'PERMANENT' ? 'PERMANENT' : 'TEMPORARY';
    expert.suspensionDetails.reason = reason.trim();
    expert.suspensionDetails.noticeMessage = noticeMessage.trim();
    expert.suspensionDetails.suspendedAt = new Date();
    expert.suspensionDetails.suspendedUntil = suspendedUntil;
    expert.suspensionDetails.suspendedBy = adminId;

    if (!Array.isArray(expert.suspensionDetails.actionHistory)) {
      expert.suspensionDetails.actionHistory = [];
    }

    expert.suspensionDetails.actionHistory.push({
      action: 'SUSPENDED',
      type: expert.suspensionDetails.type,
      reason: reason.trim(),
      noticeMessage: noticeMessage.trim(),
      suspendedUntil,
      actionAt: new Date(),
      actionBy: adminId
    });

    await expert.save();

    const io = req.app.get('io');

    // 1. Dispatch In-App Notification directly to Expert
    try {
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: '⚠️ Account Action: Temporary Suspension Notice',
        message: `Your account has been temporarily suspended by Administrator. Reason: ${reason.trim()}. Notice: "${noticeMessage.trim()}". Duration: ${durationText}. During this time, consultation services are restricted.`,
        actionText: 'View Official Notice',
        link: '/expert/dashboard',
        type: 'account_suspended',
        badge: 'Disciplinary'
      }, io).catch(() => {});
    } catch (notifErr) {
      console.error('In-app notification error on suspend:', notifErr.message);
    }

    // 2. Dispatch Mobile Push Notification (PWA / Web Push)
    try {
      const pushService = require('../services/pushNotificationService');
      pushService.sendPushToUser(expert._id, {
        title: '⚠️ Official Action Notice from Admin',
        body: `Aapka account suspend kiya gaya hai. Reason: ${reason.trim()}. Poori notice dekhne ke liye tap karein.`,
        url: '/expert/dashboard',
        tag: 'expert-suspension'
      }).catch(() => {});
    } catch (pushErr) {
      console.error('Push notification error on suspend:', pushErr.message);
    }

    // 3. Real-time Socket.IO Broadcast to force offline & display immediate modal/alert
    if (io) {
      const payload = {
        expertId: expert._id.toString(),
        status: 'SUSPENDED',
        isSuspended: true,
        type: expert.suspensionDetails.type,
        reason: reason.trim(),
        noticeMessage: noticeMessage.trim(),
        suspendedAt: expert.suspensionDetails.suspendedAt,
        suspendedUntil,
        durationText,
        message: `Your expert account has been suspended by Administrator: "${reason.trim()}". Notice: ${noticeMessage.trim()}`
      };

      io.to(`user_${expert._id}`).emit('account_suspended', payload);
      io.to(expert._id.toString()).emit('account_suspended', payload);
      // Public broadcast so users see expert offline immediately
      io.emit('expert_status_changed', { expertId: expert._id.toString(), onlineStatus: 'offline' });
    }

    res.json({
      success: true,
      message: `Expert account suspended successfully (${durationText}). Disciplinary notice delivered to expert.`,
      expert
    });
  } catch (error) {
    console.error('suspendExpert error:', error);
    res.status(500).json({ message: 'Error suspending expert', error: error.message });
  }
};

/**
 * POST /api/admin/experts/:id/reinstate
 * Lift an active suspension and restore the expert to ACTIVE status
 */
exports.reinstateExpert = async (req, res) => {
  try {
    const expert = await Expert.findById(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    const adminId = (req.user && req.user._id) ? req.user._id : null;

    expert.status = 'ACTIVE';
    if (!expert.suspensionDetails) expert.suspensionDetails = {};
    expert.suspensionDetails.isSuspended = false;
    expert.suspensionDetails.type = 'NONE';
    expert.suspensionDetails.suspendedUntil = null;

    if (!Array.isArray(expert.suspensionDetails.actionHistory)) {
      expert.suspensionDetails.actionHistory = [];
    }

    expert.suspensionDetails.actionHistory.push({
      action: 'REINSTATED',
      actionAt: new Date(),
      actionBy: adminId
    });

    await expert.save();

    const io = req.app.get('io');

    // 1. In-App Notification
    try {
      const { sendNotification } = require('../utils/notificationDispatcher');
      sendNotification({
        recipient: expert._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: '✅ Account Suspension Lifted / अकाउंट पुनः सक्रिय',
        message: 'Aapke account par lagaya gaya suspension administrator dwara hata diya gaya hai. Ab aap dashboard me jaakar online ho sakte hain aur consultation le sakte hain.',
        actionText: 'Go to Dashboard',
        link: '/expert/dashboard',
        type: 'account_reinstated',
        badge: 'Active'
      }, io).catch(() => {});
    } catch (e) {}

    // 2. Mobile Push Notification
    try {
      const pushService = require('../services/pushNotificationService');
      pushService.sendPushToUser(expert._id, {
        title: '✅ Account Suspension Lifted',
        body: 'Aapka account fir se active ho gaya hai. Consultation lene ke liye dashboard open karein.',
        url: '/expert/dashboard',
        tag: 'expert-reinstated'
      }).catch(() => {});
    } catch (e) {}

    // 3. Socket broadcast
    if (io) {
      const payload = {
        expertId: expert._id.toString(),
        status: 'ACTIVE',
        isSuspended: false,
        message: 'Your account suspension has been lifted by Administrator. You are now active.'
      };
      io.to(`user_${expert._id}`).emit('account_reinstated', payload);
      io.to(expert._id.toString()).emit('account_reinstated', payload);
    }

    res.json({
      success: true,
      message: 'Expert suspension lifted. Account reinstated to ACTIVE status successfully.',
      expert
    });
  } catch (error) {
    console.error('reinstateExpert error:', error);
    res.status(500).json({ message: 'Error reinstating expert', error: error.message });
  }
};

exports.deleteExpert = async (req, res) => {
  try {
    const expert = await Expert.findByIdAndDelete(req.params.id);
    if (!expert) return res.status(404).json({ message: 'Expert not found' });
    res.json({ message: 'Expert deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting expert', error: error.message });
  }
};

// --- Categories ---
exports.getCategories = async (req, res) => {
  try {
    let query = {};
    if (req.query.status) query.status = req.query.status;
    
    const categories = await Category.find(query).sort({ createdAt: -1 });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching categories', error: error.message });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const { name, slug, description, status, commissionRate, image } = req.body;
    
    // Simple validation
    if (!name || !slug) return res.status(400).json({ message: 'Name and slug are required' });

    let parsedCommission = null;
    if (commissionRate !== undefined && commissionRate !== null && commissionRate !== '') {
      parsedCommission = Number(commissionRate);
      if (isNaN(parsedCommission) || parsedCommission < 0 || parsedCommission > 100) {
        return res.status(400).json({ message: 'Commission rate must be a valid percentage between 0 and 100' });
      }
    }
    
    const exists = await Category.findOne({ name });
    if (exists) return res.status(400).json({ message: 'Category name already exists' });

    const category = new Category({
      name,
      slug,
      description,
      status,
      image: image || '',
      commissionRate: parsedCommission
    });
    await category.save();
    
    res.status(201).json({ message: 'Category created', category });
  } catch (error) {
    res.status(500).json({ message: 'Error creating category', error: error.message });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const { name, slug, description, status, commissionRate } = req.body;
    
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ message: 'Category not found' });
    
    if (name) category.name = name;
    if (slug) category.slug = slug;
    if (description !== undefined) category.description = description;
    if (status) category.status = status;
    if (image !== undefined) category.image = image;

    if (commissionRate !== undefined) {
      if (commissionRate === null || commissionRate === '') {
        category.commissionRate = null; // Revert to global platform default
      } else {
        const parsedCommission = Number(commissionRate);
        if (isNaN(parsedCommission) || parsedCommission < 0 || parsedCommission > 100) {
          return res.status(400).json({ message: 'Commission rate must be a valid percentage between 0 and 100' });
        }
        category.commissionRate = parsedCommission;
      }
    }
    
    await category.save();
    res.json({ message: 'Category updated', category });
  } catch (error) {
    res.status(500).json({ message: 'Error updating category', error: error.message });
  }
};

exports.deleteCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ message: 'Category not found' });
    
    await Category.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting category', error: error.message });
  }
};

// --- SubCategories ---
exports.getSubCategories = async (req, res) => {
  try {
    let query = {};
    if (req.query.categoryId) query.categoryId = req.query.categoryId;
    if (req.query.status) query.status = req.query.status;
    
    const subCategories = await SubCategory.find(query).populate('categoryId', 'name').sort({ createdAt: -1 });
    res.json(subCategories);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching sub-categories', error: error.message });
  }
};

exports.createSubCategory = async (req, res) => {
  try {
    const { name, slug, categoryId, description, status } = req.body;
    
    if (!name || !slug || !categoryId) return res.status(400).json({ message: 'Name, slug, and categoryId are required' });
    
    const category = await Category.findById(categoryId);
    if (!category) return res.status(400).json({ message: 'Parent category not found' });
    if (category.status !== 'ACTIVE') return res.status(400).json({ message: 'Cannot create sub-category for an inactive category' });

    const exists = await SubCategory.findOne({ name, categoryId });
    if (exists) return res.status(400).json({ message: 'Sub-category name already exists in this category' });

    const subCategory = new SubCategory({ name, slug, categoryId, description, status });
    await subCategory.save();
    
    res.status(201).json({ message: 'Sub-category created', subCategory });
  } catch (error) {
    res.status(500).json({ message: 'Error creating sub-category', error: error.message });
  }
};

exports.updateSubCategory = async (req, res) => {
  try {
    const { name, slug, categoryId, description, status } = req.body;
    
    const subCategory = await SubCategory.findById(req.params.id);
    if (!subCategory) return res.status(404).json({ message: 'Sub-category not found' });
    
    if (name) subCategory.name = name;
    if (slug) subCategory.slug = slug;
    if (categoryId) subCategory.categoryId = categoryId;
    if (description !== undefined) subCategory.description = description;
    if (status) subCategory.status = status;
    
    await subCategory.save();
    res.json({ message: 'Sub-category updated', subCategory });
  } catch (error) {
    res.status(500).json({ message: 'Error updating sub-category', error: error.message });
  }
};

// --- Admin Profile ---
exports.getAdminProfile = async (req, res) => {
  try {
    const admin = await Admin.findById(req.user._id).select('-password');
    if (!admin) return res.status(404).json({ message: 'Admin not found' });
    res.json(admin);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching profile', error: error.message });
  }
};

exports.updateAdminProfile = async (req, res) => {
  try {
    const { name, mobile, location, bio, profileImage } = req.body;
    
    const admin = await Admin.findById(req.user._id);
    if (!admin) return res.status(404).json({ message: 'Admin not found' });
    
    if (name) admin.name = name;
    if (mobile !== undefined) admin.mobile = mobile;
    if (location !== undefined) admin.location = location;
    if (bio !== undefined) admin.bio = bio;
    if (profileImage !== undefined) {
      if (typeof profileImage === 'string' && profileImage.length > 0) {
        const approxBytes = Math.round((profileImage.length * 3) / 4);
        if (approxBytes > 1.2 * 1024 * 1024) {
          return res.status(400).json({ message: 'Profile photo size exceeds maximum 1MB limit.' });
        }
      }
      admin.profileImage = profileImage;
    }
    
    await admin.save();
    
    res.json({ message: 'Profile updated successfully', user: {
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      mobile: admin.mobile,
      location: admin.location,
      bio: admin.bio,
      profileImage: admin.profileImage
    } });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ message: 'Error updating profile', error: error.message });
  }
};

// --- Sidebar Stats (lightweight) ---
exports.getSidebarStats = async (req, res) => {
  try {
    const Report = require('../models/Report');
    const [
      pendingExperts,
      totalConsultations,
      pendingConsultations,
      totalUsers,
      totalExperts,
      pendingInquiries,
      flaggedReviews,
      totalReviews,
      pendingReports
    ] = await Promise.all([
      Expert.countDocuments({ verificationStatus: 'PENDING' }),
      Consultation.countDocuments(),
      Consultation.countDocuments({ status: 'scheduled' }),
      User.countDocuments(),
      Expert.countDocuments(),
      ContactInquiry.countDocuments({ status: 'PENDING' }),
      Review.countDocuments({ status: 'FLAGGED' }),
      Review.countDocuments(),
      Report.countDocuments({ status: { $in: ['PENDING', 'UNDER_REVIEW'] } })
    ]);

    res.json({
      pendingExperts,
      totalConsultations,
      pendingConsultations,
      totalUsers,
      totalExperts,
      pendingInquiries,
      flaggedReviews,
      totalReviews,
      pendingReports
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching sidebar stats', error: error.message });
  }
};

// --- Consultations ---
exports.getAllConsultations = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    let query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.type) query.type = req.query.type;

    if (req.query.search) {
      // Search is done after populate, so we handle this differently
    }

    const consultations = await Consultation.find(query)
      .populate('user', 'name email profileImage')
      .populate('expert', 'name email profileImage specialty categoryId')
      .sort({ startTime: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Consultation.countDocuments(query);

    res.json({
      data: consultations,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching consultations', error: error.message });
  }
};

exports.getConsultationById = async (req, res) => {
  try {
    const consultation = await Consultation.findById(req.params.id)
      .populate('user', 'name email mobile profileImage')
      .populate('expert', 'name email mobile profileImage specialty categoryId');
    if (!consultation) return res.status(404).json({ message: 'Consultation not found' });
    res.json(consultation);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching consultation', error: error.message });
  }
};

exports.updateConsultationStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowed = ['scheduled', 'ongoing', 'completed', 'cancelled'];
    if (!allowed.includes(status)) return res.status(400).json({ message: 'Invalid status' });

    const consultation = await Consultation.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    ).populate('user', 'name email').populate('expert', 'name email');

    if (!consultation) return res.status(404).json({ message: 'Consultation not found' });
    res.json({ message: 'Status updated', consultation });
  } catch (error) {
    res.status(500).json({ message: 'Error updating consultation status', error: error.message });
  }
};

exports.getConsultationStats = async (req, res) => {
  try {
    const total = await Consultation.countDocuments();
    const scheduled = await Consultation.countDocuments({ status: 'scheduled' });
    const ongoing = await Consultation.countDocuments({ status: 'ongoing' });
    const completed = await Consultation.countDocuments({ status: 'completed' });
    const cancelled = await Consultation.countDocuments({ status: 'cancelled' });

    const totalRevenue = await Consultation.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: null, total: { $sum: '$cost' } } }
    ]);

    const last6Months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      d.setDate(1); d.setHours(0, 0, 0, 0);
      const nextMonth = new Date(d);
      nextMonth.setMonth(nextMonth.getMonth() + 1);

      const count = await Consultation.countDocuments({ createdAt: { $gte: d, $lt: nextMonth } });
      const rev = await Consultation.aggregate([
        { $match: { createdAt: { $gte: d, $lt: nextMonth }, status: 'completed' } },
        { $group: { _id: null, total: { $sum: '$cost' } } }
      ]);

      last6Months.push({
        name: d.toLocaleDateString('en-US', { month: 'short' }),
        consultations: count,
        revenue: rev[0]?.total || 0
      });
    }

    res.json({
      total, scheduled, ongoing, completed, cancelled,
      totalRevenue: totalRevenue[0]?.total || 0,
      last6Months
    });
  } catch (error) {
    res.status(500).json({ message: 'Error fetching consultation stats', error: error.message });
  }
};

// GET /api/admin/global-search?q=...
exports.globalSearch = async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) {
      return res.json({ users: [], experts: [], consultations: [] });
    }
    const regex = new RegExp(q, 'i');

    const [users, experts, consultations] = await Promise.all([
      User.find({
        $or: [{ name: regex }, { email: regex }, { mobile: regex }]
      }).select('name email role status profileImage createdAt').limit(6),

      Expert.find({
        $or: [{ name: regex }, { email: regex }, { specialty: regex }, { specialization: regex }]
      }).select('name email specialty categoryId status verificationStatus profileImage rating rates').populate('categoryId', 'name').limit(6),

      Consultation.find({})
        .populate({
          path: 'user',
          select: 'name email profileImage',
          match: { $or: [{ name: regex }, { email: regex }] }
        })
        .populate({
          path: 'expert',
          select: 'name email profileImage specialty',
          match: { $or: [{ name: regex }, { email: regex }] }
        })
        .sort({ createdAt: -1 })
        .limit(10)
    ]);

    const matchingConsultations = consultations
      .filter(c => c.user || c.expert)
      .slice(0, 5);

    res.json({
      users,
      experts,
      consultations: matchingConsultations
    });
  } catch (error) {
    res.status(500).json({ message: 'Global search error', error: error.message });
  }
};

// ==========================================
// ADMINISTRATORS MANAGEMENT CONTROLLERS
// ==========================================

// GET /api/admin/administrators
exports.getAdministrators = async (req, res) => {
  try {
    const admins = await Admin.find()
      .select('-password')
      .sort({ createdAt: -1 });
    res.json(admins);
  } catch (error) {
    res.status(500).json({ message: 'Error fetching administrators', error: error.message });
  }
};

// POST /api/admin/administrators
exports.createAdministrator = async (req, res) => {
  try {
    // Only SUPER_ADMIN can create other administrators
    if (req.user && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ 
        message: 'Forbidden: Only Super Administrators have permission to create or invite administrators.' 
      });
    }

    const { name, email, password, mobile, role, permissions } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Administrator full name is required' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email address (e.g. Gmail) is required' });
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({ message: 'Please provide a valid email address' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingAdmin = await Admin.findOne({ email: normalizedEmail });
    if (existingAdmin) {
      return res.status(400).json({ message: 'An administrator with this email already exists' });
    }

    const assignedRole = role && ['ADMIN', 'SUPER_ADMIN'].includes(role) ? role : 'ADMIN';
    const assignedPermissions = assignedRole === 'SUPER_ADMIN' 
      ? ['*'] 
      : (Array.isArray(permissions) ? permissions : []);

    const newAdmin = new Admin({
      name: name.trim(),
      email: normalizedEmail,
      password, // hashed automatically by Admin pre('save') hook
      mobile: mobile ? mobile.trim() : '',
      role: assignedRole,
      permissions: assignedPermissions,
      status: 'ACTIVE'
    });

    await newAdmin.save();

    const created = await Admin.findById(newAdmin._id).select('-password');
    res.status(201).json({
      message: 'Administrator account created successfully. They can now log in to the admin panel with these credentials.',
      admin: created
    });
  } catch (error) {
    res.status(500).json({ message: 'Error creating administrator', error: error.message });
  }
};

// PATCH /api/admin/administrators/:id/permissions
exports.updateAdministratorPermissions = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Forbidden: Only Super Administrators can modify administrator roles and permissions' });
    }

    const { id } = req.params;
    const { role, permissions } = req.body;

    const targetAdmin = await Admin.findById(id);
    if (!targetAdmin) {
      return res.status(404).json({ message: 'Administrator not found' });
    }

    // Safety: Cannot demote self if target is the only remaining Super Admin
    if (targetAdmin._id.toString() === req.user._id.toString() && role && role !== 'SUPER_ADMIN') {
      const superAdminCount = await Admin.countDocuments({ role: 'SUPER_ADMIN', status: 'ACTIVE' });
      if (superAdminCount <= 1) {
        return res.status(400).json({ message: 'Cannot demote the only remaining active Super Administrator' });
      }
    }

    if (role && ['ADMIN', 'SUPER_ADMIN'].includes(role)) {
      targetAdmin.role = role;
    }

    if (targetAdmin.role === 'SUPER_ADMIN') {
      targetAdmin.permissions = ['*'];
    } else if (Array.isArray(permissions)) {
      targetAdmin.permissions = permissions;
    }

    await targetAdmin.save();

    const updated = await Admin.findById(id).select('-password');
    res.json({ message: 'Administrator permissions updated successfully', admin: updated });
  } catch (error) {
    res.status(500).json({ message: 'Error updating administrator permissions', error: error.message });
  }
};

// PATCH /api/admin/administrators/:id/status
exports.updateAdministratorStatus = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Forbidden: Only Super Administrators can update administrator account status' });
    }

    const { id } = req.params;
    const { status } = req.body;

    if (!['ACTIVE', 'SUSPENDED'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status. Must be ACTIVE or SUSPENDED.' });
    }

    // Safety: Admin cannot suspend themselves
    if (req.user && req.user._id && req.user._id.toString() === id.toString()) {
      return res.status(400).json({ message: 'You cannot suspend your own administrator account' });
    }

    const admin = await Admin.findByIdAndUpdate(
      id,
      { $set: { status } },
      { new: true }
    ).select('-password');

    if (!admin) {
      return res.status(404).json({ message: 'Administrator not found' });
    }

    res.json({ message: `Administrator status updated to ${status}`, admin });
  } catch (error) {
    res.status(500).json({ message: 'Error updating administrator status', error: error.message });
  }
};

// PATCH /api/admin/administrators/:id/password
exports.updateAdministratorPassword = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Forbidden: Only Super Administrators can reset administrator passwords' });
    }

    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long' });
    }

    const admin = await Admin.findById(id);
    if (!admin) {
      return res.status(404).json({ message: 'Administrator not found' });
    }

    admin.password = newPassword; // hashed automatically on save
    await admin.save();

    res.json({ message: 'Administrator password updated successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error updating password', error: error.message });
  }
};

// DELETE /api/admin/administrators/:id
exports.deleteAdministrator = async (req, res) => {
  try {
    if (req.user && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ message: 'Forbidden: Only Super Administrators can delete administrators' });
    }

    const { id } = req.params;

    // Safety: Admin cannot delete themselves
    if (req.user && req.user._id && req.user._id.toString() === id.toString()) {
      return res.status(400).json({ message: 'You cannot delete your own administrator account' });
    }

    // Safety: Ensure at least one active admin remains in system
    const activeAdminCount = await Admin.countDocuments({ status: 'ACTIVE' });
    const targetAdmin = await Admin.findById(id);
    if (targetAdmin?.status === 'ACTIVE' && activeAdminCount <= 1) {
      return res.status(400).json({ message: 'Cannot delete the only remaining active administrator in the system' });
    }

    const deleted = await Admin.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Administrator not found' });
    }

    res.json({ message: 'Administrator account deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Error deleting administrator', error: error.message });
  }
};

// ==========================================
// BROADCAST ANNOUNCEMENTS TO USERS & EXPERTS
// ==========================================

// POST /api/admin/broadcast
exports.sendBroadcastNotification = async (req, res) => {
  try {
    const { targetAudience, title, message, badge, link, actionText } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Notification title is required' });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Notification message is required' });
    }

    const audience = targetAudience || 'ALL'; // 'ALL', 'USERS', 'EXPERTS'
    const cleanTitle = title.trim();
    const cleanMessage = message.trim();
    const cleanBadge = (badge || 'Important').trim();
    const cleanLink = (link || '').trim();
    const cleanActionText = (actionText || '').trim();

    let targetUsers = [];
    let targetExperts = [];

    if (audience === 'ALL' || audience === 'USERS') {
      targetUsers = await User.find({ status: { $ne: 'BLOCKED' } }).select('_id');
    }

    if (audience === 'ALL' || audience === 'EXPERTS') {
      targetExperts = await Expert.find({ status: { $ne: 'BLOCKED' } }).select('_id');
    }

    const Notification = require('../models/Notification');
    const notificationsToInsert = [];

    targetUsers.forEach((u) => {
      notificationsToInsert.push({
        recipient: u._id,
        recipientRole: 'USER',
        recipientModel: 'User',
        title: cleanTitle,
        message: cleanMessage,
        type: 'system_alert',
        badge: cleanBadge,
        link: cleanLink,
        actionText: cleanActionText,
        isRead: false,
        createdAt: new Date()
      });
    });

    targetExperts.forEach((e) => {
      notificationsToInsert.push({
        recipient: e._id,
        recipientRole: 'EXPERT',
        recipientModel: 'Expert',
        title: cleanTitle,
        message: cleanMessage,
        type: 'system_alert',
        badge: cleanBadge,
        link: cleanLink,
        actionText: cleanActionText,
        isRead: false,
        createdAt: new Date()
      });
    });

    if (notificationsToInsert.length > 0) {
      await Notification.insertMany(notificationsToInsert, { ordered: false });
    }

    // Record in BroadcastLog history
    const BroadcastLog = require('../models/BroadcastLog');
    const broadcastRecord = await BroadcastLog.create({
      title: cleanTitle,
      message: cleanMessage,
      targetAudience: audience,
      badge: cleanBadge,
      link: cleanLink,
      actionText: cleanActionText,
      recipientsCount: {
        users: targetUsers.length,
        experts: targetExperts.length,
        total: notificationsToInsert.length
      },
      sentBy: req.user?.name || req.user?.email || 'Administrator',
      sentAt: new Date()
    });

    // Real-time Socket.io push to all online users and experts
    const io = req.app.get('io');
    if (io) {
      const payload = {
        title: cleanTitle,
        message: cleanMessage,
        badge: cleanBadge,
        link: cleanLink,
        actionText: cleanActionText,
        type: 'system_alert',
        createdAt: new Date()
      };
      if (audience === 'ALL' || audience === 'USERS') {
        io.to('role_USER').emit('new_notification', payload);
      }
      if (audience === 'ALL' || audience === 'EXPERTS') {
        io.to('role_EXPERT').emit('new_notification', payload);
      }
      io.emit('admin_broadcast_announcement', payload);
    }

    return res.status(201).json({
      success: true,
      message: `Important broadcast sent successfully to ${targetUsers.length} Users and ${targetExperts.length} Experts (${notificationsToInsert.length} total recipients)!`,
      broadcast: broadcastRecord
    });
  } catch (error) {
    console.error('Send broadcast notification error:', error);
    return res.status(500).json({ success: false, message: 'Failed to send broadcast notification' });
  }
};

// GET /api/admin/broadcasts
exports.getBroadcastHistory = async (req, res) => {
  try {
    const BroadcastLog = require('../models/BroadcastLog');
    const broadcasts = await BroadcastLog.find().sort({ createdAt: -1 }).limit(50);
    return res.json({ success: true, broadcasts });
  } catch (error) {
    console.error('Get broadcast history error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch broadcast history' });
  }
};



