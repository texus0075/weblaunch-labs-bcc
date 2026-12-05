export const SPECIFIC_LEAD_CATEGORIES = [
  'Dental Clinic',
  'Cafe & Bakery',
  'Restaurant & Lounge',
  'Hotel & Homestay',
  'Hospital & Clinic',
  'Salon, Spa & Wellness',
  'Other Business',
] as const;

export type SpecificLeadCategory = (typeof SPECIFIC_LEAD_CATEGORIES)[number];

/**
 * Maps messy/sub-niche Google Maps category labels into 7 clean, specific business categories.
 */
export function normalizeBusinessCategory(raw: string | null | undefined): SpecificLeadCategory | '' {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';

  const exact = SPECIFIC_LEAD_CATEGORIES.find(
    (cat) => cat.toLowerCase() === trimmed.toLowerCase()
  );
  if (exact) return exact;

  const lower = trimmed.toLowerCase();

  if (/dental|dentist|orthodont|endodont|implant|rct|braces|oral|teeth|tooth/.test(lower)) {
    return 'Dental Clinic';
  }
  if (/cafe|café|bakery|coffee|patisserie|tea|roastery|dessert|bistro|bakehouse/.test(lower)) {
    return 'Cafe & Bakery';
  }
  if (/restaurant|restro|lounge|bar|dhaba|kitchen|dining|fine dine|banquet|bhojanalaya|food|pizza|biryani/.test(lower)) {
    return 'Restaurant & Lounge';
  }
  if (/hotel|resort|homestay|stay|villa|guest house|lodge|hostel|inn|cottage|bed & breakfast|bnb/.test(lower)) {
    return 'Hotel & Homestay';
  }
  if (/salon|spa|beauty|parlour|parlor|makeup|grooming|barber|gym|fitness|yoga|wellness/.test(lower)) {
    return 'Salon, Spa & Wellness';
  }
  if (/eye|skin|derma|clinic|hospital|medical|ayurved|physio|health|doctor|nursing|lab|pharma|diagnostic/.test(lower)) {
    return 'Hospital & Clinic';
  }

  return 'Other Business';
}
