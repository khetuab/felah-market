import { config } from './config';
import { createRepo } from './repo';
import { setRepo, repo } from './store';
import { newId } from './utils';
import { registerUser } from './services/auth';
import { updateSettings } from './services/settings';
import type { Repo } from './repo/base';

/** Demo data. Prices, zones and payment details are FICTIONAL samples: replace them in the admin dashboard before launch. */
export const CATEGORIES = [
  ['groceries-fresh', 'Groceries & Fresh Food', 'ግብዓቶችና አትክልት'], ['home-kitchen', 'Home & Kitchen', 'ቤትና ኩሽና'],
  ['electronics', 'Electronics & Accessories', 'ኤሌክትሮኒክስና አክሰሰሪ'], ['fashion', 'Fashion & Clothing', 'ልብስና ፋሽን'],
  ['beauty-care', 'Beauty & Personal Care', 'ውበትና የግል ንጽህና'], ['stationery', 'Stationery & Office', 'የቢሮና ትምህርት ቁሳቁሶች'],
  ['baby-toys', 'Baby & Toys', 'የህፃናትና የጨዋታ ዕቃዎች'], ['hardware', 'Hardware & Tools', 'ሃርድዌርና መሣሪያዎች'],
] as const;

// [sku, nameEn, nameAm, category slug, price, salePrice|null, unit, stock, featured]
const PRODUCTS: [string, string, string, string, number, number | null, string, number, boolean][] = [
  ['DEMO-GRF-001', 'Red Onions 1kg', 'ቀይ ሽንኩርት', 'groceries-fresh', 60, null, 'kg', 120, true],
  ['DEMO-GRF-002', 'Fresh Tomatoes 1kg', 'ቲማቲም', 'groceries-fresh', 50, 45, 'kg', 80, false],
  ['DEMO-GRF-003', 'Bananas 1kg', 'ሙዝ', 'groceries-fresh', 70, null, 'kg', 60, false],
  ['DEMO-GRF-004', 'Rice 5kg', 'ሩዝ 5 ኪ.ግ', 'groceries-fresh', 480, null, 'pack', 60, true],
  ['DEMO-GRF-005', 'Cooking Oil 3L', 'የምግብ ዘይት 3 ሊትር', 'groceries-fresh', 650, null, 'bottle', 40, true],
  ['DEMO-GRF-006', 'Eggs (30 tray)', 'እንቁላል (30)', 'groceries-fresh', 450, null, 'pack', 25, false],
  ['DEMO-HKT-001', 'Non-stick Frying Pan', 'የማይስበር መጥበሻ', 'home-kitchen', 550, null, 'piece', 30, true],
  ['DEMO-HKT-002', 'Dinner Plates Set (6)', 'የምግብ ሰሌዳ ስብስብ (6)', 'home-kitchen', 480, 430, 'pack', 4, false],
  ['DEMO-HKT-003', 'Food Storage Containers (3)', 'የማከማቻ ማሰሶች (3)', 'home-kitchen', 320, null, 'pack', 40, false],
  ['DEMO-HKT-004', 'Water Bottle 2L', 'የውሃ ጠርሙስ 2 ሊትር', 'home-kitchen', 150, null, 'piece', 90, false],
  ['DEMO-ELC-001', 'LED Bulb 9W', 'የመብራት እበት 9W', 'electronics', 130, null, 'piece', 150, false],
  ['DEMO-ELC-002', 'Phone Charger 20W', 'የስልክ ኃይል ማስኬጃ 20W', 'electronics', 380, 340, 'piece', 60, true],
  ['DEMO-ELC-003', 'Wired Earphones', 'ማዳመጫ', 'electronics', 250, null, 'piece', 80, false],
  ['DEMO-ELC-004', 'Power Bank 10000mAh', 'የኃይል ማስቀመጫ 10000mAh', 'electronics', 950, null, 'piece', 35, true],
  ['DEMO-ELC-005', 'Extension Cord (4 outlets)', 'የኤሌክትሪክ ማራዘሚያ (4)', 'electronics', 420, null, 'piece', 45, false],
  ['DEMO-FSH-001', "Men's T-Shirt", 'የወንድ ቲሸርት', 'fashion', 350, null, 'piece', 70, false],
  ['DEMO-FSH-002', "Women's Handbag", 'የሴቶች እጅ ቻንጥ', 'fashion', 620, 550, 'piece', 30, true],
  ['DEMO-FSH-003', 'Sports Sneakers', 'ስፖርት ጫማ', 'fashion', 900, null, 'piece', 40, false],
  ['DEMO-FSH-004', 'Kids Jacket', 'የልጆች ጃኬት', 'fashion', 550, null, 'piece', 35, false],
  ['DEMO-BTY-001', 'Bath Soap', 'የገላ ሳሙና', 'beauty-care', 35, null, 'piece', 150, false],
  ['DEMO-BTY-002', 'Shampoo 400ml', 'ሻምፉ 400 ሚ.ሊ', 'beauty-care', 260, null, 'bottle', 60, false],
  ['DEMO-BTY-003', 'Toothpaste', 'የጥርስ ሳሙና', 'beauty-care', 85, null, 'piece', 80, false],
  ['DEMO-BTY-004', 'Body Lotion 250ml', 'የሰውነት ቅባት 250 ሚ.ሊ', 'beauty-care', 220, 195, 'bottle', 50, false],
  ['DEMO-STN-001', 'Ballpoint Pens (5)', 'እርሳስ (5)', 'stationery', 60, null, 'pack', 200, false],
  ['DEMO-STN-002', 'Notebook A4', 'መዝገብ መጽሐፍ A4', 'stationery', 90, null, 'piece', 120, false],
  ['DEMO-STN-003', 'School Backpack', 'የትምህርት ቻንጥ', 'stationery', 480, 440, 'piece', 40, true],
  ['DEMO-BAB-001', 'Baby Diapers (36)', 'የህፃናት ዲያፐር (36)', 'baby-toys', 520, null, 'pack', 50, false],
  ['DEMO-BAB-002', 'Building Blocks Set', 'የግንባታ ብሎኮች', 'baby-toys', 300, null, 'pack', 45, false],
  ['DEMO-BAB-003', 'Baby Shampoo 200ml', 'የህፃናት ሻምፉ 200 ሚ.ሊ', 'baby-toys', 140, null, 'bottle', 60, false],
  ['DEMO-HRD-001', 'Hammer', 'መምቻ', 'hardware', 180, null, 'piece', 60, false],
  ['DEMO-HRD-002', 'Screwdriver Set (6)', 'የስክሩዴራይቨር ስብስብ (6)', 'hardware', 350, 320, 'pack', 40, false],
  ['DEMO-HRD-003', 'Padlock', 'ቆልፋ', 'hardware', 160, null, 'piece', 90, false],
  ['DEMO-HRD-004', 'Measuring Tape 5m', 'የልኬት ገመድ 5 ሜ', 'hardware', 120, null, 'piece', 70, false],
];

export async function seedDemoData(r: Repo = repo(), opts: { admin?: { phone: string; password: string } } = {}) {
  if ((await r.list('Categories')).length) return { skipped: true };
  const cat = new Map<string, string>();
  let order = 0;
  for (const [slug, nameEn, nameAm] of CATEGORIES) {
    const id = newId('cat'); cat.set(slug, id);
    await r.insert('Categories', { id, slug, nameEn, nameAm, sortOrder: order++, active: true });
  }
  for (const [sku, nameEn, nameAm, c, price, salePrice, unit, stock, featured] of PRODUCTS) {
    await r.insert('Products', { id: newId('prd'), sku, nameEn, nameAm, descEn: '', descAm: '', categoryId: cat.get(c), price, salePrice, unit, stock, available: true, featured, images: [], soldCount: 0, version: 1 });
  }
  for (const [i, [en, am]] of [['Demo Zone 1 - Central', 'ማሳያ ክልል 1 - መሃል'], ['Demo Zone 2 - North', 'ማሳያ ክልል 2 - ሰሜን'], ['Demo Zone 3 - South', 'ማሳያ ክልል 3 - ደቡብ']].entries()) {
    await r.insert('DeliveryZones', { id: newId('zon'), nameEn: en, nameAm: am, fee: 40 + i * 20, freeThreshold: 1500, etaMinutes: 90, active: true });
  }
  await updateSettings({
    bankName: 'Demo Bank (fictional)', accountHolder: 'Demo Account Holder', accountNumber: '0000000000000',
    paymentInstructionsEn: 'DEMO ONLY - these are fictional bank details. Replace them in Admin > Settings before going live.',
    paymentInstructionsAm: 'ለማሳያ ብቻ - እነዚህ የተፈጠሩ የባንክ ዝርዝሮች ናቸው። ከመጀመርዎ በፊት በአስተዳዳሪ > ቅንብሮች ይተኩ።',
    supportPhone: '+251900000000', businessHours: 'Mon-Sat 08:00-20:00', minOrderAmount: 200,
  }, { id: 'system', role: 'system' });
  if (opts.admin?.phone && opts.admin.password) {
    const { normalizeEthiopianPhone } = await import('@felah/shared');
    const phone = normalizeEthiopianPhone(opts.admin.phone);
    if (phone) await registerUser({ phone, password: opts.admin.password, name: 'Administrator' }, 'admin');
  }
  return { skipped: false };
}

if (process.argv[1]?.endsWith('seed.ts')) {
  (async () => {
    const r = createRepo(); await r.init(); setRepo(r);
    const res = await seedDemoData(r, { admin: config.bootstrapAdmin });
    console.log(res.skipped ? 'Data already present: nothing seeded.' : 'Demo data seeded (categories, products, zones, settings). Replace the DEMO values in the admin dashboard.');
    if (!res.skipped && !config.bootstrapAdmin.phone) console.log('No admin created. Run: npm run create-admin -- --phone 09XXXXXXXX');
    (r as any).flush?.();
    process.exit(0);
  })().catch((e) => { console.error(e); process.exit(1); });
}
