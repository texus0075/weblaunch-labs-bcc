import { describe, expect, it } from 'vitest';
import { repairMojibakeText } from '../text';

describe('UTF-8 Mojibake Text Repair', () => {
  it('repairs Devanagari and Gujarati UTF-8 bytes misread as Latin-1', () => {
    const hindiGarbled = Buffer.from('The Gaurav - Cafe & Party Hall (गौरव)', 'utf8').toString('latin1');
    const gujaratiGarbled = Buffer.from('Ezzy Bakery (ઈઝી બેકરી)', 'utf8').toString('latin1');

    expect(repairMojibakeText(hindiGarbled)).toBe('The Gaurav - Cafe & Party Hall (गौरव)');
    expect(repairMojibakeText(gujaratiGarbled)).toBe('Ezzy Bakery (ઈઝી બેકરી)');
  });

  it('leaves clean Unicode and ASCII strings untouched', () => {
    const clean = "DinSun's Cafe (दिनसुन'स कैफे)";
    expect(repairMojibakeText(clean)).toBe(clean);
    expect(repairMojibakeText('Cafe Hangout & Pizza Lounge')).toBe('Cafe Hangout & Pizza Lounge');
    expect(repairMojibakeText('')).toBe('');
  });
});
