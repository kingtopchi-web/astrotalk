const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: false,
  },
  authProvider: {
    type: String,
    enum: ['email', 'google', 'facebook', 'otp'],
    default: 'email',
  },
  socialId: {
    type: String,
    default: '',
  },
  mobile: {
    type: String,
  },
  role: {
    type: String,
    enum: ['USER', 'EXPERT', 'ADMIN'],
    default: 'USER',
  },
  status: {
    type: String,
    enum: ['ACTIVE', 'SUSPENDED', 'BLOCKED'],
    default: 'ACTIVE',
  },
  walletBalance: {
    type: Number,
    default: 0,
  },
  hasRechargedWallet: {
    type: Boolean,
    default: false,
  },
  hasUsedFreeChat: {
    type: Boolean,
    default: false,
  },
  freeChatUsedExperts: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expert'
  }],
  lastFreeChatAt: {
    type: Date,
    default: null
  },
  profileImage: {
    type: String,
    default: '',
  },
  bio: { type: String, default: '' },
  location: { type: String, default: '' },
  latitude: { type: Number, default: null },
  longitude: { type: Number, default: null },
  gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
  dateOfBirth: { type: Date },
  savedExperts: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expert'
  }],
  resetPasswordToken: String,
  resetPasswordExpire: Date,

  // Settings
  notificationPreferences: {
    email: {
      consultation: { type: Boolean, default: true },
      payment: { type: Boolean, default: true },
      wallet: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      support: { type: Boolean, default: true },
      marketing: { type: Boolean, default: false }
    },
    push: {
      consultation: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      payment: { type: Boolean, default: true },
      wallet: { type: Boolean, default: true },
      support: { type: Boolean, default: true }
    }
  },
  privacySettings: {
    profileVisibility: { type: String, enum: ['public', 'private', 'experts_only'], default: 'public' },
    onlineStatus: { type: Boolean, default: true },
    readReceipts: { type: Boolean, default: true }
  },
  // Bank details for Marketplace Seller Payouts
  bankDetails: {
    accountName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    bankName: { type: String, default: '' },
    upiId: { type: String, default: '' },
    passbookImage: { type: String, default: '' }, // URL or Base64 image of bank passbook / cancelled cheque
    verificationStatus: {
      type: String,
      enum: ['NOT_SUBMITTED', 'PENDING', 'APPROVED', 'REJECTED'],
      default: 'NOT_SUBMITTED'
    },
    rejectionReason: { type: String, default: '' },
    submittedAt: { type: Date, default: null },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
  },
  theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
  language: { type: String, default: 'en' },
  suspensionDetails: {
    isSuspended: { type: Boolean, default: false },
    type: { type: String, enum: ['TEMPORARY', 'PERMANENT', 'NONE'], default: 'NONE' },
    reason: { type: String, default: '' },
    noticeMessage: { type: String, default: '' },
    suspendedAt: { type: Date, default: null },
    suspendedUntil: { type: Date, default: null },
    suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
  },
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
