import type { FormatValidator } from './types.js';

export const email: FormatValidator = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export const uri: FormatValidator = (v) => {
  try {
    const parsed = new URL(v);
    return !!parsed.protocol;
  } catch {
    return false;
  }
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const date: FormatValidator = (v) => {
  const m = DATE_RE.exec(v);
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12) return false;
  const maxDay = new Date(y, mo, 0).getDate();
  return d >= 1 && d <= maxDay;
};

const TIME_RE = /^(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
export const time: FormatValidator = (v) => {
  const m = TIME_RE.exec(v);
  if (!m) return false;
  return +m[1] <= 23 && +m[2] <= 59 && +m[3] <= 60;
};

const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;
export const dateTime: FormatValidator = (v) => {
  const m = DATETIME_RE.exec(v);
  if (!m) return false;
  return date(`${m[1]}-${m[2]}-${m[3]}`) && time(`${m[4]}:${m[5]}:${m[6]}Z`);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuid: FormatValidator = (v) => UUID_RE.test(v);

const IPV4_RE = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
export const ipv4: FormatValidator = (v) => IPV4_RE.test(v);

export const ipv6: FormatValidator = (v) => {
  const parts = v.split(':');
  if (parts.length < 3 || parts.length > 8) return false;
  const hasDoubleColon = v.includes('::');
  if (hasDoubleColon && v.split('::').length > 2) return false;
  if (!hasDoubleColon && parts.length !== 8) return false;
  return parts.every(p => p === '' || /^[0-9a-f]{1,4}$/i.test(p));
};

export const duration: FormatValidator = (v) =>
  /^P(?:\d+Y)?(?:\d+M)?(?:\d+D)?(?:T(?:\d+H)?(?:\d+M)?(?:\d+(?:\.\d+)?S)?)?$/.test(v) && v !== 'P' && v !== 'PT';
