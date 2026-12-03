const express = require('express');
const router = express.Router();
const { protect, authorizeRoles } = require('../middleware/authMiddleware');
const {
  getDynamicReportReasons,
  submitReport,
  getMySubmittedReports
} = require('../controllers/reportController');

// Dynamic report reasons (available for modal before or after login)
router.get('/reasons', getDynamicReportReasons);

// Authenticated User & Expert reporting routes
router.post('/', protect, authorizeRoles('USER', 'EXPERT'), submitReport);
router.get('/my-reports', protect, authorizeRoles('USER', 'EXPERT'), getMySubmittedReports);

module.exports = router;
