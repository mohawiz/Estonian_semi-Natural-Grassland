import { describe, expect, it } from 'vitest';
import type { Parcel } from '../lib/types';
import { distanceKm, isCoastal, nearestGauge, type SeaGauge } from './seaLevel';

const gauges: SeaGauge[] = [
  { name: 'Pärnu', lat: 58.38457, lon: 24.4852, levelCm: 49 },
  { name: 'Virtsu', lat: 58.57267, lon: 23.51356, levelCm: 41 },
];

const plot = (p: Partial<Parcel>): Parcel => ({ id: 'p', farmId: 'f', name: 'x', communityType: 'other', areaHa: 1, lat: 58.7, lon: 23.8, plannedMethod: 'grazing', ...p });

describe('sea level', () => {
  it('measures distance in km', () => {
    expect(distanceKm(58.38457, 24.4852, 58.57267, 23.51356)).toBeGreaterThan(55);
    expect(distanceKm(58.38457, 24.4852, 58.57267, 23.51356)).toBeLessThan(65);
  });

  it('picks the nearest gauge, but not one far away', () => {
    expect(nearestGauge(gauges, 58.7, 23.8)?.gauge.name).toBe('Virtsu'); // Matsalu Bay
    expect(nearestGauge(gauges, 58.38, 26.72)).toBeNull(); // Tartu, inland
    expect(nearestGauge([], 58.7, 23.8)).toBeNull();
  });

  it('only coastal plots ask for it', () => {
    expect(isCoastal(plot({ communityType: 'coastal-meadow' }))).toBe(true);
    expect(isCoastal(plot({ pria: { meadowNo: '1', year: 2026, meadowType: 'MN', coastalExtra: true } }))).toBe(true);
    expect(isCoastal(plot({ communityType: 'wooded-meadow' }))).toBe(false);
    expect(isCoastal(undefined)).toBe(false);
  });
});
