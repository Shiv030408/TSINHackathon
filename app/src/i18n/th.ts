/** Thai UI strings (primary). */

export const th = {
  appName: 'HarvestLens',
  tabs: {
    home: 'หน้าหลัก',
    harvest: 'ผลผลิต',
    fairprice: 'ราคาเป็นธรรม',
    assets: 'ทรัพย์สิน',
  },
  home: {
    greeting: 'สวัสดี คุณสมชาย',
    subtitle: 'สรุปการเงินฟาร์มของคุณ',
    netWorth: 'มูลค่าสุทธิ',
    cash: 'เงินสด',
    insights: 'คำแนะนำ',
    affordPlaceholder: 'ถามได้ไหม เช่น รถไถ ฿45,000',
  },
  harvest: {
    title: 'คาดการณ์ผลผลิต',
    subtitle: 'ผลผลิตและรายได้ที่กำลังจะมา',
    yield: 'ผลผลิต',
    income: 'รายได้ประมาณ',
    harvestDate: 'วันเก็บเกี่ยว',
  },
  fairprice: {
    title: 'FairPrice Lens',
    subtitle: 'ราคาติดป้ายสูงสุด ≠ ได้เงินมากสุด',
    compare: 'เปรียบเทียบ',
    quantity: 'ปริมาณ (กก.)',
    crop: 'พืช',
    bestDeal: 'ดีลที่ดีที่สุด',
  },
  assets: {
    title: 'ภาพรวมทรัพย์สิน',
    subtitle: 'ที่ดิน อุปกรณ์ สัตว์ และพืชในแปลง',
    total: 'มูลค่ารวม',
    netWorth: 'มูลค่าสุทธิ',
  },
  voice: {
    title: 'ผู้ช่วยเสียง',
    holdToTalk: 'กดค้างเพื่อพูด',
    typeFallback: 'หรือพิมพ์คำถาม',
    send: 'ส่ง',
    listening: 'กำลังฟัง…',
  },
  common: {
    loading: 'กำลังโหลด…',
    error: 'โหลดไม่สำเร็จ',
    retry: 'ลองอีกครั้ง',
    mockBadge: 'โหมด mock',
  },
} as const;

export type ThStrings = typeof th;
