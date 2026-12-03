const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporterId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'reporterModel',
    required: true
  },
  reporterModel: {
    type: String,
    enum: ['User', 'Expert'],
    required: true
  },
  reporterRole: {
    type: String,
    enum: ['USER', 'EXPERT'],
    required: true
  },
  reportedId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'reportedModel',
    required: true
  },
  reportedModel: {
    type: String,
    enum: ['User', 'Expert'],
    required: true
  },
  reportedRole: {
    type: String,
    enum: ['USER', 'EXPERT'],
    required: true
  },
  consultationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Consultation',
    default: null
  },
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    default: null
  },
  context: {
    type: String,
    enum: ['PROFILE', 'CONSULTATION', 'CHAT', 'LIVE_CALL', 'CLIENT_LIST', 'GENERAL'],
    default: 'GENERAL'
  },
  reason: {
    type: String,
    required: true,
    trim: true,
    maxlength: 300
  },
  category: {
    type: String,
    enum: ['HARASSMENT', 'FRAUD_OR_SCAM', 'INAPPROPRIATE_BEHAVIOR', 'NO_SHOW', 'POOR_QUALITY', 'PAYMENT_DISPUTE', 'SPAM', 'OTHER'],
    default: 'OTHER'
  },
  severity: {
    type: String,
    enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    default: 'MEDIUM'
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000
  },
  status: {
    type: String,
    enum: ['PENDING', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED'],
    default: 'PENDING'
  },
  actionTaken: {
    type: String,
    enum: ['NONE', 'WARNING_SENT', 'TEMPORARY_SUSPENSION', 'PERMANENT_BAN', 'DISMISSED'],
    default: 'NONE'
  },
  adminNotes: {
    type: String,
    default: '',
    maxlength: 2000
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    default: null
  },
  reviewedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ reporterId: 1, createdAt: -1 });
reportSchema.index({ reportedId: 1, createdAt: -1 });

module.exports = mongoose.model('Report', reportSchema);
