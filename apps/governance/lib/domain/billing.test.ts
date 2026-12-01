import { describe, expect, it } from 'vitest';
import { gnf, type Bps } from '@doctoli/domain/money';
import { COMMISSION_CEILING_BPS, DEFAULT_COMMISSION_BPS, checkRate, settle } from './billing';

describe('governance billing', () => {
  it('uses 12% by default and a 25% ceiling', () => {
    expect(DEFAULT_COMMISSION_BPS).toBe(1200);
    expect(COMMISSION_CEILING_BPS).toBe(2500);
  });

  it('settles 1 000 000 GNF at 1200 bps to a 120 000 commission, all integers', () => {
    const s = settle(gnf(1_000_000), 1200 as Bps);
    expect(s.commission).toBe(120_000);
    expect(s.payout).toBe(880_000);
    for (const value of Object.values(s)) expect(Number.isInteger(value)).toBe(true);
  });

  it('rounds the platform share down and keeps commission + payout === volume', () => {
    // 999 999 * 0.12 = 119 999.88 -> 119 999
    const s = settle(gnf(999_999), 1200 as Bps);
    expect(s.commission).toBe(119_999);
    expect(s.payout).toBe(880_000);
    expect(s.commission + s.payout).toBe(s.volume);
    for (const value of Object.values(s)) expect(Number.isInteger(value)).toBe(true);
  });

  it('conserves the volume across awkward volumes and rates', () => {
    for (const volume of [1, 7, 333, 12_345, 999_999, 1_234_567]) {
      for (const rate of [0, 1, 333, 1200, 2500]) {
        const s = settle(gnf(volume), rate as Bps);
        expect(Number.isInteger(s.commission)).toBe(true);
        expect(Number.isInteger(s.payout)).toBe(true);
        expect(s.commission + s.payout).toBe(volume);
      }
    }
  });

  it('accepts 1200 and the ceiling, refuses above it', () => {
    expect(checkRate(1200).ok).toBe(true);
    expect(checkRate(2500).ok).toBe(true);
    expect(checkRate(0).ok).toBe(true);
    expect(checkRate(2501).ok).toBe(false);
  });

  it('refuses negative and fractional rates', () => {
    expect(checkRate(-1).ok).toBe(false);
    expect(checkRate(12.5).ok).toBe(false);
    expect(checkRate(Number.NaN).ok).toBe(false);
  });
});
