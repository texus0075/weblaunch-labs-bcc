import { describe, expect, it } from 'vitest';
import {
  analyzeImportRows,
  autoMapSpreadsheetColumns,
  parseSpreadsheetText,
  type ExistingPhoneEntry,
  type LeadImportTargetField,
} from '../excel';
import { extractLeadsFromPdfPages, groupPdfTokensIntoLines } from '../pdfImport';

describe('Excel Import Duplicate Prevention Engine', () => {
  const mapping: Record<string, LeadImportTargetField> = {
    'Business Name': 'businessName',
    'Mobile': 'mobile',
    'City': 'city',
  };

  function makePhone(index: number): string {
    return String(9000000000 + index);
  }

  it('auto-maps flexible Excel headers accurately', () => {
    const mapped = autoMapSpreadsheetColumns([
      'Shop Name',
      'Contact No',
      'Phone 2',
      'Category',
      'Full Address',
      'Google Maps Link',
      'Rating',
      'Reviews',
    ]);
    expect(mapped['Shop Name']).toBe('businessName');
    expect(mapped['Contact No']).toBe('mobile');
    expect(mapped['Phone 2']).toBe('alternateMobile');
    expect(mapped['Category']).toBe('businessCategory');
    expect(mapped['Full Address']).toBe('fullAddress');
    expect(mapped['Google Maps Link']).toBe('gbpUrl');
    expect(mapped['Rating']).toBe('rating');
    expect(mapped['Reviews']).toBe('reviewCount');
  });

  it('handles repeated incremental imports: 100 -> 150 (only 50 new) -> 200 (only 50 new)', () => {
    const dbIndex = new Map<string, ExistingPhoneEntry>();

    // Import 1: 100 rows
    const batch1Rows = Array.from({ length: 100 }, (_, i) => ({
      'Business Name': `Business ${i + 1}`,
      'Mobile': makePhone(i + 1),
      'City': 'Indore',
    }));
    const preview1 = analyzeImportRows(batch1Rows, mapping, dbIndex);
    expect(preview1.totalRows).toBe(100);
    expect(preview1.newRows).toBe(100);
    expect(preview1.duplicateDbCount).toBe(0);

    // Simulate persisting batch 1 to DB index
    preview1.rows.forEach((r, idx) => {
      dbIndex.set(r.normalizedPhone, { leadId: `lead_${idx + 1}`, businessName: r.businessName });
    });

    // Import 2: 150 rows (100 existing formatted with +91/hyphens + 50 new)
    const batch2Rows = Array.from({ length: 150 }, (_, i) => ({
      'Business Name': `Business ${i + 1}`,
      'Mobile': i < 100 ? `+91 ${makePhone(i + 1).slice(0, 5)}-${makePhone(i + 1).slice(5)}` : makePhone(i + 1),
      'City': 'Indore',
    }));
    const preview2 = analyzeImportRows(batch2Rows, mapping, dbIndex);
    expect(preview2.totalRows).toBe(150);
    expect(preview2.duplicateDbCount).toBe(100);
    expect(preview2.newRows).toBe(50);

    preview2.rows
      .filter((r) => r.status === 'new')
      .forEach((r, idx) => {
        dbIndex.set(r.normalizedPhone, { leadId: `lead_2_${idx}`, businessName: r.businessName });
      });

    // Import 3: 200 rows (150 existing + 50 new)
    const batch3Rows = Array.from({ length: 200 }, (_, i) => ({
      'Business Name': `Business ${i + 1}`,
      'Mobile': i < 150 ? `0${makePhone(i + 1)}` : `91${makePhone(i + 1)}`,
      'City': 'Indore',
    }));
    const preview3 = analyzeImportRows(batch3Rows, mapping, dbIndex);
    expect(preview3.totalRows).toBe(200);
    expect(preview3.duplicateDbCount).toBe(150);
    expect(preview3.newRows).toBe(50);
  });

  it('detects intra-sheet duplicates and flags name-mismatch conflicts', () => {
    const dbIndex = new Map<string, ExistingPhoneEntry>([
      ['+919876543210', { leadId: 'lead_1', businessName: 'Old Dental Clinic' }],
    ]);

    const rows = [
      { 'Business Name': 'New Dental Clinic', 'Mobile': '+91 98765 43210', 'City': 'Bhopal' },
      { 'Business Name': 'Fresh Bakery', 'Mobile': '9123456789', 'City': 'Bhopal' },
      { 'Business Name': 'Fresh Bakery Branch', 'Mobile': '09123456789', 'City': 'Bhopal' },
      { 'Business Name': 'Broken Lead', 'Mobile': '123', 'City': 'Bhopal' },
    ];

    const preview = analyzeImportRows(rows, mapping, dbIndex);
    expect(preview.conflictCount).toBe(1);
    expect(preview.duplicateDbCount).toBe(1);
    expect(preview.duplicateSheetCount).toBe(1);
    expect(preview.newRows).toBe(1);
    expect(preview.invalidCount).toBe(1);
  });

  it('auto-detects permanent WebLaunch format, ignores excluded columns, parses DD-MMM-YYYY & Indian cities, and skips repeated headers', () => {
    const rawCsv = [
      'Lead ID,Date Added,Business Name,Category,Location,Phone / WhatsApp,Email Address,Website / Instagram Status,Target Package,Status,Personalized Pitch Hook,Monthly Hosting Tier,Notes',
      '1,2026-08-21,Cafe Forest Floor,Cafe,"Outside Chandpole, Ambamata, Udaipur",+91 94261 07543,test@example.com,Instagram Only (https://www.instagram.com/cafeforestfloor),"Standard ₹4,500",Followed Up,Lake-view cafe pitch,₹85/mo,Owner: Jay Goswami',
      'Lead ID,Date Added,Business Name,Category,Location,Phone / WhatsApp,Email Address,Website / Instagram Status,Target Package,Status,Personalized Pitch Hook,Monthly Hosting Tier,Notes',
      'Client Name,Business Name,Plan Joined,Setup Date,3-Month Free Hosting End Date,Monthly Hosting Fee,Payment Method,Payment Status,Next Billing Date',
      '29,30-Nov-2026,Dr. Mathur Dental,Dental Clinic,"Vikaskhand 5, Gomti Nagar, Lucknow, Uttar Pradesh 226010",+91 94140 03412,doc@example.com,No Website,"Standard ₹4,500",To Contact,WhatsApp appointment pitch,₹85/mo,5.0★ rating',
    ].join('\n');

    const parsed = parseSpreadsheetText(rawCsv);
    const sheet = parsed.sheets[parsed.sheetNames[0]];
    const autoMap = autoMapSpreadsheetColumns(sheet.headers);

    expect(autoMap['Lead ID']).toBe('ignore');
    expect(autoMap['Business Name']).toBe('businessName');
    expect(autoMap['Category']).toBe('businessCategory');
    expect(autoMap['Location']).toBe('fullAddress');
    expect(autoMap['Phone / WhatsApp']).toBe('mobile');
    expect(autoMap['Website / Instagram Status']).toBe('gbpInfo');
    expect(autoMap['Status']).toBe('status');
    expect(autoMap['Date Added']).toBe('dateAdded');
    expect(autoMap['Target Package']).toBe('ignore');
    expect(autoMap['Email Address']).toBe('ignore');
    expect(autoMap['Personalized Pitch Hook']).toBe('ignore');
    expect(autoMap['Monthly Hosting Tier']).toBe('ignore');
    expect(autoMap['Notes']).toBe('ignore');

    const summary = analyzeImportRows(sheet.rows, autoMap, new Map());
    expect(summary.newRows).toBe(2);
    expect(summary.invalidCount).toBe(0);
    expect(summary.rows[0].leadStatus).toBe('contacted');
    expect(summary.rows[0].city).toBe('Udaipur');
    expect(summary.rows[0].websiteUrl).toBe('https://www.instagram.com/cafeforestfloor');
    expect(summary.rows[1].leadStatus).toBe('new');
    expect(summary.rows[1].city).toBe('Lucknow');
    expect(summary.rows[1].dateAdded).toBe('2026-11-30T09:00:00.000Z');
    expect(summary.rows[1].expectedPackageName).toBeNull();
    expect(summary.rows[1].additionalNotes).toBe('');
  });

  it('detects headers below banner rows and extracts leads from tabular & directory PDFs', () => {
    const csvWithBanner = [
      'WebLaunch Labs - Rajasthan Client Prospecting Sheet',
      '',
      'Party Name,Mob,City,Rating',
      'Jaipur Spice Kitchen,9876543210,Jaipur,4.8',
      'Udaipur Dental Hub,9.812345678E+09,Udaipur,4.9',
    ].join('\n');

    const parsed = parseSpreadsheetText(csvWithBanner, 'banner.csv');
    const sheet = parsed.sheets[parsed.sheetNames[0]];
    expect(sheet.headers).toEqual(['Party Name', 'Mob', 'City', 'Rating']);
    const autoMap = autoMapSpreadsheetColumns(sheet.headers);
    expect(autoMap['Party Name']).toBe('businessName');
    expect(autoMap['Mob']).toBe('mobile');
    const summary = analyzeImportRows(sheet.rows, autoMap, new Map());
    expect(summary.newRows).toBe(2);
    expect(summary.invalidCount).toBe(0);

    // Tabular PDF simulation
    const pdfTokens = [
      { text: 'Business Name', x: 20, y: 700, width: 70 },
      { text: 'Mobile', x: 220, y: 700, width: 40 },
      { text: 'City', x: 350, y: 700, width: 30 },
      { text: 'Sunrise Bakery', x: 20, y: 680, width: 70 },
      { text: '+91 98290 11223', x: 220, y: 680, width: 70 },
      { text: 'Jodhpur', x: 350, y: 680, width: 40 },
    ];
    const tablePdf = extractLeadsFromPdfPages([groupPdfTokensIntoLines(pdfTokens)], 'leads.pdf');
    expect(tablePdf.sheets['PDF Table'].rows).toHaveLength(1);
    expect(tablePdf.sheets['PDF Table'].rows[0]['Business Name']).toBe('Sunrise Bakery');

    // Directory / unstructured PDF simulation
    const dirTokens = [
      { text: '1. Royal Coffee House | +91 94140 99887 | Kota | 4.7★', x: 20, y: 700, width: 250 },
    ];
    const dirPdf = extractLeadsFromPdfPages([groupPdfTokensIntoLines(dirTokens)], 'dir.pdf');
    expect(dirPdf.sheets['PDF Extracted Leads'].rows).toHaveLength(1);
    expect(dirPdf.sheets['PDF Extracted Leads'].rows[0]['Business Name']).toBe('Royal Coffee House');
  });
});
