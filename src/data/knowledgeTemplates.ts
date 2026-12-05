import type { SalesLibraryCategory, SalesLibraryEntry } from '../types.ts';

export interface StructuredBusinessFact {
  id: string;
  topic: string;
  verifiedStatement: string;
  verifiedStatementUrdu: string;
}

export interface SharedResponseTemplate {
  id: string;
  canonicalIntent: string;
  category: SalesLibraryCategory;
  responseStrategy: string;
  approvedResponseEnglish: string;
  responseUrdu: string;
  followUpQuestion: string;
  factIds: string[];
}

export interface CompactPhraseItem {
  id: string;
  templateId: string;
  category?: SalesLibraryCategory;
  customerEnglish: string;
  alternatives: string[];
  asrVariations?: string[];
  keywords: string[];
  excludeKeywords?: string[];
  customerInputUrduHint: string;
  minThreshold?: number;
}

export const BUSINESS_FACTS: Record<string, StructuredBusinessFact> = {
  identity: {
    id: 'identity',
    topic: 'Company Identity',
    verifiedStatement:
      'W Lord Market operates together with Salman Sports SKT, Arslan Sports, and Salman FKT in Sialkot, Pakistan (wlordmarket.com).',
    verifiedStatementUrdu:
      'ہم سیالکوٹ، پاکستان میں W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے طور پر کام کرتے ہیں (wlordmarket.com)۔',
  },
  products: {
    id: 'products',
    topic: 'Product Catalog',
    verifiedStatement:
      'Manufactures custom T-shirts, polo shirts, hoodies, sweatshirts, jackets, leather jackets, tracksuits, joggers, shorts, football/soccer kits, basketball uniforms, custom teamwear, caps, and sportswear accessories.',
    verifiedStatementUrdu:
      'کسٹم ٹی شرٹس، پولو شرٹس، ہوڈیز، سویٹ شرٹس، جیکٹس، لیدر جیکٹس، ٹریک سوٹس، جاگرز، شارٹس، فٹ بال کٹس، باسکٹ بال یونیفارمز، کیپس اور اسپورٹس ایکسیسریز تیار کی جاتی ہیں۔',
  },
  markets: {
    id: 'markets',
    topic: 'Shipping & Global Markets',
    verifiedStatement:
      'Serves buyers locally in Pakistan and internationally across the USA, UK, Canada, Europe, and global markets; exact shipping fees and transit times are confirmed by the owner.',
    verifiedStatementUrdu:
      'پاکستان اور بین الاقوامی سطح پر امریکہ، برطانیہ، کینیڈا، یورپ اور دنیا بھر میں شپنگ کی جاتی ہے؛ حتمی چارجز اور وقت اونر کنفرم کرتے ہیں۔',
  },
  pricing_moq: {
    id: 'pricing_moq',
    topic: 'Quotes & MOQ Guardrail',
    verifiedStatement:
      'Pricing, discounts, and MOQ depend on garment style, fabric, customization, and quantity and are confirmed directly by the business owner—never guessed.',
    verifiedStatementUrdu:
      'قیمت، ڈسکاؤنٹ اور کم از کم مقدار (MOQ) پروڈکٹ، فیبرک، لوگو اور مقدار پر منحصر ہے اور اونر خود تصدیق کرتے ہیں۔',
  },
  payment_payoneer: {
    id: 'payment_payoneer',
    topic: 'Payment Policy',
    verifiedStatement:
      'Payoneer is the intended international payment method; the owner shares official instructions directly once quote and order summary are confirmed.',
    verifiedStatementUrdu:
      'بین الاقوامی ادائیگی کے لیے Payoneer استعمال ہوتا ہے اور تصدیق شدہ ہدایات اونر خود فراہم کرتے ہیں۔',
  },
  after_sales: {
    id: 'after_sales',
    topic: 'Complaints, Updates & Escalation',
    verifiedStatement:
      'Order updates, delivery issues, defects, or replacement requests are logged with details and escalated directly to the owner and production team.',
    verifiedStatementUrdu:
      'آرڈر اپ ڈیٹس، ڈلیوری یا کوالٹی کی شکایات فوری طور پر اونر اور پروڈکشن ٹیم تک پہنچائی جاتی ہیں۔',
  },
};

export const SHARED_RESPONSE_TEMPLATES: Record<string, SharedResponseTemplate> = {
  tpl_business_intro: {
    id: 'tpl_business_intro',
    canonicalIntent: 'company_introduction',
    category: 'business_introductions',
    responseStrategy: 'Introduce Sialkot group brands warmly and invite first product requirement.',
    approvedResponseEnglish:
      'We are W Lord Market—working together with Salman Sports SKT, Arslan Sports, and Salman FKT in Sialkot, Pakistan (wlordmarket.com). We manufacture custom sportswear, team uniforms, hoodies, jackets, and apparel for buyers worldwide. What would you like us to make for you?',
    responseUrdu:
      'ہم سیالکوٹ، پاکستان سے W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT ہیں۔ ہم دنیا بھر کے خریداروں کے لیے کسٹم اسپورٹس ویئر، ٹیم یونیفارمز، ہوڈیز اور ملبوسات تیار کرتے ہیں۔ آج آپ کو کیا بنوانا ہے؟',
    followUpQuestion: 'Which product or team uniform are you looking for today?',
    factIds: ['identity', 'products'],
  },
  tpl_polo_orders: {
    id: 'tpl_polo_orders',
    canonicalIntent: 'product_polo_inquiry',
    category: 'polo_shirts',
    responseStrategy: 'Confirm custom polo manufacturing and ask quantity or logo style.',
    approvedResponseEnglish:
      'Yes, we manufacture custom polo shirts in Sialkot with custom collars, pique or athletic polyester fabrics, chest embroidery, screen printing, and woven brand labels. Roughly how many polo shirts are you planning to order?',
    responseUrdu:
      'جی ہاں، ہم سیالکوٹ میں کسٹم پولو شرٹس پیکی یا ایتھلیٹک فیبرک، سینے پر ایمبرائیڈری، پرنٹنگ اور کسٹم برانڈ لیبلز کے ساتھ تیار کرتے ہیں۔ آپ کو اندازاً کتنی مقدار درکار ہے؟',
    followUpQuestion: 'Do you already have your logo ready for embroidery or printing?',
    factIds: ['products'],
  },
  tpl_sweatshirt_orders: {
    id: 'tpl_sweatshirt_orders',
    canonicalIntent: 'product_sweatshirt_inquiry',
    category: 'sweatshirts',
    responseStrategy: 'Confirm crewneck/sweatshirt manufacturing with fleece/french terry options.',
    approvedResponseEnglish:
      'Yes, we produce custom crewneck sweatshirts and fleece pullovers with embroidery, puff print, screen printing, and custom neck tags. What fabric feel and approximate quantity are you looking for?',
    responseUrdu:
      'جی ہاں، ہم کسٹم کریو نیک سویٹ شرٹس اور فلیس پل اوورز ایمبرائیڈری، پف پرنٹ، اسکرین پرنٹنگ اور کسٹم ٹیگز کے ساتھ تیار کرتے ہیں۔ آپ کو کس مقدار میں آرڈر کرنا ہے؟',
    followUpQuestion: 'Are these for a clothing brand, school, or team?',
    factIds: ['products'],
  },
  tpl_team_uniforms: {
    id: 'tpl_team_uniforms',
    canonicalIntent: 'product_team_uniforms',
    category: 'team_uniforms',
    responseStrategy: 'Confirm full club/academy kit production across sports with names and numbers.',
    approvedResponseEnglish:
      'Yes, we manufacture full custom team uniforms for clubs, schools, and academies—including jerseys, shorts, training kits, and warm-up tracksuits with player names, numbers, and club badges. Which sport and how many sets do you need?',
    responseUrdu:
      'جی ہاں، ہم کلبز، اسکولز اور اکیڈمیز کے لیے مکمل کسٹم ٹیم یونیفارمز (جرسیز، شارٹس، ٹریننگ کٹس اور ٹریک سوٹس) کھلاڑیوں کے نام، نمبرز اور کلب بیج کے ساتھ تیار کرتے ہیں۔',
    followUpQuestion: 'Which sport and how many player sets do you need?',
    factIds: ['products'],
  },
  tpl_caps_accessories: {
    id: 'tpl_caps_accessories',
    canonicalIntent: 'product_caps_accessories',
    category: 'caps_accessories',
    responseStrategy: 'Confirm caps and sportswear accessories support; ask details to verify.',
    approvedResponseEnglish:
      'Yes, alongside custom garments and teamwear, we supply custom caps and sportswear accessories branded with your logo or team colors. Share the accessory items and quantity you need so our team can confirm exact options.',
    responseUrdu:
      'جی ہاں، کسٹم ملبوسات اور ٹیم ویئر کے ساتھ ہم آپ کے لوگو اور رنگوں میں کسٹم کیپس اور اسپورٹس ایکسیسریز بھی فراہم کرتے ہیں۔ براہِ کرم اپنی مطلوبہ آئٹم اور مقدار بتائیں۔',
    followUpQuestion: 'What quantity and logo placement do you need on the caps or accessories?',
    factIds: ['products'],
  },
  tpl_leather_jacket: {
    id: 'tpl_leather_jacket',
    canonicalIntent: 'product_leather_jacket_inquiry',
    category: 'leather_jackets',
    responseStrategy: 'Confirm custom leather jacket and varsity leather sleeve manufacturing.',
    approvedResponseEnglish:
      'Yes, we manufacture custom leather jackets—including biker, motorbike racing, and varsity leather-sleeve styles—tailored with your logo, lining, zippers, and private label. What quantity and style are you looking for?',
    responseUrdu:
      'جی ہاں، ہم کسٹم لیدر جیکٹس (بشمول بائیکر، ریسنگ اور وارسٹی لیدر بازو اسٹائل) آپ کے لوگو، لائننگ، زپ اور پرائیویٹ لیبل کے ساتھ تیار کرتے ہیں۔ آپ کو کتنی مقدار درکار ہے؟',
    followUpQuestion: 'Which jacket style and destination country should we note?',
    factIds: ['products'],
  },
  tpl_manufacturing_process: {
    id: 'tpl_manufacturing_process',
    canonicalIntent: 'manufacturing_workflow',
    category: 'manufacturing_process',
    responseStrategy: 'Explain step-by-step custom cut-and-sew production workflow transparently.',
    approvedResponseEnglish:
      'Our custom manufacturing workflow goes step by step: sharing your style, artwork, sizing, and destination country; mockup or sample approval if needed; confirmed quote and Payoneer instructions from our owner; then bulk cutting, stitching, printing or embroidery, quality check, and tracked dispatch.',
    responseUrdu:
      'ہماری کسٹم تیاری مرحلہ وار ہوتی ہے: ڈیزائن، لوگو، سائز اور ملک کی تفصیل؛ موک اپ یا سیمپل کی منظوری؛ اونر سے تصدیق شدہ کوٹیشن اور Payoneer ادائیگی؛ پھر کٹنگ، سلائی، پرنٹنگ/ایمبرائیڈری، کوالٹی چیک اور ٹریکنگ کے ساتھ ترسیل۔',
    followUpQuestion: 'Which product would you like to start with?',
    factIds: ['identity', 'markets'],
  },
  tpl_logo_printing: {
    id: 'tpl_logo_printing',
    canonicalIntent: 'decoration_printing',
    category: 'logo_printing',
    responseStrategy: 'Explain screen/DTF/DTG/puff printing options and ask about logo artwork.',
    approvedResponseEnglish:
      'We handle custom logo printing including screen printing, heat transfer, DTF/DTG, and puff print depending on your fabric and artwork colors. Do you already have a logo file ready, or should our team review an image?',
    responseUrdu:
      'ہم فیبرک اور ڈیزائن کے مطابق اسکرین پرنٹنگ، ہیٹ ٹرانسفر، DTF/DTG اور پف پرنٹنگ سمیت کسٹم لوگو پرنٹنگ کرتے ہیں۔ کیا آپ کے پاس لوگو فائل تیار ہے؟',
    followUpQuestion: 'Which garment will the logo go on?',
    factIds: ['products'],
  },
  tpl_embroidery: {
    id: 'tpl_embroidery',
    canonicalIntent: 'decoration_embroidery',
    category: 'embroidery',
    responseStrategy: 'Confirm flat/3D/chenille embroidery and woven crests; invite artwork review.',
    approvedResponseEnglish:
      'Yes, we do flat embroidery, tackle-twill or woven crests, and chenille patches across hoodies, polo shirts, varsity jackets, and caps. Share your logo size and placement so our production team can confirm.',
    responseUrdu:
      'جی ہاں، ہم ہوڈیز، پولو شرٹس، وارسٹی جیکٹس اور کیپس پر فلیٹ ایمبرائیڈری، ووین بیجز اور شینیل پیچز بناتے ہیں۔ براہِ کرم لوگو کا سائز اور جگہ بتائیں۔',
    followUpQuestion: 'Which garment and placement do you want embroidered?',
    factIds: ['products'],
  },
  tpl_sublimation: {
    id: 'tpl_sublimation',
    canonicalIntent: 'decoration_sublimation',
    category: 'sublimation_printing',
    responseStrategy: 'Confirm full cut-and-sew dye sublimation for polyester sportswear.',
    approvedResponseEnglish:
      'Yes, we offer full cut-and-sew dye sublimation for soccer kits, basketball uniforms, hockey jerseys, and athletic T-shirts—including all-over patterns, sponsors, player names, and numbers. How many sets are you ordering?',
    responseUrdu:
      'جی ہاں، ہم فٹ بال کٹس، باسکٹ بال یونیفارمز، ہاکی جرسیز اور ایتھلیٹک شرٹس کے لیے مکمل کٹ اینڈ سیو ڈائی سبلیمیشن کرتے ہیں جس میں کھلاڑیوں کے نام اور نمبرز شامل ہوتے ہیں۔',
    followUpQuestion: 'How many uniform sets or shirts are you planning to order?',
    factIds: ['products'],
  },
  tpl_fabric_types: {
    id: 'tpl_fabric_types',
    canonicalIntent: 'fabric_options',
    category: 'fabric_types',
    responseStrategy: 'State common garment fabrics without inventing unverified GSM commitments.',
    approvedResponseEnglish:
      'We manufacture with athletic polyester, breathable mesh, cotton, fleece, french terry, pique, and custom cotton-poly blends depending on the garment. Tell us the item and feel you prefer, and our production team will confirm exact fabric specs.',
    responseUrdu:
      'ہم پروڈکٹ کے مطابق ایتھلیٹک پولی یسٹر، میش، کاٹن، فلیس، فرینچ ٹیری، پیکی اور کسٹم بلینڈ فیبرکس میں کام کرتے ہیں۔ براہِ کرم اپنی مطلوبہ پروڈکٹ بتائیں۔',
    followUpQuestion: 'Which garment are you choosing fabric for?',
    factIds: ['products', 'pricing_moq'],
  },
  tpl_fabric_quality: {
    id: 'tpl_fabric_quality',
    canonicalIntent: 'fabric_quality_check',
    category: 'fabric_quality',
    responseStrategy: 'Explain quality control & stitching workflow; recommend pre-bulk sample if wanted.',
    approvedResponseEnglish:
      'We check fabric finishing, colorfastness, seam stitching, and print durability before dispatch from Sialkot. If you want to verify hand-feel and print quality firsthand, our owner can confirm pre-production sample options for your item.',
    responseUrdu:
      'ہم سیالکوٹ سے ترسیل سے پہلے فیبرک کی فنشنگ، رنگ پختگی، سلائی اور پرنٹنگ کا معیار چیک کرتے ہیں۔ اگر آپ خود کوالٹی دیکھنا چاہیں تو اونر سیمپل کے آپشن کی تصدیق کر سکتے ہیں۔',
    followUpQuestion: 'Would you like to ask about a sample before your bulk run?',
    factIds: ['identity', 'pricing_moq'],
  },
  tpl_product_quantities: {
    id: 'tpl_product_quantities',
    canonicalIntent: 'quantity_range_inquiry',
    category: 'product_quantities',
    responseStrategy: 'Welcome small/medium/mixed size quantities; pass exact MOQ/quote check to owner.',
    approvedResponseEnglish:
      'You can share any quantity range you have in mind—whether a small team batch or a larger commercial run—and you can mix sizes in one order. Tell us the product and rough count so our owner can confirm exact MOQ and pricing.',
    responseUrdu:
      'آپ چھوٹے ٹیم بیچ سے لے کر بڑے کمرشل آرڈر تک کوئی بھی مقدار بتا سکتے ہیں اور ایک آرڈر میں مختلف سائزز شامل کر سکتے ہیں۔ براہِ کرم پروڈکٹ اور اندازاً گنتی بتائیں۔',
    followUpQuestion: 'Which garment and roughly how many pieces do you need?',
    factIds: ['pricing_moq'],
  },
  tpl_price_negotiation: {
    id: 'tpl_price_negotiation',
    canonicalIntent: 'price_negotiation',
    category: 'price_negotiations',
    responseStrategy: 'Acknowledge budget honestly without promising arbitrary cuts; escalate to owner.',
    approvedResponseEnglish:
      'We always try to suggest practical fabric, print, and quantity options that fit your target budget without sacrificing quality. Share your target product, quantity, and budget range, and our owner will review and confirm the best possible verified quote.',
    responseUrdu:
      'ہم معیار پر سمجھوتہ کیے بغیر آپ کے بجٹ کے مطابق بہترین فیبرک اور پرنٹنگ کے آپشنز تجویز کرنے کی کوشش کرتے ہیں۔ براہِ کرم اپنی مقدار اور بجٹ بتائیں تاکہ اونر حتمی ریٹ کنفرم کریں۔',
    followUpQuestion: 'What quantity and target budget do you have in mind?',
    factIds: ['pricing_moq'],
  },
  tpl_discounts: {
    id: 'tpl_discounts',
    canonicalIntent: 'bulk_discount_inquiry',
    category: 'discounts',
    responseStrategy: 'Confirm tiered bulk consideration via owner without inventing % numbers.',
    approvedResponseEnglish:
      'Higher batch quantities and repeat brand or club orders are always reviewed for better unit pricing, though exact discounts are confirmed directly by our business owner once your specs and quantities are clear. How many pieces are you considering?',
    responseUrdu:
      'بڑی مقدار اور باقاعدہ آرڈرز پر بہتر قیمت کی جانچ کی جاتی ہے، تاہم حتمی ڈسکاؤنٹ اور ریٹ کی تصدیق ہمارے اونر آپ کی تفصیلات دیکھ کر کرتے ہیں۔',
    followUpQuestion: 'Roughly how many pieces are you planning to order?',
    factIds: ['pricing_moq'],
  },
  tpl_usa_orders: {
    id: 'tpl_usa_orders',
    canonicalIntent: 'shipping_usa_orders',
    category: 'usa_orders',
    responseStrategy: 'Confirm US shipping & US sizing familiarity; ask product and quantity.',
    approvedResponseEnglish:
      'Yes, we manufacture and ship regularly for clubs, schools, and clothing brands across the United States using US sizing standards and tracked international delivery. Exact shipping cost and transit time are confirmed by our owner. Which product are you looking for?',
    responseUrdu:
      'جی ہاں، ہم امریکہ بھر کے کلبز، اسکولز اور برانڈز کے لیے US سائزنگ کے مطابق ملبوسات تیار کر کے ٹریکنگ کے ساتھ شپ کرتے ہیں۔ آپ کو کون سی پروڈکٹ درکار ہے؟',
    followUpQuestion: 'How many pieces do you need, and do you have a logo ready?',
    factIds: ['markets'],
  },
  tpl_uk_orders: {
    id: 'tpl_uk_orders',
    canonicalIntent: 'shipping_uk_orders',
    category: 'uk_orders',
    responseStrategy: 'Confirm UK shipping & UK club/brand experience.',
    approvedResponseEnglish:
      'Yes, we supply football kits, hoodies, tracksuits, and streetwear across the UK with tracked shipping, and our owner confirms exact delivery rates and lead time per order. What items are you looking to manufacture?',
    responseUrdu:
      'جی ہاں، ہم برطانیہ (UK) بھر میں فٹ بال کٹس، ہوڈیز، ٹریک سوٹس اور اسپورٹس ویئر ٹریکنگ کے ساتھ سپلائی کرتے ہیں۔ آپ کو کون سی آئٹمز بنوانی ہیں؟',
    followUpQuestion: 'What quantity and customization do you need for your UK order?',
    factIds: ['markets'],
  },
  tpl_canada_orders: {
    id: 'tpl_canada_orders',
    canonicalIntent: 'shipping_canada_orders',
    category: 'canadian_orders',
    responseStrategy: 'Confirm Canada shipping & winter/hockey/club apparel experience.',
    approvedResponseEnglish:
      'Yes, we regularly supply Canadian clubs, leagues, and apparel brands—from hoodies and jackets to hockey and soccer uniforms—with tracked shipping confirmed by our owner. What products and quantities are you planning?',
    responseUrdu:
      'جی ہاں، ہم کینیڈا کے کلبز، لیگز اور برانڈز کو ہوڈیز، جیکٹس، ہاکی اور فٹ بال یونیفارمز ٹریکڈ شپنگ کے ساتھ سپلائی کرتے ہیں۔ آپ کو کتنی مقدار درکار ہے؟',
    followUpQuestion: 'What quantity and customization details should we note?',
    factIds: ['markets'],
  },
  tpl_europe_orders: {
    id: 'tpl_europe_orders',
    canonicalIntent: 'shipping_europe_orders',
    category: 'european_orders',
    responseStrategy: 'Confirm EU shipping across Germany, France, Netherlands, Spain, Italy, etc.',
    approvedResponseEnglish:
      'Yes, we export custom sportswear and apparel to Germany, France, the Netherlands, Spain, Italy, and across Europe with tracked shipping, and our owner confirms shipping rates and export paperwork for your country. Which EU country and product are you ordering for?',
    responseUrdu:
      'جی ہاں، ہم جرمنی، فرانس، نیدرلینڈز، اسپین، اٹلی اور پورے یورپ میں کسٹم اسپورٹس ویئر ایکسپورٹ کرتے ہیں۔ براہِ کرم اپنا ملک اور پروڈکٹ بتائیں۔',
    followUpQuestion: 'Which product and quantity would you like a quote on?',
    factIds: ['markets'],
  },
  tpl_order_updates: {
    id: 'tpl_order_updates',
    canonicalIntent: 'order_status_update',
    category: 'order_updates',
    responseStrategy: 'Politely collect order info/contact and escalate immediately without fabricating status.',
    approvedResponseEnglish:
      'I do not have live access to factory floor order tracking here, so I will not guess your status. Please share your name, email or WhatsApp contact, and order details so our owner and production team can check and send your exact update right away.',
    responseUrdu:
      'میرے پاس یہاں لائیو فیکٹری ٹریکنگ تک براہِ راست رسائی نہیں، اس لیے میں اندازہ نہیں لگاؤں گی۔ براہِ کرم اپنا نام، ای میل یا واٹس ایپ اور آرڈر کی تفصیل بتائیں تاکہ اونر اور ٹیم فوری طور پر درست اپ ڈیٹ فراہم کریں۔',
    followUpQuestion: 'Could you share your name or contact info so the owner can pull up your order?',
    factIds: ['after_sales'],
  },
  tpl_delivery_complaints: {
    id: 'tpl_delivery_complaints',
    canonicalIntent: 'delivery_complaint_escalation',
    category: 'delivery_complaints',
    responseStrategy: 'Empathize calmly, never make excuses, collect reference and escalate to owner.',
    approvedResponseEnglish:
      "I'm really sorry for the shipping delay or delivery trouble. Please share your name, contact info, and shipment or order details so I can flag it urgently for our business owner to check with the courier and update you promptly.",
    responseUrdu:
      'شپنگ میں تاخیر یا ڈلیوری کے مسئلے پر ہمیں واقعی افسوس ہے۔ براہِ کرم اپنا نام، رابطہ نمبر اور آرڈر کی تفصیل بتائیں تاکہ میں فوری طور پر اونر کو مطلع کروں اور وہ کوریئر سے چیک کر کے آپ کو اپ ڈیٹ کریں۔',
    followUpQuestion: 'Please share your order reference or contact email/WhatsApp.',
    factIds: ['after_sales'],
  },
  tpl_product_complaints: {
    id: 'tpl_product_complaints',
    canonicalIntent: 'product_quality_complaint',
    category: 'product_complaints',
    responseStrategy: 'Apologize sincerely, collect issue details/photos info, escalate to owner.',
    approvedResponseEnglish:
      "I'm sorry to hear there is an issue with the garments you received. Please tell me what happened (such as wrong sizing, print issue, or shortage) along with your name or contact details so our owner and quality team can review it immediately.",
    responseUrdu:
      'موصول ہونے والے سامان میں کسی بھی نقص یا غلطی کے لیے معذرت خواہ ہیں۔ براہِ کرم مسئلے کی تفصیل (مثلاً غلط سائز، پرنٹ کا مسئلہ یا کمی) اور اپنا رابطہ بتائیں تاکہ اونر اور کوالٹی ٹیم فوری جائزہ لیں۔',
    followUpQuestion: 'Could you describe what was affected and share your contact details?',
    factIds: ['after_sales'],
  },
  tpl_returns_exchanges: {
    id: 'tpl_returns_exchanges',
    canonicalIntent: 'returns_exchange_policy',
    category: 'returns_exchanges',
    responseStrategy: 'Explain custom-made review process and owner escalation without inventing flat promises.',
    approvedResponseEnglish:
      'Because every order is custom-manufactured to buyer specs, returns, remakes, or replacements are reviewed case by case directly by our business owner if there was a production defect or mistake. Please share your order details and concern so our owner can review a resolution.',
    responseUrdu:
      'چونکہ ہر آرڈر کسٹمر کی تفصیلات کے مطابق تیار ہوتا ہے، اس لیے کسی پیداواری نقص یا غلطی کی صورت میں ری پلے سمنٹ یا واپسی کا فیصلہ اونر ہر کیس کا جائزہ لے کر کرتے ہیں۔ براہِ کرم اپنی تفصیل بتائیں۔',
    followUpQuestion: 'Could you share your order details so the owner can review them?',
    factIds: ['after_sales'],
  },
  tpl_whatsapp_inquiry: {
    id: 'tpl_whatsapp_inquiry',
    canonicalIntent: 'whatsapp_contact_request',
    category: 'whatsapp_inquiries',
    responseStrategy: 'Explain owner WhatsApp handoff safely without inventing phone numbers.',
    approvedResponseEnglish:
      'We can definitely continue or follow up on WhatsApp! Please share your WhatsApp number, name, product, and rough quantity here, and our business owner and sales team will reach out to you directly.',
    responseUrdu:
      'جی بالکل، واٹس ایپ پر فالو اپ کیا جا سکتا ہے! براہِ کرم یہاں اپنا واٹس ایپ نمبر، نام، پروڈکٹ اور اندازاً مقدار بتا دیں تاکہ ہمارے اونر اور سیلز ٹیم آپ سے براہِ راست رابطہ کریں۔',
    followUpQuestion: 'What is your WhatsApp number (with country code) and name?',
    factIds: ['identity'],
  },
  tpl_social_media: {
    id: 'tpl_social_media',
    canonicalIntent: 'social_media_lead',
    category: 'social_media_inquiries',
    responseStrategy: 'Welcome social-media visitor (Instagram/TikTok/Facebook) and ask what item caught their eye.',
    approvedResponseEnglish:
      'Welcome! We are glad you found W Lord Market online (official website: wlordmarket.com). Which sportswear, hoodie, jersey, or tracksuit post caught your eye, and how many pieces are you looking to make?',
    responseUrdu:
      'خوش آمدید! خوشی ہوئی کہ آپ نے آن لائن W Lord Market سے رابطہ کیا (آفیشل ویب سائٹ: wlordmarket.com)۔ آپ کو کون سی ہوڈی، جرسی یا ٹریک سوٹ پسند آیا اور کتنی مقدار درکار ہے؟',
    followUpQuestion: 'Which item and quantity are you interested in ordering?',
    factIds: ['identity', 'products'],
  },
  tpl_difficult_trust_price: {
    id: 'tpl_difficult_trust_price',
    canonicalIntent: 'difficult_buyer_reassurance',
    category: 'difficult_questions',
    responseStrategy: 'Respond calmly, honestly, and never fold into fake guarantees or fabricated prices.',
    approvedResponseEnglish:
      'That is completely understandable—buying custom manufacturing overseas takes trust. We operate transparently from Sialkot under W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT (wlordmarket.com), and our owner reviews every order directly before sharing Payoneer terms so nothing is guessed or rushed. Would you like to start with a smaller test order or sample review?',
    responseUrdu:
      'آپ کی تشویش بالکل بجا ہے—بیرونِ ملک مینوفیکچرنگ میں اعتماد بہت اہم ہے۔ ہم سیالکوٹ میں W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے ساتھ شفاف طریقے سے کام کرتے ہیں، اور اونر خود ہر تفصیل کنفرم کرتے ہیں۔ کیا آپ چھوٹے ٹیسٹ آرڈر یا سیمپل سے آغاز کرنا چاہیں گے؟',
    followUpQuestion: 'Would you like to check sample or small trial order details first?',
    factIds: ['identity', 'pricing_moq', 'payment_payoneer'],
  },
  tpl_unclear_fragment: {
    id: 'tpl_unclear_fragment',
    canonicalIntent: 'clarify_short_fragment',
    category: 'unclear_incomplete',
    responseStrategy: 'Ask one warm, short clarifying question for 1-3 word unclear fragments.',
    approvedResponseEnglish:
      'Sure, I would be happy to help! Could you share which product you are looking for—like jerseys, hoodies, T-shirts, or tracksuits—and roughly how many pieces you need?',
    responseUrdu:
      'جی ضرور، میں مدد کے لیے حاضر ہوں! براہِ کرم بتائیں کہ آپ کو کون سی پروڈکٹ (مثلاً جرسیز، ہوڈیز، ٹی شرٹس یا ٹریک سوٹس) اور اندازاً کتنی مقدار درکار ہے؟',
    followUpQuestion: 'Which garment and approximate quantity do you need?',
    factIds: ['products'],
  },
  tpl_greetings_followup: {
    id: 'tpl_greetings_followup',
    canonicalIntent: 'greeting_followup',
    category: 'greeting',
    responseStrategy: 'Warm short greeting without robotic repetition.',
    approvedResponseEnglish:
      'Hello and welcome to W Lord Market in Sialkot, Pakistan! We manufacture custom sportswear, hoodies, jerseys, T-shirts, and team uniforms. What are you looking to have made today?',
    responseUrdu:
      'ہیلو! سیالکوٹ، پاکستان میں W Lord Market میں خوش آمدید۔ ہم کسٹم اسپورٹس ویئر، ہوڈیز، جرسیز اور ٹیم یونیفارمز تیار کرتے ہیں۔ آج آپ کو کیا بنوانا ہے؟',
    followUpQuestion: 'Which garment or team kit do you need?',
    factIds: ['identity', 'products'],
  },
  tpl_understand_question: {
    id: 'tpl_understand_question',
    canonicalIntent: 'understand_customer_need',
    category: 'customer_needs',
    responseStrategy: 'Confirm readiness to source/manufacture and ask product + quantity.',
    approvedResponseEnglish:
      'We would be happy to help you manufacture custom apparel directly from Sialkot. Share the garment style, rough quantity, and destination country so we can guide you step by step.',
    responseUrdu:
      'ہم سیالکوٹ سے براہِ راست کسٹم ملبوسات تیار کرنے میں آپ کی مدد کر کے خوشی محسوس کریں گے۔ براہِ کرم پروڈکٹ، اندازاً مقدار اور ملک بتائیں۔',
    followUpQuestion: 'Which product and rough quantity are you planning?',
    factIds: ['identity', 'products'],
  },
  tpl_tshirt_orders: {
    id: 'tpl_tshirt_orders',
    canonicalIntent: 'product_tshirt_inquiry',
    category: 'tshirts',
    responseStrategy: 'Confirm custom T-shirt manufacturing across styles and printing.',
    approvedResponseEnglish:
      'Yes, we manufacture custom crew-neck, athletic dry-fit, oversized, and graphic T-shirts with screen printing, DTF/DTG, embroidery, and woven neck labels. Roughly how many T-shirts do you need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم کریو نیک، ڈرائی فٹ، اوور سائزڈ اور گرافک ٹی شرٹس اسکرین پرنٹنگ، DTF/DTG، ایمبرائیڈری اور کسٹم نیک لیبلز کے ساتھ تیار کرتے ہیں۔ آپ کو کتنی ٹی شرٹس درکار ہیں؟',
    followUpQuestion: 'What quantity and logo placement do you have in mind?',
    factIds: ['products'],
  },
  tpl_hoodie_orders: {
    id: 'tpl_hoodie_orders',
    canonicalIntent: 'product_hoodie_inquiry',
    category: 'hoodies_jackets',
    responseStrategy: 'Confirm custom pullover, zip-up, and heavyweight fleece hoodies.',
    approvedResponseEnglish:
      'Yes, we manufacture custom pullover hoodies, zip-up hoodies, and heavyweight fleece or french terry hoodies with embroidery, puff print, screen printing, and private labels. What quantity and colors are you looking for?',
    responseUrdu:
      'جی ہاں، ہم کسٹم پل اوور، زپ اپ اور ہیوی فلیس یا فرینچ ٹیری ہوڈیز ایمبرائیڈری، پف پرنٹ، اسکرین پرنٹنگ اور پرائیویٹ لیبلز کے ساتھ تیار کرتے ہیں۔ آپ کو کتنی مقدار درکار ہے؟',
    followUpQuestion: 'Roughly how many hoodies do you need, and do you have a logo ready?',
    factIds: ['products'],
  },
  tpl_jacket_orders: {
    id: 'tpl_jacket_orders',
    canonicalIntent: 'product_jacket_inquiry',
    category: 'jackets_winter_outerwear',
    responseStrategy: 'Confirm varsity, windbreaker, coach, puffer, and warm-up jackets.',
    approvedResponseEnglish:
      'Yes, we make custom varsity jackets, windbreakers, puffer jackets, and team warm-up jackets tailored with your colors, patches, zippers, and private label. Which jacket style and quantity do you need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم وارسٹی جیکٹس، ونڈ بریکرز، پفر اور وارم اپ جیکٹس آپ کے رنگوں، پیچز، زپ اور پرائیویٹ لیبل کے ساتھ تیار کرتے ہیں۔ آپ کو کون سا اسٹائل اور کتنی مقدار چاہیے؟',
    followUpQuestion: 'Which jacket style and approximate quantity are you planning?',
    factIds: ['products'],
  },
  tpl_tracksuit_orders: {
    id: 'tpl_tracksuit_orders',
    canonicalIntent: 'product_tracksuit_inquiry',
    category: 'tracksuits_sportswear',
    responseStrategy: 'Confirm full-zip/quarter-zip training and travel tracksuits.',
    approvedResponseEnglish:
      'Yes, we manufacture custom full-zip, quarter-zip, and fleece tracksuits for clubs, academies, and brands with custom piping, embroidery, and printing. How many tracksuit sets are you looking to order?',
    responseUrdu:
      'جی ہاں، ہم کلبز، اکیڈمیز اور برانڈز کے لیے کسٹم فل زپ، کوارٹر زپ اور فلیس ٹریک سوٹس کسٹم پائپنگ، ایمبرائیڈری اور پرنٹنگ کے ساتھ تیار کرتے ہیں۔ آپ کو کتنے سیٹس درکار ہیں؟',
    followUpQuestion: 'What quantity and destination country should we note?',
    factIds: ['products'],
  },
  tpl_jogger_short_orders: {
    id: 'tpl_jogger_short_orders',
    canonicalIntent: 'product_joggers_shorts_inquiry',
    category: 'shorts_joggers_pants',
    responseStrategy: 'Confirm fleece joggers, sweatpants, mesh shorts, and running shorts.',
    approvedResponseEnglish:
      'Yes, we produce custom fleece joggers, tapered sweatpants, mesh basketball shorts, and athletic training shorts with zip pockets, custom drawstrings, and logos. What style and count do you need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم فلیس جاگرز، سویٹ پینٹس، میش باسکٹ بال شارٹس اور ٹریننگ شارٹس زپ پاکٹس اور لوگو کے ساتھ تیار کرتے ہیں۔ آپ کو کس اسٹائل اور کتنی مقدار کی ضرورت ہے؟',
    followUpQuestion: 'Which bottom style and approximate quantity do you need?',
    factIds: ['products'],
  },
  tpl_football_kits: {
    id: 'tpl_football_kits',
    canonicalIntent: 'product_football_kit_inquiry',
    category: 'football_jerseys_kits',
    responseStrategy: 'Confirm football/soccer match, training, and goalkeeper kits.',
    approvedResponseEnglish:
      'Yes, we manufacture custom football and soccer match kits, training jerseys, and goalkeeper uniforms with full sublimation, club crests, player names, and numbers. How many team sets do you need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم فٹ بال اور ساکر میچ کٹس، ٹریننگ جرسیز اور گول کیپر یونیفارمز مکمل سبلیمیشن، کلب لوگو اور کھلاڑیوں کے نام و نمبرز کے ساتھ تیار کرتے ہیں۔ آپ کو کتنے سیٹس درکار ہیں؟',
    followUpQuestion: 'Which country are we shipping your football kits to?',
    factIds: ['products'],
  },
  tpl_basketball_kits: {
    id: 'tpl_basketball_kits',
    canonicalIntent: 'product_basketball_kit_inquiry',
    category: 'basketball_team_kits',
    responseStrategy: 'Confirm basketball, reversible, baseball, and hockey kits.',
    approvedResponseEnglish:
      'Yes, we make custom basketball uniforms—including reversible jerseys and mesh shorts—as well as baseball and hockey team kits with custom names and numbers. How many sets does your roster need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم باسکٹ بال یونیفارمز (بشمول ریورسیبل جرسیز اور شارٹس) کے ساتھ بیس بال اور ہاکی کٹس نام اور نمبرز کے ساتھ تیار کرتے ہیں۔ آپ کی ٹیم کو کتنے سیٹس چاہئیں؟',
    followUpQuestion: 'Do you already have a team logo or jersey design?',
    factIds: ['products'],
  },
  tpl_custom_manufacturing: {
    id: 'tpl_custom_manufacturing',
    canonicalIntent: 'custom_oem_brand_manufacturing',
    category: 'custom_designs_logos',
    responseStrategy: 'Confirm cut-and-sew OEM, tech packs, woven labels, and hang tags.',
    approvedResponseEnglish:
      'Yes, we offer full cut-and-sew OEM and private-label manufacturing from your tech pack or artwork, including woven neck labels, care tags, hang tags, and custom polybags. What garments are you developing?',
    responseUrdu:
      'جی ہاں، ہم آپ کے ٹیک پیک یا ڈیزائن کے مطابق مکمل کسٹم کٹ اینڈ سیو اور پرائیویٹ لیبل مینوفیکچرنگ کرتے ہیں جس میں نیک لیبلز اور ہینگ ٹیگز شامل ہیں۔ آپ کون سی پروڈکٹس بنوا رہے ہیں؟',
    followUpQuestion: 'What quantity and destination country do you have in mind?',
    factIds: ['products', 'identity'],
  },
  tpl_sizing_charts: {
    id: 'tpl_sizing_charts',
    canonicalIntent: 'sizing_fit_chart',
    category: 'fabric_sizing',
    responseStrategy: 'Confirm US/UK/EU and custom spec-sheet grading from youth to plus.',
    approvedResponseEnglish:
      'We manufacture to standard US, UK, or European sizing as well as your own custom measurement chart across youth and adult sizes. Tell us which fit you want and our production team will verify the exact size chart before cutting.',
    responseUrdu:
      'ہم US، UK اور یورپی سائزنگ کے ساتھ آپ کے اپنے پیمائش چارٹ کے مطابق یوتھ اور ایڈلٹ سائزز میں تیاری کرتے ہیں۔ کٹنگ سے پہلے پروڈکشن ٹیم درست سائز چارٹ کی تصدیق کرتی ہے۔',
    followUpQuestion: 'Which garment and sizing region do you need?',
    factIds: ['products'],
  },
  tpl_colors_designs: {
    id: 'tpl_colors_designs',
    canonicalIntent: 'colors_pantone_design',
    category: 'colors_sizes_fabrics',
    responseStrategy: 'Confirm multi-colorway cut-and-sew and Pantone/sublimation matching.',
    approvedResponseEnglish:
      'Yes, you can mix custom colorways or match Pantone shades across sublimation prints and custom-dyed fabrics depending on order size. Share your color scheme and garment so our team can confirm exact shade options.',
    responseUrdu:
      'جی ہاں، آرڈر کے مطابق آپ کسٹم رنگ یا پینٹون شیڈز منتخب کر سکتے ہیں۔ براہِ کرم اپنی مطلوبہ پروڈکٹ اور رنگوں کی تفصیل شیئر کریں۔',
    followUpQuestion: 'Which product and colors are you looking for?',
    factIds: ['products'],
  },
  tpl_product_customization: {
    id: 'tpl_product_customization',
    canonicalIntent: 'garment_trim_customization',
    category: 'customization',
    responseStrategy: 'Confirm collars, pockets, zippers, drawstrings, names, and numbers.',
    approvedResponseEnglish:
      'We can customize neck collars, zipper styles, pocket layouts, ribbing, drawstrings, and individual player names and numbers on every kit. Share what details matter most for your design.',
    responseUrdu:
      'ہم کالر اسٹائل، زپ، پاکٹس، ریبنگ اور کھلاڑیوں کے نام و نمبرز سب کسٹمائز کر سکتے ہیں۔ براہِ کرم اپنی مطلوبہ تفصیلات بتائیں۔',
    followUpQuestion: 'Which garment are you customizing?',
    factIds: ['products'],
  },
  tpl_bulk_wholesale: {
    id: 'tpl_bulk_wholesale',
    canonicalIntent: 'bulk_wholesale_supply',
    category: 'bulk_order_quantities',
    responseStrategy: 'Confirm bulk B2B production scaling cleanly and safely.',
    approvedResponseEnglish:
      'Yes, we handle wholesale and bulk production runs for stores, leagues, and apparel brands, and you can mix sizes within your order. Share your item list and total piece count so our owner can confirm scheduling and pricing.',
    responseUrdu:
      'جی ہاں، ہم اسٹورز، لیگز اور برانڈز کے لیے بلک اور ہول سیل آرڈرز تیار کرتے ہیں اور آپ ایک آرڈر میں سائزز مکس کر سکتے ہیں۔ براہِ کرم آئٹمز اور تعداد بتائیں۔',
    followUpQuestion: 'Roughly how many pieces and which products do you need?',
    factIds: ['pricing_moq'],
  },
  tpl_moq_inquiries: {
    id: 'tpl_moq_inquiries',
    canonicalIntent: 'moq_inquiry_exact',
    category: 'moq_wholesale_inquiries',
    responseStrategy: 'Explain MOQ depends on item & print method; escalate exact count to owner.',
    approvedResponseEnglish:
      'Minimum order quantities depend on the garment style, fabric, and branding method like embroidery or sublimation. Tell me which item you need and our owner will confirm the exact minimum quantity for you.',
    responseUrdu:
      'کم از کم آرڈر (MOQ) پروڈکٹ، فیبرک اور ایمبرائیڈری یا سبلیمیشن کے کام پر منحصر ہے۔ آپ پروڈکٹ بتا دیں تاکہ اونر درست MOQ کنفرم کریں۔',
    followUpQuestion: 'Which garment and rough quantity do you have in mind?',
    factIds: ['pricing_moq'],
  },
  tpl_samples_approval: {
    id: 'tpl_samples_approval',
    canonicalIntent: 'samples_and_mockups',
    category: 'samples_design_approvals',
    responseStrategy: 'Confirm sample & digital mockup approval process before bulk.',
    approvedResponseEnglish:
      'Yes, we can prepare a pre-production sample and digital mockup for your review before bulk cutting begins, with exact sample pricing and timeline confirmed by our owner. Which item would you like to sample?',
    responseUrdu:
      'جی ہاں، بلک کٹنگ سے پہلے آپ کے جائزے کے لیے سیمپل اور ڈیجیٹل موک اپ تیار کیا جا سکتا ہے، جس کی شرائط اونر کنفرم کرتے ہیں۔ آپ کس پروڈکٹ کا سیمپل چاہتے ہیں؟',
    followUpQuestion: 'Which destination country should the sample be quoted for?',
    factIds: ['pricing_moq', 'markets'],
  },
  tpl_pricing_inquiries: {
    id: 'tpl_pricing_inquiries',
    canonicalIntent: 'price_quote_request',
    category: 'pricing_quotations_negotiation',
    responseStrategy: 'Give honest non-fabricated pricing policy and collect specs for owner.',
    approvedResponseEnglish:
      'Unit pricing depends on garment style, fabric weight, printing or embroidery work, and total quantity, so our owner confirms an exact verified quote rather than guessing. Share your product, quantity, and country so we can quote accurately.',
    responseUrdu:
      'فی پیس قیمت پروڈکٹ، فیبرک، پرنٹنگ یا ایمبرائیڈری اور کل مقدار پر منحصر ہوتی ہے، اس لیے ہمارے اونر اندازے کے بجائے درست تصدیق شدہ کوٹیشن دیتے ہیں۔ براہِ کرم پروڈکٹ، مقدار اور ملک بتائیں۔',
    followUpQuestion: 'How many pieces do you need and where should we ship them?',
    factIds: ['pricing_moq'],
  },
  tpl_shipping_delivery: {
    id: 'tpl_shipping_delivery',
    canonicalIntent: 'shipping_tracking_delivery',
    category: 'shipping_tracking_customs',
    responseStrategy: 'Confirm worldwide tracked courier delivery with owner-confirmed rates.',
    approvedResponseEnglish:
      'We deliver within Pakistan and worldwide via tracked air courier, with shipping charges, customs paperwork, and realistic transit time confirmed directly by our owner based on weight and destination. Where should we ship your order?',
    responseUrdu:
      'ہم پاکستان اور دنیا بھر میں ٹریکڈ ایئر کوریئر کے ذریعے ترسیل کرتے ہیں؛ شپنگ چارجز اور وقت وزن اور ملک کے مطابق اونر کنفرم کرتے ہیں۔ آپ کو کس ملک میں ڈلیوری چاہیے؟',
    followUpQuestion: 'Which product and approximate quantity are you shipping?',
    factIds: ['markets'],
  },
  tpl_international_buyers: {
    id: 'tpl_international_buyers',
    canonicalIntent: 'international_buyer_support',
    category: 'international_buyers_regions',
    responseStrategy: 'Welcome overseas brands/clubs and confirm US/UK/CA/EU/AU experience.',
    approvedResponseEnglish:
      'Yes, we regularly manufacture and export custom sportswear and apparel for buyers in the USA, UK, Canada, Europe, and Australia. Tell us which country you are in and what items you are sourcing.',
    responseUrdu:
      'جی ہاں، ہم امریکہ، برطانیہ، کینیڈا، یورپ اور آسٹریلیا کے خریداروں کے لیے باقاعدگی سے کسٹم اسپورٹس ویئر اور ملبوسات تیار کر کے ایکسپورٹ کرتے ہیں۔ براہِ کرم اپنا ملک اور پروڈکٹ بتائیں۔',
    followUpQuestion: 'What quantity and logo style do you need?',
    factIds: ['markets'],
  },
  tpl_payment_payoneer: {
    id: 'tpl_payment_payoneer',
    canonicalIntent: 'payoneer_payment_policy',
    category: 'payment_payoneer_billing',
    responseStrategy: 'Confirm Payoneer safely and withhold automated account details.',
    approvedResponseEnglish:
      'Payoneer is our intended international payment method. Once your quote and order summary are confirmed, our owner personally shares approved Payoneer payment instructions directly with you.',
    responseUrdu:
      'بین الاقوامی ادائیگی کے لیے ہم Payoneer استعمال کرتے ہیں۔ آپ کا کوٹیشن اور آرڈر کنفرم ہونے کے بعد اونر خود تصدیق شدہ Payoneer ہدایات بھیجتے ہیں۔',
    followUpQuestion: 'What products and quantities are you ready to quote?',
    factIds: ['payment_payoneer'],
  },
  tpl_order_placement: {
    id: 'tpl_order_placement',
    canonicalIntent: 'order_placement_steps',
    category: 'order_placement',
    responseStrategy: 'Guide customer smoothly to place an order with name/contact/specs.',
    approvedResponseEnglish:
      'To get your order started, simply share the product, quantity, sizing breakdown, logo artwork, and destination country along with your name and email or WhatsApp contact. Our owner will review everything and confirm next steps.',
    responseUrdu:
      'اپنا آرڈر شروع کرنے کے لیے پروڈکٹ، مقدار، سائزز، لوگو، ملک اور اپنا نام و ای میل یا واٹس ایپ نمبر شیئر کریں۔ اونر تفصیلات دیکھ کر اگلا مرحلہ کنفرم کریں گے۔',
    followUpQuestion: 'Which product and quantity would you like to start with?',
    factIds: ['identity', 'payment_payoneer'],
  },
  tpl_order_confirmation: {
    id: 'tpl_order_confirmation',
    canonicalIntent: 'order_confirmation_process',
    category: 'order_confirmation_details',
    responseStrategy: 'Confirm what gets locked in before production starts.',
    approvedResponseEnglish:
      'We confirm every detail cleanly—your garment specs, size sheet, mockup, shipping destination, and contact info—so our owner can verify final pricing and send Payoneer instructions before production starts.',
    responseUrdu:
      'پروڈکشن شروع ہونے سے پہلے ہم پروڈکٹ، سائزز، موک اپ، ملک اور رابطہ کی مکمل تصدیق کرتے ہیں تاکہ اونر حتمی قیمت اور Payoneer ہدایات فراہم کر سکیں۔',
    followUpQuestion: 'Are you ready to share your contact info or design details?',
    factIds: ['payment_payoneer'],
  },
  tpl_order_changes: {
    id: 'tpl_order_changes',
    canonicalIntent: 'order_modification_request',
    category: 'order_changes',
    responseStrategy: 'Acknowledge changes promptly and state cutting-stage check honesty.',
    approvedResponseEnglish:
      'No problem—please share the exact change to your quantity, sizes, color, or logo right away. I will pass it urgently to our owner and production team to check your batch stage and confirm if the update can be applied cleanly.',
    responseUrdu:
      'کوئی مسئلہ نہیں—براہِ کرم مقدار، سائزز، رنگ یا لوگو کی مطلوبہ تبدیلی فوراً بتائیں۔ میں فوری طور پر اونر اور پروڈکشن ٹیم کو آگاہ کروں گی تاکہ کٹنگ اسٹیج چیک کر کے تبدیلی کنفرم کی جا سکے۔',
    followUpQuestion: 'Could you share your order name or contact info along with the exact change?',
    factIds: ['after_sales'],
  },
  tpl_delayed_responses: {
    id: 'tpl_delayed_responses',
    canonicalIntent: 'delayed_response_apology',
    category: 'delayed_responses',
    responseStrategy: 'Apologize sincerely for slow follow-up and capture contact for priority ping.',
    approvedResponseEnglish:
      'I sincerely apologize for keeping you waiting on a reply. Please share your name, WhatsApp or email, and what you asked about so I can flag your message for immediate priority follow-up by our owner.',
    responseUrdu:
      'جواب میں تاخیر کے لیے ہم دل سے معذرت خواہ ہیں۔ براہِ کرم اپنا نام، واٹس ایپ یا ای میل اور اپنے سوال کا خلاصہ بتائیں تاکہ میں اونر کو فوری ترجیحی فالو اپ کے لیے مطلع کروں۔',
    followUpQuestion: 'What is the best WhatsApp number or email to reach you urgently?',
    factIds: ['after_sales'],
  },
  tpl_customer_confusion: {
    id: 'tpl_customer_confusion',
    canonicalIntent: 'simplify_confusing_step',
    category: 'customer_confusion',
    responseStrategy: 'Reassure and simplify ordering into 3 easy bullets.',
    approvedResponseEnglish:
      'No worries at all—let us keep it simple! All we need first is which garment you want, roughly how many pieces, and which country we are shipping to. From there, our team helps with sizing, mockups, and verified owner pricing step by step.',
    responseUrdu:
      'کوئی پریشانی کی بات نہیں—ہم اسے بالکل آسان رکھتے ہیں! بس پہلے یہ بتا دیں کہ آپ کو کون سا ملبوسات چاہیے، اندازاً کتنی مقدار اور کس ملک میں بھیجنا ہے، باقی سائز، موک اپ اور قیمت میں ہم قدم بہ قدم مدد کریں گے۔',
    followUpQuestion: 'Which item would you like to start with?',
    factIds: ['identity', 'products'],
  },
  tpl_angry_customers: {
    id: 'tpl_angry_customers',
    canonicalIntent: 'deescalate_frustrated_buyer',
    category: 'angry_customers',
    responseStrategy: 'Calm empathy, never argue or deflect, fast escalation to owner.',
    approvedResponseEnglish:
      'I completely understand why you are frustrated, and I am truly sorry for the trouble you have experienced. Please share your order name, contact number, and what went wrong so I can escalate this straight to our business owner right now to get it sorted out.',
    responseUrdu:
      'میں آپ کی ناراضگی کو پوری طرح سمجھتی ہوں اور اس تکلیف پر دل سے معذرت خواہ ہوں۔ براہِ کرم اپنے آرڈر کا نام، رابطہ نمبر اور مسئلے کی تفصیل بتائیں تاکہ میں ابھی براہِ راست اونر تک پہنچا کر فوری حل کرواؤں۔',
    followUpQuestion: 'Could you share your name, contact details, and order reference?',
    factIds: ['after_sales'],
  },
  tpl_followup_conversations: {
    id: 'tpl_followup_conversations',
    canonicalIntent: 'followup_next_step',
    category: 'followup_closing_sales',
    responseStrategy: 'Support warm follow-ups, quote revisits, and reorders.',
    approvedResponseEnglish:
      'Welcome back! We are happy to pick right up from your earlier inquiry or reorder. Remind me of the product or any updates to your quantity or design, and I will get that noted for you.',
    responseUrdu:
      'دوبارہ رابطہ کرنے پر خوش آمدید! ہم آپ کی پچھلی بات چیت یا ری آرڈر کو آگے بڑھانے کے لیے حاضر ہیں۔ براہِ کرم پروڈکٹ یا مقدار میں کوئی تبدیلی ہو تو بتائیں۔',
    followUpQuestion: 'Has your quantity, sizing, or artwork changed since last time?',
    factIds: ['identity', 'products'],
  },
  tpl_unanswerable_honest: {
    id: 'tpl_unanswerable_honest',
    canonicalIntent: 'honest_team_confirmation',
    category: 'trust_factory_verification',
    responseStrategy: 'Honest no-guessing response for items or guarantees we cannot verify live.',
    approvedResponseEnglish:
      'I want to be completely honest and not guess on that detail. Let me log your exact question for our business owner and production team so they can verify it accurately and reply directly to you.',
    responseUrdu:
      'میں دیانتداری سے کام لینا چاہتی ہوں اور اندازے سے غلط جواب نہیں دوں گی۔ میں آپ کا یہ سوال اونر اور پروڈکشن ٹیم کے لیے نوٹ کر رہی ہوں تاکہ وہ درست تصدیق کے ساتھ جواب دیں۔',
    followUpQuestion: 'Could you share your email or WhatsApp contact so our owner can confirm?',
    factIds: ['identity', 'after_sales'],
  },
  tpl_informal_english: {
    id: 'tpl_informal_english',
    canonicalIntent: 'informal_casual_apparel_inquiry',
    category: 'informal_short_typos',
    responseStrategy: 'Respond naturally and concisely to casual texting/slang apparel questions.',
    approvedResponseEnglish:
      'For sure, we make custom hoodies, T-shirts, jerseys, jackets, and tracksuits right here in Sialkot and ship worldwide! Which garment are you looking for and roughly how many pieces do you need?',
    responseUrdu:
      'جی بالکل، ہم سیالکوٹ میں کسٹم ہوڈیز، ٹی شرٹس، جرسیز، جیکٹس اور ٹریک سوٹس تیار کر کے دنیا بھر میں بھیجتے ہیں! آپ کو کون سی آئٹم اور کتنی مقدار چاہیے؟',
    followUpQuestion: 'Which product and rough piece count do you want?',
    factIds: ['products', 'markets'],
  },
  tpl_accent_asr_variations: {
    id: 'tpl_accent_asr_variations',
    canonicalIntent: 'asr_recovered_apparel_inquiry',
    category: 'accent_asr_variations',
    responseStrategy: 'Respond clearly when speech-to-text catches phonetic W LORD MARKET phrases.',
    approvedResponseEnglish:
      'Got it—we manufacture custom hoodies, T-shirts, polo shirts, team jerseys, and tracksuits in Sialkot, Pakistan, with Payoneer billing and tracked worldwide delivery. Which product and quantity are you ordering?',
    responseUrdu:
      'جی سمجھ گئی—ہم سیالکوٹ، پاکستان میں کسٹم ہوڈیز، ٹی شرٹس، پولو شرٹس، ٹیم جرسیز اور ٹریک سوٹس تیار کرتے ہیں اور Payoneer ادائیگی و عالمی شپنگ فراہم کرتے ہیں۔ آپ کو کون سی پروڈکٹ اور مقدار چاہیے؟',
    followUpQuestion: 'How many pieces do you need, and which country are we shipping to?',
    factIds: ['identity', 'products', 'payment_payoneer'],
  },
  tpl_context_followups: {
    id: 'tpl_context_followups',
    canonicalIntent: 'context_dependent_followup',
    category: 'context_followups',
    responseStrategy: 'Acknowledge follow-up smoothly and prompt for missing spec cleanly.',
    approvedResponseEnglish:
      'Yes, we can customize fabric, logo printing or embroidery, sizing, and worldwide shipping for that item, with exact pricing and MOQ confirmed by our owner once your quantity is set. Roughly how many pieces are you thinking?',
    responseUrdu:
      'جی ہاں، ہم اس پروڈکٹ کے لیے فیبرک، لوگو پرنٹنگ یا ایمبرائیڈری، سائزنگ اور عالمی شپنگ سب فراہم کر سکتے ہیں، جبکہ درست قیمت اور MOQ اونر کنفرم کرتے ہیں۔ آپ کو اندازاً کتنی مقدار چاہیے؟',
    followUpQuestion: 'Which country should we ship to and roughly how many pieces?',
    factIds: ['products', 'pricing_moq'],
  },
};

export function hydrateCompactBatch(items: CompactPhraseItem[]): SalesLibraryEntry[] {
  return items.map((item) => {
    const tpl = SHARED_RESPONSE_TEMPLATES[item.templateId];
    if (!tpl) {
      throw new Error(`Missing shared response template "${item.templateId}" for entry ${item.id}`);
    }
    const mergedAlternatives = Array.from(
      new Set([...(item.alternatives || []), ...(item.asrVariations || [])])
    ).filter((alt) => alt.trim().length > 0 && alt !== item.customerEnglish);

    return {
      id: item.id,
      category: item.category || tpl.category,
      customerEnglish: item.customerEnglish,
      alternatives: mergedAlternatives,
      keywords: item.keywords,
      excludeKeywords: item.excludeKeywords,
      canonicalIntent: tpl.canonicalIntent,
      asrVariations: item.asrVariations,
      factIds: tpl.factIds,
      followUpQuestion: tpl.followUpQuestion,
      approvedResponseEnglish: tpl.approvedResponseEnglish,
      responseUrdu: tpl.responseUrdu,
      customerInputUrduHint: item.customerInputUrduHint,
      minThreshold: item.minThreshold,
    };
  });
}
