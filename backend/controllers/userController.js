const User = require('../models/User');
const Expert = require('../models/Expert');
const Category = require('../models/Category');
const SubCategory = require('../models/SubCategory');
const Setting = require('../models/Setting');
const { searchExperts, getGlobalSearchResults } = require('../utils/searchHelper');
const { findLinkedExpertForAccount } = require('../utils/selfConsultationGuard');

// GET /api/user/profile
exports.getMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    const linkedExpert = await findLinkedExpertForAccount(user);
    const payload = user.toObject();
    payload.selfExpertId = linkedExpert?._id ? linkedExpert._id.toString() : null;
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// POST /api/user/saved-experts/:id
exports.toggleSaveExpert = async (req, res) => {
  try {
    let user = await User.findById(req.user._id);
    if (!user) {
      user = await Expert.findById(req.user._id);
    }
    if (!user) return res.status(404).json({ message: 'Account not found' });
    const expertId = req.params.id;

    if (!user.savedExperts) user.savedExperts = [];
    const isSaved = user.savedExperts.some(id => id.toString() === expertId.toString());
    if (isSaved) {
      user.savedExperts = user.savedExperts.filter(id => id.toString() !== expertId.toString());
    } else {
      user.savedExperts.push(expertId);
    }

    await user.save();
    res.json({ isSaved: !isSaved, savedExperts: user.savedExperts });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/user/saved-experts
exports.getSavedExperts = async (req, res) => {
  try {
    let user = await User.findById(req.user._id).populate({
      path: 'savedExperts',
      select: 'name profileImage specialty categoryId subCategoryId pricePerMinute hourlyRate rates consultationServices rating onlineStatus isVerified bio experience',
      populate: [
        { path: 'categoryId', select: 'name' },
        { path: 'subCategoryId', select: 'name' }
      ]
    });
    if (!user) {
      user = await Expert.findById(req.user._id).populate({
        path: 'savedExperts',
        select: 'name profileImage specialty categoryId subCategoryId pricePerMinute hourlyRate rates consultationServices rating onlineStatus isVerified bio experience',
        populate: [
          { path: 'categoryId', select: 'name' },
          { path: 'subCategoryId', select: 'name' }
        ]
      });
    }
    res.json(user?.savedExperts || []);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// PATCH /api/user/profile
exports.updateMyProfile = async (req, res) => {
  try {
    // Validate profileImage size (strictly max 1MB)
    if (req.body.profileImage && typeof req.body.profileImage === 'string') {
      const approxBytes = Math.round((req.body.profileImage.length * 3) / 4);
      if (approxBytes > 1.2 * 1024 * 1024) {
        return res.status(400).json({ message: 'Profile image size exceeds maximum 1MB limit. Please upload a compressed image.' });
      }
    }

    // Whitelist only safe fields - never allow role/status escalation
    const allowed = ['name', 'mobile', 'gender', 'dateOfBirth', 'location', 'bio', 'profileImage', 'latitude', 'longitude'];
    const updates = {};
    allowed.forEach(field => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    const user = await User.findByIdAndUpdate(
      req.user._id,
      updates,
      { new: true, runValidators: true }
    ).select('-password');

    res.json({ message: 'Profile updated successfully', user });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/user/experts — only APPROVED + ACTIVE experts with fuzzy search & scoring
exports.getPublicExperts = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const searchTerm = req.query.search || req.query.q || '';
    const categoryId = req.query.categoryId || null;
    const subCategoryId = req.query.subCategoryId || null;
    const onlineStatus = req.query.onlineStatus || null;
    const latitude = req.query.latitude || req.query.lat || (req.user?.latitude);
    const longitude = req.query.longitude || req.query.lng || req.query.lon || (req.user?.longitude);

    const result = await searchExperts({
      searchTerm,
      categoryId,
      subCategoryId,
      onlineStatus,
      page,
      limit,
      latitude,
      longitude
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/user/experts/:id
exports.getPublicExpertById = async (req, res) => {
  try {
    const expert = await Expert.findOne({
      _id: req.params.id,
      verificationStatus: 'APPROVED',
      status: 'ACTIVE'
    })
      .select('name specialty qualification specialization experience bio languages country rates consultationServices pricePerMinute rating reviewsCount profileImage categoryId subCategoryId onlineStatus status verificationStatus availability')
      .populate('categoryId', 'name slug')
      .populate('subCategoryId', 'name slug');

    if (!expert) {
      return res.status(404).json({ message: 'Expert not found or not available' });
    }

    res.json(expert);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/user/categories
exports.getPublicCategories = async (req, res) => {
  try {
    const categories = await Category.find({ status: 'ACTIVE' }).sort({ name: 1 });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/user/categories/:categoryId/subcategories
exports.getPublicSubCategories = async (req, res) => {
  try {
    const subCategories = await SubCategory.find({
      categoryId: req.params.categoryId,
      status: 'ACTIVE'
    }).sort({ name: 1 });
    res.json(subCategories);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const PUBLIC_STATS_CACHE_TTL_MS = 30 * 1000;
const PUBLIC_SETTINGS_CACHE_TTL_MS = 60 * 1000;
let publicStatsCache = null;
let publicSettingsCache = null;

exports.invalidatePublicSettingsCache = () => {
  publicStatsCache = null;
  publicSettingsCache = null;
};

// GET /api/public/stats
exports.getPublicStats = async (req, res) => {
  try {
    if (publicStatsCache && Date.now() - publicStatsCache.timestamp < PUBLIC_STATS_CACHE_TTL_MS) {
      return res.json(publicStatsCache.data);
    }

    const [usersCount, verifiedExpertsCount, totalExpertsCount, settings] = await Promise.all([
      User.countDocuments(),
      Expert.countDocuments({
        $or: [
          { isVerified: true },
          { verificationStatus: 'APPROVED' }
        ]
      }),
      Expert.countDocuments(),
      Setting.findOne({ singletonKey: 'GLOBAL_SETTINGS' }).lean()
    ]);

    const finalExperts = verifiedExpertsCount > 0 ? verifiedExpertsCount : totalExpertsCount;
    const enableFreeChat = settings ? settings.enableFreeChat !== false : true;
    const freeChatDurationMinutes = settings?.freeChatDurationMinutes || 5;

    const payload = {
      success: true,
      usersCount,
      verifiedExpertsCount: finalExperts,
      enableFreeChat,
      freeChatDurationMinutes,
      platformName: settings?.platformName || 'ExpertHub',
      supportEmail: settings?.supportEmail || 'support@stitchplatform.com',
      contactPhone: settings?.contactPhone || '+91 98765 43210',
      address: settings?.address || 'Plot 42, Tech Park, Bengaluru, Karnataka, India'
    };

    publicStatsCache = { data: payload, timestamp: Date.now() };
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/public/settings
exports.getPublicSettings = async (req, res) => {
  try {
    if (publicSettingsCache && Date.now() - publicSettingsCache.timestamp < PUBLIC_SETTINGS_CACHE_TTL_MS) {
      return res.json(publicSettingsCache.data);
    }

    let settings = await Setting.findOne({ singletonKey: 'GLOBAL_SETTINGS' }).lean();
    if (!settings) {
      const created = await Setting.create({ singletonKey: 'GLOBAL_SETTINGS' });
      settings = created.toObject();
    }

    const payload = {
      success: true,
      platformName: settings?.platformName || 'ExpertHub',
      platformLogo: settings?.platformLogo || '',
      heroSlides: settings?.heroSlides || [],
      homeStats: settings?.homeStats || {
        stat1Value: '100k+',
        stat1Label: 'Consultations',
        stat2Value: '4.9',
        stat2Label: 'Avg. Rating',
        stat3Value: 'Top 1%',
        stat3Label: 'Vetted Minds',
      },
      socialLinks: settings?.socialLinks || {
        instagram: '',
        facebook: '',
        twitter: '',
        linkedin: '',
        youtube: ''
      },
      supportEmail: settings?.supportEmail || 'support@stitchplatform.com',
      contactPhone: settings?.contactPhone || '+91 98765 43210',
      address: settings?.address || 'Plot 42, Tech Park, Bengaluru, Karnataka, India',
      enableMarketplace: settings ? settings.enableMarketplace !== false : true,
      enableFreeChat: settings ? settings.enableFreeChat !== false : true,
      freeChatDurationMinutes: settings?.freeChatDurationMinutes || 5,
      platformCommissionRate: Number(settings?.platformCommissionRate ?? 20),
      minimumExpertDistanceKm: settings?.minimumExpertDistanceKm || 0,
      payoutDaysInterval: Number(settings?.payoutDaysInterval ?? 7),
      payoutEstimatedDays: Number(settings?.payoutEstimatedDays ?? 3),
      minPayoutAmount: Number(settings?.minPayoutAmount ?? 100),
      callSafetyTips: settings?.callSafetyTips || '• अपनी प्राइवेसी बनाए रखने के लिए अपना मोबाइल नंबर, नाम, पता, बैंक A/C नंबर या OTP किसी से शेयर न करें।\n• प्लेटफॉर्म के बाहर किसी से भी पैसे का लेन-देन न करें।\n• किसी भी असुरक्षित स्थान पर किसी से व्यक्तिगत रूप से न मिलें।\n• किसी के बहकावे अथवा लालच के शिकार न हों।'
    };

    publicSettingsCache = { data: payload, timestamp: Date.now() };
    res.json(payload);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// GET /api/public/search?q=...
exports.globalSearch = async (req, res) => {
  try {
    const q = (req.query.q || req.query.search || '').trim();
    const limit = parseInt(req.query.limit) || 6;
    const result = await getGlobalSearchResults(q, limit);
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: 'Search error', error: error.message });
  }
};

// POST /api/user/experts/:id/notify-connect or /api/public/experts/:id/notify-connect
exports.notifyExpertConnect = async (req, res) => {
  try {
    const expertId = req.params.id;
    const expert = await Expert.findById(expertId).select('name email onlineStatus notificationPreferences');
    if (!expert) {
      return res.status(404).json({ message: 'Expert not found' });
    }

    let userName = 'A prospective client';
    let userContact = '';

    // Check req.user or parse bearer token
    let currentUser = req.user;
    if (!currentUser && req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      try {
        const token = req.headers.authorization.split(' ')[1];
        const jwt = require('jsonwebtoken');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key-change-in-production', { algorithms: ['HS256'] });
        const User = require('../models/User');
        currentUser = await User.findById(decoded.id).select('name mobile email');
      } catch (e) { }
    }

    if (currentUser) {
      userName = currentUser.name || userName;
      userContact = currentUser.mobile || currentUser.email || '';
    } else if (req.body?.userName) {
      userName = req.body.userName;
      userContact = req.body.userContact || '';
    }

    const { sendNotification } = require('../utils/notificationDispatcher');
    await sendNotification({
      recipient: expert._id,
      recipientRole: 'EXPERT',
      recipientModel: 'Expert',
      title: 'Consultation Call Request / नया कॉल अनुरोध',
      message: `${userName}${userContact ? ` (${userContact})` : ''} wants to consult with you! Please go online to accept calls/chats.`,
      type: 'consultation_request',
      link: '/expert/schedule',
      actionText: 'Go Online',
      badge: 'Offline Request'
    });

    res.json({
      success: true,
      message: `Notification sent to ${expert.name}! Expert has been notified to come online.`
    });
  } catch (error) {
    console.error('Error sending connect notification to expert:', error);
    res.status(500).json({ message: 'Failed to notify expert', error: error.message });
  }
};


