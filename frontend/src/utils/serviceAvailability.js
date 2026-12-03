/**
 * Shared client-side helpers for checking whether an expert has enabled
 * individual consultation modes (chat, audio call, video call).
 */

export function normalizeServiceMode(rawType) {
  const clean = (rawType || '').toString().trim().toLowerCase();
  if (!clean) return null;
  if (clean.includes('chat')) return 'chat';
  if (clean.includes('video')) return 'video';
  if (clean.includes('audio') || clean.includes('call') || clean.includes('voice')) return 'audio';
  return null;
}

export function isExpertServiceAvailable(expert, rawType) {
  const mode = normalizeServiceMode(rawType);
  if (!mode) return true;
  if (!expert || !expert.consultationServices) return true;
  return expert.consultationServices[mode] !== false;
}

export function getFirstAvailableServiceMode(expert, candidates = ['audio', 'video', 'chat']) {
  for (const mode of candidates) {
    if (isExpertServiceAvailable(expert, mode)) return mode;
  }
  return null;
}
