/**
 * Parse a YYYY-MM-DD or YYYY-MM-DDTHH:mm string as a local Date.
 * Date-only strings default to the end of that day (23:59:59).
 */
export const parseRsvpDeadline = (deadlineStr) => {
  if (!deadlineStr || typeof deadlineStr !== 'string') return null;
  const trimmed = deadlineStr.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999);
  }

  const dateTimeMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (dateTimeMatch) {
    const [, y, m, d, hh, mm, ss] = dateTimeMatch;
    return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss || 59), 999);
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const isRsvpDeadlinePassed = (deadlineStr, now = new Date()) => {
  const deadline = parseRsvpDeadline(deadlineStr);
  if (!deadline) return false;
  return now.getTime() > deadline.getTime();
};

export const formatRsvpDeadline = (deadlineStr) => {
  const deadline = parseRsvpDeadline(deadlineStr);
  if (!deadline) return '';

  const datePart = deadline.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const hasTime = typeof deadlineStr === 'string' && deadlineStr.includes('T');
  if (!hasTime) return datePart;

  const hh = String(deadline.getHours()).padStart(2, '0');
  const mm = String(deadline.getMinutes()).padStart(2, '0');
  return `${datePart}, pukul ${hh}:${mm}`;
};
