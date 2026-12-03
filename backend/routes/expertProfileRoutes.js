const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  getMyExpertProfile,
  updateMyExpertProfile,
  resubmitVerification,
  getDashboardStats,
  getConsultations,
  updateConsultationStatus,
  getEarnings,
  requestPayout,
  confirmPennyDrop,
  cancelPayout
} = require('../controllers/expertController');
const {
  getMyExpertDocuments,
  uploadMyExpertDocument
} = require('../controllers/documentController');

// All expert routes require authentication and EXPERT role
router.use(protect);
router.use(authorizeRoles('EXPERT'));

router.get('/profile', getMyExpertProfile);
router.get('/dashboard', getDashboardStats);
router.get('/earnings', getEarnings);
router.post('/payouts/request', requestPayout);
router.post('/payouts/confirm-penny-drop', confirmPennyDrop);
router.post('/payouts/cancel', cancelPayout);
router.get('/consultations', getConsultations);
router.patch('/consultations/:id/status', updateConsultationStatus);
router.patch('/profile', updateMyExpertProfile);
router.post('/resubmit', resubmitVerification);

// Presence endpoint triggered via keepalive on explicit browser/tab close
router.post('/presence/closing', (req, res) => {
  const markExpertClosing = req.app.get('markExpertClosing');
  if (typeof markExpertClosing === 'function' && req.user?._id) {
    markExpertClosing(req.user._id.toString());
  }
  res.json({ success: true });
});

// Document management for expert
router.get('/documents', getMyExpertDocuments);
router.post('/documents/upload', uploadMyExpertDocument);

module.exports = router;
