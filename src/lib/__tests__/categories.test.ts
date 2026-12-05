import { describe, expect, it } from 'vitest';
import { SPECIFIC_LEAD_CATEGORIES, normalizeBusinessCategory } from '../categories';

describe('Specific 7 Lead Categories', () => {
  it('defines exactly 7 specific categories', () => {
    expect(SPECIFIC_LEAD_CATEGORIES).toHaveLength(7);
  });

  it('normalizes messy Google Maps categories into the 7 specific categories without mixing', () => {
    expect(normalizeBusinessCategory('MDS Dental, RCT & Crown Clinic')).toBe('Dental Clinic');
    expect(normalizeBusinessCategory('Rooftop Cafe & Bakery')).toBe('Cafe & Bakery');
    expect(normalizeBusinessCategory('Pure Veg Rooftop Restaurant & Lounge')).toBe('Restaurant & Lounge');
    expect(normalizeBusinessCategory('Boutique Bed & Breakfast')).toBe('Hotel & Homestay');
    expect(normalizeBusinessCategory('Hillside Cottage')).toBe('Hotel & Homestay');
    expect(normalizeBusinessCategory('Eye Care Hospital')).toBe('Hospital & Clinic');
    expect(normalizeBusinessCategory('Unisex Hair Salon & Spa')).toBe('Salon, Spa & Wellness');
    expect(normalizeBusinessCategory('Hardware & Paint Store')).toBe('Other Business');
    expect(normalizeBusinessCategory('')).toBe('');
  });
});
