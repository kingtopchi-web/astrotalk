const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const Expert = require('../models/Expert');
const { getAdminMinimumDistanceKm, filterExpertsByMinimumDistance, extractCoordinates } = require('../utils/distanceHelper');

const PUBLIC_EXPERT_FIELDS = 'name specialty qualification specialization experience bio languages country latitude longitude location rates consultationServices pricePerMinute rating reviewsCount profileImage categoryId subCategoryId onlineStatus status verificationStatus availability';

// @route   GET /api/experts
// @desc    Get all experts with filtering and search
router.get('/', async (req, res) => {
  try {
    const { 
      search, 
      category, 
      subCategory, 
      status, 
      rating, 
      minPrice, 
      maxPrice, 
      page = 1, 
      limit = 10 
    } = req.query;

    let query = {};

    // Only active, approved experts are publicly listed
    query.verificationStatus = 'APPROVED';
    query.status = 'ACTIVE';

    // Search by name, specialty, or specialization safely
    if (typeof search === 'string' && search.trim()) {
      const cleanSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: cleanSearch, $options: 'i' } },
        { specialty: { $regex: cleanSearch, $options: 'i' } },
        { specialization: { $regex: cleanSearch, $options: 'i' } }
      ];
    }

    if (category && typeof category === 'string') query.categoryId = category;
    if (subCategory && typeof subCategory === 'string') query.subCategoryId = subCategory;
    if (rating && !isNaN(Number(rating))) query.rating = { $gte: Number(rating) };

    if (minPrice || maxPrice) {
      query['rates.chat'] = {};
      if (minPrice && !isNaN(Number(minPrice))) query['rates.chat'].$gte = Number(minPrice);
      if (maxPrice && !isNaN(Number(maxPrice))) query['rates.chat'].$lte = Number(maxPrice);
    }

    const pageNum = Math.max(1, parseInt(page) || 1);
    const limitNum = Math.min(50, Math.max(1, parseInt(limit) || 10));
    const skip = (pageNum - 1) * limitNum;

    const adminMinDistanceKm = await getAdminMinimumDistanceKm();
    const userLat = req.query.latitude || req.query.lat;
    const userLng = req.query.longitude || req.query.lng || req.query.lon;
    const userCoords = extractCoordinates({ lat: userLat, lng: userLng });

    if (adminMinDistanceKm > 0 && userCoords) {
      const allMatching = await Expert.find(query)
        .select(PUBLIC_EXPERT_FIELDS)
        .populate('categoryId', 'name')
        .populate('subCategoryId', 'name')
        .sort({ rating: -1, createdAt: -1 });

      const filtered = filterExpertsByMinimumDistance(allMatching, userCoords, adminMinDistanceKm);
      const total = filtered.length;
      const paginated = filtered.slice(skip, skip + limitNum).map(exp => {
        const item = typeof exp.toObject === 'function' ? exp.toObject() : { ...exp };
        if (exp.distanceKm !== undefined) item.distanceKm = exp.distanceKm;
        return item;
      });

      return res.json({
        experts: paginated,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1
      });
    }

    const experts = await Expert.find(query)
      .select(PUBLIC_EXPERT_FIELDS)
      .populate('categoryId', 'name')
      .populate('subCategoryId', 'name')
      .skip(skip)
      .limit(limitNum)
      .sort({ rating: -1, createdAt: -1 });

    const total = await Expert.countDocuments(query);

    res.json({
      experts,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum)
    });
  } catch (error) {
    console.error('Experts Fetch Error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const Consultation = require('../models/Consultation');

// @route   PUT /api/experts/settings
// @desc    Update expert settings (password, notifications, consultationServices, bank)
router.put('/settings', protect, authorizeRoles('EXPERT'), async (req, res) => {
  try {
    const { currentPassword, newPassword, notificationPreferences, consultationServices, bankDetails } = req.body;
    const expert = await Expert.findById(req.user._id);
    
    if (!expert) return res.status(404).json({ message: 'Expert not found' });

    if (currentPassword && newPassword) {
      const isMatch = await expert.matchPassword(currentPassword);
      if (!isMatch) {
        return res.status(400).json({ message: 'Invalid current password' });
      }
      expert.password = newPassword;
    }

    if (notificationPreferences) {
      expert.notificationPreferences = { ...expert.notificationPreferences, ...notificationPreferences };
    }

    if (consultationServices && typeof consultationServices === 'object') {
      expert.consultationServices = {
        chat: consultationServices.chat !== undefined ? Boolean(consultationServices.chat) : (expert.consultationServices?.chat ?? true),
        audio: consultationServices.audio !== undefined ? Boolean(consultationServices.audio) : (expert.consultationServices?.audio ?? true),
        video: consultationServices.video !== undefined ? Boolean(consultationServices.video) : (expert.consultationServices?.video ?? true)
      };
    }

    if (bankDetails) {
      const { accountName, accountNumber, ifscCode, bankName, passbookImage } = bankDetails;

      if (accountName || accountNumber || ifscCode || bankName || passbookImage) {
        if (!accountName || !accountNumber || !ifscCode || !bankName) {
          return res.status(400).json({ message: 'Account Holder Name, Account Number, Bank Name, and IFSC Code are all required.' });
        }

        const cleanIfsc = ifscCode.replace(/\s+/g, '').toUpperCase();
        const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
        if (!ifscRegex.test(cleanIfsc)) {
          return res.status(400).json({
            message: 'Invalid IFSC Code format. IFSC must be an 11-character code (e.g. HDFC0001234 or test IFSC RAZR0000001).'
          });
        }

        // Passbook image is strictly required for verification
        const existingPassbook = expert.bankDetails?.passbookImage;
        const finalPassbook = (passbookImage && typeof passbookImage === 'string' && passbookImage.trim()) ? passbookImage.trim() : existingPassbook;
        if (!finalPassbook) {
          return res.status(400).json({ message: 'Bank Passbook / Cheque image is strictly required for bank verification.' });
        }

        // Dynamic re-verification: any update or edit to bank details resets status to PENDING for Admin approval!
        expert.bankDetails = {
          accountName: accountName.trim(),
          accountNumber: accountNumber.trim(),
          bankName: bankName.trim(),
          ifscCode: cleanIfsc,
          passbookImage: finalPassbook,
          verificationStatus: 'PENDING',
          rejectionReason: '',
          submittedAt: new Date(),
          verifiedAt: null,
          verifiedBy: null
        };

        // Notify Admin
        try {
          const io = req.app.get('io');
          const { sendNotification } = require('../utils/notificationDispatcher');
          sendNotification({
            recipientRole: 'ADMIN',
            recipientModel: 'Admin',
            title: 'Bank Verification Request',
            message: `Expert ${expert.name} submitted bank details & passbook image for verification.`,
            actionText: 'Review Bank Details',
            link: '/experts',
            type: 'bank_verification_request',
            badge: 'Bank'
          }, io).catch(() => {});
        } catch (e) {}
      }
    }

    await expert.save();
    if (consultationServices && typeof consultationServices === 'object') {
      const io = req.app.get('io');
      if (io) {
        io.emit('expert_status_changed', {
          expertId: expert._id.toString(),
          onlineStatus: expert.onlineStatus,
          consultationServices: expert.consultationServices
        });
      }
    }
    // Return updated expert without password
    const updatedExpert = await Expert.findById(expert._id).select('-password');
    res.json({ message: 'Settings updated successfully', expert: updatedExpert });
  } catch (error) {
    console.error('Settings update error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   GET /api/experts/my-clients
// @desc    Get all unique clients for an expert
router.get('/my-clients', protect, authorizeRoles('EXPERT'), async (req, res) => {
  try {
    const consultations = await Consultation.find({
      expert: req.user._id,
      status: { $ne: 'cancelled' }
    }).populate('user', 'name fullName email profileImage mobile');
    
    // Extract unique users
    const clientsMap = new Map();
    consultations.forEach(c => {
      if (!c.user || !c.user._id || (!c.user.name && !c.user.fullName && !c.user.email)) return;
      const userId = c.user._id.toString();
      const displayName = c.user.name || c.user.fullName || c.user.email || 'Client';
      const isCompleted = c.status === 'completed';
      const isPaidSession = !c.isFree && isCompleted && c.paymentStatus === 'paid';
      const sessionSpent = (isPaidSession ? Number(c.cost || 0) : 0) + Number(c.giftAmount || 0);

      if (!clientsMap.has(userId)) {
        clientsMap.set(userId, {
          _id: c.user._id,
          name: displayName,
          email: c.user.email || '',
          profileImage: c.user.profileImage,
          mobile: c.user.mobile || '',
          totalConsultations: isCompleted ? 1 : 0,
          totalSpent: Math.round(sessionSpent * 100) / 100,
          lastConsultation: c.startTime
        });
      } else {
        const existing = clientsMap.get(userId);
        if (isCompleted) {
          existing.totalConsultations += 1;
        }
        existing.totalSpent = Math.round((existing.totalSpent + sessionSpent) * 100) / 100;
        if (new Date(c.startTime) > new Date(existing.lastConsultation)) {
          existing.lastConsultation = c.startTime;
        }
      }
    });

    const clients = Array.from(clientsMap.values()).sort((a, b) => new Date(b.lastConsultation) - new Date(a.lastConsultation));
    res.json(clients);
  } catch (error) {
    console.error('Fetch clients error:', error);
    res.status(500).json({ message: 'Server Error' });
  }
});

// @route   GET /api/experts/:id
// @desc    Get single expert by ID (sensitive fields masked)
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!id || id === 'public' || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Expert not found' });
    }

    const expert = await Expert.findById(id)
      .select(PUBLIC_EXPERT_FIELDS)
      .populate('categoryId', 'name')
      .populate('subCategoryId', 'name');
    if (expert) {
      res.json(expert);
    } else {
      res.status(404).json({ message: 'Expert not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server Error' });
  }
});



module.exports = router;
