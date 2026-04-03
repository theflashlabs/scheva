import { describe, it, expect } from 'vitest';
import { formats, email, uri, date, dateTime, time, uuid, ipv4, ipv6 } from '../../src/formats/index.js';

describe('format validators', () => {
  describe('email', () => {
    it('accepts valid emails', () => {
      expect(email('user@example.com')).toBe(true);
      expect(email('user+tag@sub.domain.com')).toBe(true);
    });
    it('rejects invalid emails', () => {
      expect(email('not-an-email')).toBe(false);
      expect(email('@no-user.com')).toBe(false);
      expect(email('user@')).toBe(false);
    });
  });

  describe('uri', () => {
    it('accepts valid URIs', () => {
      expect(uri('https://example.com')).toBe(true);
      expect(uri('ftp://files.example.com/path')).toBe(true);
    });
    it('rejects invalid URIs', () => {
      expect(uri('not a uri')).toBe(false);
      expect(uri('://missing-scheme')).toBe(false);
    });
  });

  describe('date', () => {
    it('accepts valid dates', () => {
      expect(date('2024-01-15')).toBe(true);
      expect(date('2024-12-31')).toBe(true);
    });
    it('rejects invalid dates', () => {
      expect(date('2024-13-01')).toBe(false);
      expect(date('not-a-date')).toBe(false);
      expect(date('2024-02-30')).toBe(false);
    });
  });

  describe('date-time', () => {
    it('accepts valid date-times', () => {
      expect(dateTime('2024-01-15T12:30:00Z')).toBe(true);
      expect(dateTime('2024-01-15T12:30:00+05:30')).toBe(true);
    });
    it('rejects invalid date-times', () => {
      expect(dateTime('2024-01-15')).toBe(false);
      expect(dateTime('not-a-datetime')).toBe(false);
    });
  });

  describe('uuid', () => {
    it('accepts valid UUIDs', () => {
      expect(uuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    });
    it('rejects invalid UUIDs', () => {
      expect(uuid('not-a-uuid')).toBe(false);
    });
  });

  describe('ipv4', () => {
    it('accepts valid IPv4', () => {
      expect(ipv4('192.168.1.1')).toBe(true);
    });
    it('rejects invalid IPv4', () => {
      expect(ipv4('256.1.1.1')).toBe(false);
      expect(ipv4('1.2.3')).toBe(false);
    });
  });

  it('formats bundle contains all validators', () => {
    expect(typeof formats['email']).toBe('function');
    expect(typeof formats['uri']).toBe('function');
    expect(typeof formats['date']).toBe('function');
    expect(typeof formats['date-time']).toBe('function');
    expect(typeof formats['time']).toBe('function');
    expect(typeof formats['uuid']).toBe('function');
    expect(typeof formats['ipv4']).toBe('function');
    expect(typeof formats['ipv6']).toBe('function');
  });
});
