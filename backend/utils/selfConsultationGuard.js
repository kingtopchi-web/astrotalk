const Expert = require('../models/Expert');
const User = require('../models/User');
const VideoSession = require('../models/VideoSession');
const Consultation = require('../models/Consultation');

const ACTIVE_VIDEO_SESSION_HEARTBEAT_MS = 2 * 60 * 1000; // 2 minutes fresh heartbeat

const normalizeEmail = (email) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

const normalizeMobile = (mobile) => {
  if (!mobile) return '';
  const digits = String(mobile).replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
};

const isSameIdentity = (accountA, accountB) => {
  if (!accountA || !accountB) return false;
  const idA = accountA._id ? accountA._id.toString() : null;
  const idB = accountB._id ? accountB._id.toString() : null;
  if (idA && idB && idA === idB) return true;

  const emailA = normalizeEmail(accountA.email);
  const emailB = normalizeEmail(accountB.email);
  if (emailA && emailB && emailA === emailB) return true;

  const mobileA = normalizeMobile(accountA.mobile);
  const mobileB = normalizeMobile(accountB.mobile);
  if (mobileA && mobileB && mobileA === mobileB) return true;

  return false;
};

/**
 * Checks whether a caller account refers to the same person as the target Expert
 * by matching _id, normalized email, or 10-digit mobile.
 */
async function isSelfExpertBooking(reqUserOrId, expertOrId) {
  if (!reqUserOrId || !expertOrId) return false;

  let caller = typeof reqUserOrId === 'object' && reqUserOrId._id ? reqUserOrId : null;
  const callerId = caller ? caller._id.toString() : reqUserOrId.toString();

  let targetExpert =
    typeof expertOrId === 'object' && expertOrId._id ? expertOrId : null;
  const targetExpertId = targetExpert
    ? targetExpert._id.toString()
    : expertOrId.toString();

  if (callerId === targetExpertId) return true;

  if (!caller || (!caller.email && !caller.mobile)) {
    caller =
      (await User.findById(callerId).select('_id email mobile').lean()) ||
      (await Expert.findById(callerId).select('_id email mobile').lean());
  }

  if (!targetExpert || (targetExpert.email === undefined && targetExpert.mobile === undefined)) {
    targetExpert = await Expert.findById(targetExpertId).select('_id email mobile').lean();
  }

  return isSameIdentity(caller, targetExpert);
}

/**
 * Finds the matching Expert document (if any) belonging to the given User/Expert account.
 */
async function findLinkedExpertForAccount(account) {
  if (!account) return null;
  if (account.role === 'EXPERT' && account._id) {
    return { _id: account._id };
  }

  const orConditions = [];
  if (account._id) orConditions.push({ _id: account._id });
  const email = normalizeEmail(account.email);
  if (email) {
    const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    orConditions.push({ email: new RegExp(`^${escaped}$`, 'i') });
  }
  const mobile = normalizeMobile(account.mobile);
  if (mobile) {
    orConditions.push({ mobile: new RegExp(`${mobile}$`) });
  }

  if (orConditions.length === 0) return null;
  return Expert.findOne({ $or: orConditions }).select('_id').lean();
}

/**
 * Finds the matching User document (if any) belonging to the given User/Expert account.
 */
async function findLinkedUserForAccount(account) {
  if (!account) return null;
  if (account.role === 'USER' && account._id) {
    return { _id: account._id };
  }

  const orConditions = [];
  if (account._id) orConditions.push({ _id: account._id });
  const email = normalizeEmail(account.email);
  if (email) {
    const escaped = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    orConditions.push({ email: new RegExp(`^${escaped}$`, 'i') });
  }
  const mobile = normalizeMobile(account.mobile);
  if (mobile) {
    orConditions.push({ mobile: new RegExp(`${mobile}$`) });
  }

  if (orConditions.length === 0) return null;
  return User.findOne({ $or: orConditions }).select('_id').lean();
}

/**
 * Checks whether the caller account (including any linked dual User/Expert account)
 * currently has a live or waiting audio/video session that has not been ended yet.
 */
async function findActiveCallForAccount(reqUser) {
  if (!reqUser || !reqUser._id) return null;

  const participantIds = [reqUser._id];
  const [linkedExpert, linkedUser] = await Promise.all([
    findLinkedExpertForAccount(reqUser),
    findLinkedUserForAccount(reqUser)
  ]);
  if (linkedExpert?._id && !participantIds.some(id => id.toString() === linkedExpert._id.toString())) {
    participantIds.push(linkedExpert._id);
  }
  if (linkedUser?._id && !participantIds.some(id => id.toString() === linkedUser._id.toString())) {
    participantIds.push(linkedUser._id);
  }

  const freshSince = new Date(Date.now() - ACTIVE_VIDEO_SESSION_HEARTBEAT_MS);
  const activeSessions = await VideoSession.find({
    status: { $in: ['USER_WAITING', 'EXPERT_JOINED', 'LIVE'] },
    $or: [
      { userId: { $in: participantIds } },
      { expertId: { $in: participantIds } }
    ]
  })
    .sort({ updatedAt: -1 })
    .limit(5)
    .lean();

  for (const vs of activeSessions) {
    const lastActivity = vs.userLastHeartbeat || vs.expertLastHeartbeat || vs.updatedAt || vs.createdAt;
    if (!lastActivity || new Date(lastActivity) < freshSince) {
      continue;
    }
    const cons = await Consultation.findById(vs.consultationId).select('status type').lean();
    if (cons && cons.status !== 'completed' && cons.status !== 'cancelled') {
      return { session: vs, consultation: cons };
    }
  }

  return null;
}

module.exports = {
  normalizeEmail,
  normalizeMobile,
  isSameIdentity,
  isSelfExpertBooking,
  findLinkedExpertForAccount,
  findLinkedUserForAccount,
  findActiveCallForAccount
};
