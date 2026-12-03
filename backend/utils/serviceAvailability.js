/**
 * Helpers for checking and normalizing per-expert consultation mode availability (chat, audio, video).
 */

function normalizeConsultationMode(rawType) {
  const clean = (rawType || '').toString().trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes('chat')) return 'chat';
  if (clean.includes('video')) return 'video';
  if (clean.includes('audio') || clean.includes('call') || clean.includes('voice')) return 'audio';
  return null;
}

function isConsultationModeEnabled(expert, rawType) {
  const mode = normalizeConsultationMode(rawType);
  if (!mode) return true;
  if (!expert || !expert.consultationServices) return true;
  return expert.consultationServices[mode] !== false;
}

function getServiceUnavailableMessage(rawType) {
  const mode = normalizeConsultationMode(rawType);
  if (mode === 'audio') return 'Audio call is currently not available for this expert.';
  if (mode === 'video') return 'Video call is currently not available for this expert.';
  if (mode === 'chat') return 'Chat consultation is currently not available for this expert.';
  return 'This consultation mode is currently not available for this expert.';
}

module.exports = {
  normalizeConsultationMode,
  isConsultationModeEnabled,
  getServiceUnavailableMessage
};
