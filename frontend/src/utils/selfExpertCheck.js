/**
 * Checks if the logged-in user (User or Expert, including linked dual accounts
 * with matching email/mobile stored in user.selfExpertId) is trying to
 * consult/chat/call their own Expert profile.
 */
export const isSelfExpert = (user, expertOrId) => {
  if (!user || !expertOrId) return false;
  const targetId =
    typeof expertOrId === 'object' ? expertOrId._id || expertOrId.id : expertOrId;
  if (!targetId) return false;
  const tid = targetId.toString();

  if (user._id && user._id.toString() === tid) return true;
  if (user.selfExpertId && user.selfExpertId.toString() === tid) return true;
  return false;
};

export const SELF_CONSULTATION_MESSAGE =
  'Aap apne hi expert profile par call, video ya chat consultation nahi kar sakte.';

export const ACTIVE_CALL_BLOCK_MESSAGE =
  'Aapki ek call abhi chal rahi hai. Nayi call lagane se pehle chal rahi call ko end (cut) karein.';
