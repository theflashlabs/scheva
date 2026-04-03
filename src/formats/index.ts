import type { FormatValidator } from './types.js';
import { email as _email, uri as _uri, date as _date, dateTime as _dateTime, time as _time, uuid as _uuid, ipv4 as _ipv4, ipv6 as _ipv6, duration as _duration } from './string.js';

export const email = _email;
export const uri = _uri;
export const date = _date;
export const dateTime = _dateTime;
export const time = _time;
export const uuid = _uuid;
export const ipv4 = _ipv4;
export const ipv6 = _ipv6;
export const duration = _duration;

export const formats: Record<string, FormatValidator> = {
  'email': email,
  'uri': uri,
  'date': date,
  'date-time': dateTime,
  'time': time,
  'uuid': uuid,
  'ipv4': ipv4,
  'ipv6': ipv6,
  'duration': duration,
};
