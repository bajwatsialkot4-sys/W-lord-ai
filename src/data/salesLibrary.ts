import type { LibraryArchitectureMeta, SalesLibraryEntry } from '../types.ts';
import { REGIONAL_EXPANSION_ENTRIES } from './regionalExpansion.ts';
import { EXPANDED_LIBRARY_ENTRIES } from './expandedLibraryBatches.ts';

export const FALLBACK_RESPONSE_ENGLISH =
  'Thank you for sharing that with us. I have noted your exact question for our owner and production team at W Lord Market (Sialkot) so we can confirm the verified details and get back to you accurately. Could you also share your product type, approximate quantity, or destination country?';

export const FALLBACK_RESPONSE_URDU =
  'آپ کا پیغام موصول ہو گیا ہے، شکریہ۔ میں نے آپ کا یہ سوال W Lord Market (سیالکوٹ) کی ٹیم اور اونر کے لیے نوٹ کر لیا ہے تاکہ تصدیق شدہ تفصیلات آپ کو فراہم کی جا سکیں۔ براہِ کرم پروڈکٹ کی قسم، اندازاً مقدار یا اپنا ملک بھی بتا دیں۔';

export const STARTER_SALES_LIBRARY: SalesLibraryEntry[] = [
  {
    id: 'WL-0001',
    category: 'greeting',
    customerEnglish: 'Hello, is anyone available to help me?',
    alternatives: [
      'Hi there',
      'Hello',
      'Hey, good morning',
      'Good afternoon, are you open?',
      'Good evening, anyone there?',
      'Assalam o alaikum',
      'Hi, how are you doing today?',
    ],
    keywords: ['hello', 'hi', 'hey', 'morning', 'afternoon', 'evening', 'salam', 'available'],
    approvedResponseEnglish:
      'Hello and welcome to W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT in Sialkot, Pakistan. We manufacture custom sportswear, team uniforms, hoodies, t-shirts, and apparel. What product are you looking for today?',
    responseUrdu:
      'خوش آمدید! ہم سیالکوٹ، پاکستان میں W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کی جانب سے کسٹم اسپورٹس ویئر، ٹیم یونیفارمز، ہوڈیز اور ٹی شرٹس تیار کرتے ہیں۔ آج آپ کو کس پروڈکٹ کی ضرورت ہے؟',
    customerInputUrduHint: 'گاہک نے سلام کیا اور بات چیت شروع کی۔',
  },
  {
    id: 'WL-0002',
    category: 'company_info',
    customerEnglish: 'Who are you and where is your factory located?',
    alternatives: [
      'Tell me about your company',
      'Where are you based?',
      'Are you a manufacturer in Sialkot Pakistan?',
      'Is this W Lord Market or Salman Sports?',
      'What is your website?',
      'Are you a direct factory or trading company?',
    ],
    keywords: ['company', 'factory', 'located', 'based', 'sialkot', 'pakistan', 'wlordmarket', 'salman', 'arslan'],
    approvedResponseEnglish:
      'We are W Lord Market, operating together with Salman Sports SKT, Arslan Sports, and Salman FKT in Sialkot, Pakistan (website: wlordmarket.com). We specialize in custom sportswear, team uniforms, hoodies, jackets, tracksuits, and streetwear manufacturing. Would you like to discuss a custom order or wholesale inquiry?',
    responseUrdu:
      'ہم سیالکوٹ، پاکستان سے W Lord Market ہیں جو Salman Sports SKT، Arslan Sports اور Salman FKT کے ساتھ کام کرتے ہیں (ویب سائٹ: wlordmarket.com)۔ ہم کسٹم اسپورٹس ویئر، ٹیم یونیفارمز، ہوڈیز، جیکٹس اور ٹریک سوٹس تیار کرتے ہیں۔',
    customerInputUrduHint: 'گاہک کمپنی اور فیکٹری کے مقام کے بارے میں جاننا چاہتا ہے۔',
  },
  {
    id: 'WL-0003',
    category: 'customer_needs',
    customerEnglish: 'I am looking for a reliable clothing manufacturer for my orders',
    alternatives: [
      'I need an apparel supplier',
      'Can you help me source custom sportswear?',
      'We are looking for a long term manufacturing partner',
      'What kind of garments do you produce?',
      'I want to make custom clothing for my team and brand',
    ],
    keywords: ['manufacturer', 'supplier', 'partner', 'produce', 'garments', 'clothing', 'apparel'],
    approvedResponseEnglish:
      'We would be glad to help you as your manufacturing partner. We produce custom team kits, t-shirts, polo shirts, hoodies, sweatshirts, jackets, tracksuits, joggers, and shorts. Which specific product would you like to start with, and what quantity do you have in mind?',
    responseUrdu:
      'ہم بطور مینوفیکچرر آپ کے ساتھ کام کر کے خوشی محسوس کریں گے۔ ہم ٹیم کٹس، ٹی شرٹس، پولو شرٹس، ہوڈیز، جیکٹس، ٹریک سوٹس اور جاگرز تیار کرتے ہیں۔ آپ کس پروڈکٹ سے آغاز کرنا چاہتے ہیں؟',
    customerInputUrduHint: 'گاہک طویل المدتی یا قابلِ اعتماد ملبوسات مینوفیکچرر تلاش کر رہا ہے۔',
  },
  {
    id: 'WL-0004',
    category: 'products_sportswear',
    customerEnglish: 'Do you manufacture custom sportswear and activewear?',
    alternatives: [
      'What sportswear items do you make?',
      'Do you produce gym wear and activewear?',
      'I need fitness and training apparel',
      'Can you make athletic team wear?',
    ],
    keywords: ['sportswear', 'activewear', 'gymwear', 'athletic', 'training', 'fitness'],
    approvedResponseEnglish:
      'Yes, we manufacture a wide range of custom sportswear and activewear in Sialkot, including team uniforms, training kits, tracksuits, compression/athletic tees, joggers, and shorts. Which items are you planning to order?',
    responseUrdu:
      'جی ہاں، ہم سیالکوٹ میں کسٹم اسپورٹس ویئر اور ایکٹو ویئر تیار کرتے ہیں، جن میں ٹیم یونیفارمز، ٹریننگ کٹس، ٹریک سوٹس، جاگرز اور شارٹس شامل ہیں۔ آپ کو کون سی آئٹمز درکار ہیں؟',
    customerInputUrduHint: 'گاہک کسٹم اسپورٹس ویئر اور ایکٹو ویئر کی تیاری کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0005',
    category: 'tshirts',
    customerEnglish: 'Can you make custom t-shirts and polo shirts?',
    alternatives: [
      'Do you manufacture t shirts?',
      'I need oversized graphic tees',
      'Do you make custom polo shirts with logo?',
      'Looking for bulk blank and printed tees',
      'Can you supply crew neck tshirts?',
    ],
    keywords: ['tshirt', 'shirt', 'tee', 'polo', 'oversized', 'graphic', 'crewneck'],
    approvedResponseEnglish:
      'Yes, we manufacture custom t-shirts, oversized tees, graphic tees, and polo shirts with custom logos, printing, embroidery, and private labels. Could you share your preferred style, quantity, and logo requirements?',
    responseUrdu:
      'جی ہاں، ہم کسٹم ٹی شرٹس، اوور سائزڈ ٹیز، گرافک ٹیز اور پولو شرٹس کسٹم لوگو، پرنٹنگ، ایمبرائیڈری اور پرائیویٹ لیبل کے ساتھ تیار کرتے ہیں۔ براہِ کرم اپنی مطلوبہ مقدار اور ڈیزائن بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم ٹی شرٹس یا پولو شرٹس بنوانے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0006',
    category: 'hoodies_jackets',
    customerEnglish: 'Can you manufacture hoodies and tracksuits with our logo?',
    alternatives: [
      'Do you make custom hoodies and sweatshirts?',
      'I want pullover hoodies with our brand logo',
      'Do you manufacture zip up hoodies and crewnecks?',
      'Can you produce heavyweight fleece hoodies?',
    ],
    keywords: ['hoodie', 'sweatshirt', 'pullover', 'zip', 'fleece', 'logo', 'tracksuit'],
    approvedResponseEnglish:
      'Yes, we manufacture custom pullover hoodies, zip-up hoodies, crewneck sweatshirts, and matching tracksuits with your logo, embroidery, screen printing, or private labeling. How many pieces are you planning to order, and what styles or colors do you need?',
    responseUrdu:
      'جی ہاں، ہم کسٹم پل اوور ہوڈیز، زپ اپ ہوڈیز، سویٹ شرٹس اور ٹریک سوٹس آپ کے لوگو، ایمبرائیڈری یا پرنٹنگ کے ساتھ تیار کرتے ہیں۔ آپ کو کتنی مقدار اور کون سے رنگ درکار ہیں؟',
    customerInputUrduHint: 'گاہک اپنے لوگو کے ساتھ ہوڈیز، سویٹ شرٹس یا ٹریک سوٹس بنوانا چاہتا ہے۔',
  },
  {
    id: 'WL-0007',
    category: 'jackets_winter_outerwear',
    customerEnglish: 'Do you make jackets, varsity jackets, and leather jackets?',
    alternatives: [
      'Can you manufacture winter jackets and windbreakers?',
      'Do you supply leather jackets?',
      'I need custom puffer and warm up jackets',
      'Can you produce team varsity jackets?',
    ],
    keywords: ['jacket', 'leather', 'varsity', 'windbreaker', 'puffer', 'winter', 'outerwear'],
    approvedResponseEnglish:
      'Yes, we manufacture custom jackets including warm-up jackets, windbreakers, varsity jackets, and leather jackets tailored to your design and branding. Which jacket style and quantity are you looking for?',
    responseUrdu:
      'جی ہاں، ہم وارم اپ جیکٹس، ونڈ بریکرز، وارسٹی جیکٹس اور لیدر جیکٹس آپ کے ڈیزائن اور برانڈنگ کے مطابق تیار کرتے ہیں۔ آپ کو کس اسٹائل کی جیکٹ اور کتنی مقدار چاہیے؟',
    customerInputUrduHint: 'گاہک جیکٹس، لیدر جیکٹس یا سردیوں کے آؤٹر ویئر کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0008',
    category: 'football_jerseys_kits',
    customerEnglish: 'Can you manufacture custom football and soccer uniforms?',
    alternatives: [
      'Do you make soccer jerseys and shorts?',
      'I need custom football kits for my club',
      'Can you do sublimated soccer team kits with player names and numbers?',
      'Looking for goalkeeper and match day football kits',
    ],
    keywords: ['football', 'soccer', 'jersey', 'kit', 'uniform', 'club', 'goalkeeper', 'match'],
    approvedResponseEnglish:
      'Yes, we manufacture custom football and soccer match kits, training kits, and goalkeeper uniforms with full sublimation, logos, and player names and numbers. How many team sets do you need, and which country should we ship to?',
    responseUrdu:
      'جی ہاں، ہم کسٹم فٹ بال اور ساکر میچ کٹس، ٹریننگ کٹس اور گول کیپر یونیفارمز مکمل سبلیمیشن، لوگو، اور کھلاڑیوں کے نام و نمبرز کے ساتھ تیار کرتے ہیں۔ آپ کو کتنے سیٹس درکار ہیں؟',
    customerInputUrduHint: 'گاہک کسٹم فٹ بال یا ساکر یونیفارمز بنوانے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0009',
    category: 'basketball_team_kits',
    customerEnglish: 'Do you make custom basketball uniforms and other team jerseys?',
    alternatives: [
      'Can you produce basketball jerseys and shorts?',
      'Do you manufacture baseball and hockey uniforms?',
      'We need reversible basketball team kits',
      'Can you make league uniforms for multiple sports?',
    ],
    keywords: ['basketball', 'baseball', 'hockey', 'softball', 'team', 'league', 'reversible', 'jersey'],
    approvedResponseEnglish:
      'Yes, we produce custom basketball uniforms (jerseys and shorts) as well as team jerseys across sports including baseball and hockey. Could you share your team quantity, design style, and sizing breakdown?',
    responseUrdu:
      'جی ہاں، ہم کسٹم باسکٹ بال یونیفارمز (جرسی اور شارٹس) سمیت بیس بال اور ہاکی کے ٹیم یونیفارمز بھی تیار کرتے ہیں۔ براہِ کرم ٹیم کی مقدار اور ڈیزائن کی تفصیل بتائیں۔',
    customerInputUrduHint: 'گاہک باسکٹ بال یا دیگر کھیلوں کی ٹیم یونیفارمز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0010',
    category: 'tracksuits_sportswear',
    customerEnglish: 'Do you manufacture custom training and travel tracksuits?',
    alternatives: [
      'I want bulk tracksuits for my sports club',
      'Can you make full zip tracksuits with team crest?',
      'Do you supply sweatsuits and warm up tracksuits?',
    ],
    keywords: ['tracksuit', 'sweatsuit', 'training', 'travel', 'zip', 'crest'],
    approvedResponseEnglish:
      'Yes, we manufacture custom training and travel tracksuits with custom colors, piping, logos, and embroidery or printing. Let us know your required quantity and preferred colors so we can assist.',
    responseUrdu:
      'جی ہاں، ہم کسٹم ٹریننگ اور ٹریول ٹریک سوٹس کسٹم رنگوں، لوگو اور ایمبرائیڈری یا پرنٹنگ کے ساتھ تیار کرتے ہیں۔ براہِ کرم اپنی مطلوبہ مقدار اور رنگ بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم ٹریک سوٹس کی تیاری کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0011',
    category: 'shorts_joggers_pants',
    customerEnglish: 'Do you manufacture joggers, sweatpants, and sports shorts?',
    alternatives: [
      'Can you make fleece joggers with pockets?',
      'I need custom athletic shorts with drawstring',
      'Do you produce mesh basketball shorts and running shorts?',
    ],
    keywords: ['jogger', 'sweatpant', 'short', 'pants', 'pocket', 'drawstring', 'mesh'],
    approvedResponseEnglish:
      'Yes, we manufacture custom joggers, sweatpants, and sports shorts including mesh shorts and training shorts with custom logos and pockets. What style and quantity are you interested in?',
    responseUrdu:
      'جی ہاں، ہم کسٹم جاگرز، سویٹ پینٹس اور اسپورٹس شارٹس کسٹم لوگو اور پاکٹس کے ساتھ تیار کرتے ہیں۔ آپ کو کس اسٹائل اور کتنی مقدار کی ضرورت ہے؟',
    customerInputUrduHint: 'گاہک جاگرز، سویٹ پینٹس یا اسپورٹس شارٹس کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0012',
    category: 'custom_designs_logos',
    customerEnglish: 'Can you add our custom logo and private label to the clothes?',
    alternatives: [
      'Do you offer OEM and private label manufacturing?',
      'Can you put our brand neck label and hang tags?',
      'I have my own tech pack and artwork',
      'Can you make garments based on our custom design?',
    ],
    keywords: ['custom', 'logo', 'private', 'label', 'tag', 'techpack', 'artwork', 'oem', 'brand'],
    approvedResponseEnglish:
      'Yes, we offer full custom manufacturing and private labeling, including custom neck labels, hang tags, logos, and production from your artwork or tech pack. Please share your logo or design details and the products you want to customize.',
    responseUrdu:
      'جی ہاں، ہم مکمل کسٹم مینوفیکچرنگ اور پرائیویٹ لیبلنگ فراہم کرتے ہیں، جس میں کسٹم نیک لیبلز، ہینگ ٹیگز، لوگو اور آپ کے ڈیزائن یا ٹیک پیک کے مطابق تیاری شامل ہے۔',
    customerInputUrduHint: 'گاہک کسٹم لوگو، پرائیویٹ لیبل یا اپنے ڈیزائن کے مطابق تیاری کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0013',
    category: 'customization',
    customerEnglish: 'Can we customize colors, collars, zippers, and player names?',
    alternatives: [
      'What customization options do you offer?',
      'Can we personalize jerseys with individual names and numbers?',
      'Can we choose custom trim, cuffs, and waistband?',
    ],
    keywords: ['customize', 'personalize', 'collar', 'zipper', 'cuff', 'waistband', 'name', 'number'],
    approvedResponseEnglish:
      'Yes, you can customize colors, collar styles, zippers, trims, and individual player names and numbers. Share which garment and customization details you need so we can confirm feasibility with our production team.',
    responseUrdu:
      'جی ہاں، آپ رنگ، کالر کا اسٹائل، زپ، کف اور کھلاڑیوں کے انفرادی نام اور نمبرز کسٹمائز کروا سکتے ہیں۔ اپنی مطلوبہ تفصیلات بتائیں تاکہ ہماری پروڈکشن ٹیم تصدیق کر سکے۔',
    customerInputUrduHint: 'گاہک لباس میں کسٹمائزیشن کے مختلف آپشنز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0014',
    category: 'manufacturing_printing_embroidery',
    customerEnglish: 'Do you offer sublimation printing, screen printing, and embroidery?',
    alternatives: [
      'What printing and embroidery methods do you have?',
      'Can you do puff print, DTF, DTG, or chenille patches?',
      'Do you use plastisol ink or water based ink?',
      'Can you do 3D embroidery or woven badges?',
    ],
    keywords: ['sublimation', 'print', 'screen', 'embroidery', 'dtf', 'dtg', 'puff', 'plastisol', 'patch', 'badge'],
    approvedResponseEnglish:
      'Yes, we offer sublimation printing, screen printing, and embroidery, and we can review specialty finishes like puff print, DTF/DTG, or patches depending on your garment and artwork. Could you share your artwork and preferred decoration method so our team can confirm?',
    responseUrdu:
      'جی ہاں، ہم سبلیمیشن پرنٹنگ، اسکرین پرنٹنگ اور ایمبرائیڈری کرتے ہیں، اور آپ کے ڈیزائن کے مطابق دیگر پرنٹنگ طریقے بھی ٹیم سے کنفرم کر سکتے ہیں۔ براہِ کرم اپنا آرٹ ورک اور پروڈکٹ بتائیں۔',
    customerInputUrduHint: 'گاہک پرنٹنگ اور ایمبرائیڈری کے طریقوں کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0015',
    category: 'pricing_quotations_negotiation',
    customerEnglish: 'How much for 50 custom soccer jerseys?',
    alternatives: [
      'What is the price per piece?',
      'Can you send me a price quote?',
      'How much do your hoodies and t-shirts cost?',
      'Do you give bulk discounts for larger quantities?',
      'What is your wholesale pricing?',
    ],
    keywords: ['price', 'cost', 'rate', 'quote', 'quotation', 'much', 'discount', 'wholesale', 'dollar', 'usd'],
    approvedResponseEnglish:
      'Pricing depends on the exact product, fabric preference, printing or embroidery artwork, and total order quantity. I will note your exact requirements and confirm a verified quotation with our business owner. Could you also share your customization details and destination country?',
    responseUrdu:
      'قیمت پروڈکٹ کی قسم، فیبرک، پرنٹنگ یا ایمبرائیڈری کے کام اور مجموعی مقدار پر منحصر ہوتی ہے۔ میں آپ کی ضرورت نوٹ کر رہا ہوں تاکہ ہمارے اونر آپ کو تصدیق شدہ قیمت کا کوٹیشن دے سکیں۔',
    customerInputUrduHint: 'گاہک پروڈکٹ کی قیمت، کوٹیشن یا بلک ڈسکاؤنٹ کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0016',
    category: 'order_collection',
    customerEnglish: 'Here is my name, email, and WhatsApp number to proceed with my order',
    alternatives: [
      'My email is buyer@example.com and my WhatsApp is +1 555 123 4567',
      'I want to place an order, here are my contact details',
      'Please send the order confirmation to my email',
      'My name is John and I am in the USA',
    ],
    keywords: ['email', 'whatsapp', 'phone', 'contact', 'name', 'address', 'order', 'proceed'],
    approvedResponseEnglish:
      'Thank you for sharing your contact and order details. I have recorded your information for our team at W Lord Market so the owner can review everything, confirm final pricing and shipping, and share approved Payoneer payment instructions directly with you.',
    responseUrdu:
      'آپ کی رابطہ اور آرڈر کی تفصیلات شیئر کرنے کا شکریہ۔ میں نے یہ معلومات W Lord Market کی ٹیم کے لیے محفوظ کر لی ہیں تاکہ اونر حتمی قیمت، شپنگ اور Payoneer ادائیگی کی تصدیق شدہ ہدایات آپ کو فراہم کر سکیں۔',
    customerInputUrduHint: 'گاہک نے آرڈر آگے بڑھانے کے لیے اپنا نام، ای میل یا واٹس ایپ رابطہ نمبر فراہم کیا ہے۔',
  },
  {
    id: 'WL-0017',
    category: 'pricing_quotation',
    customerEnglish: 'Can you give me a rough estimate or unit rate for wholesale orders?',
    alternatives: [
      'How much does one hoodie cost in bulk?',
      'What is the unit cost for 100 t-shirts?',
      'Could you quote me FOB or shipped price?',
    ],
    keywords: ['estimate', 'unit', 'rate', 'quote', 'bulk', 'cost', 'fob'],
    approvedResponseEnglish:
      'Because every custom order varies by fabric, stitching, decoration, and destination, we do not guess rates automatically. Please share your product, quantity, logo details, and destination country, and our owner will send you an accurate verified quote.',
    responseUrdu:
      'چونکہ ہر کسٹم آرڈر فیبرک، سلائی، لوگو ورک اور ملک کے لحاظ سے مختلف ہوتا ہے، اس لیے ہم اندازے سے ریٹ نہیں بتاتے۔ براہِ کرم اپنی مکمل تفصیلات بتائیں تاکہ اونر آپ کو درست کوٹیشن دے سکیں۔',
    customerInputUrduHint: 'گاہک ہول سیل آرڈر کے لیے یونٹ ریٹ یا تخمینہ مانگ رہا ہے۔',
  },
  {
    id: 'WL-0018',
    category: 'moq_wholesale_inquiries',
    customerEnglish: 'What is your minimum order quantity?',
    alternatives: [
      'What is your MOQ?',
      'How many pieces do I have to order at minimum?',
      'Do you accept small batch orders or low MOQ?',
      'Can I start with a small wholesale quantity?',
    ],
    keywords: ['moq', 'minimum', 'quantity', 'wholesale', 'small', 'batch', 'pieces'],
    approvedResponseEnglish:
      'Minimum order quantities depend on the product type and whether it requires custom fabric, sublimation, printing, or embroidery. Tell us which product and approximate quantity you have in mind, and I will confirm the exact MOQ with our business owner for you.',
    responseUrdu:
      'کم از کم آرڈر کی مقدار (MOQ) پروڈکٹ کی قسم اور کسٹمائزیشن (پرنٹنگ، سبلیمیشن یا ایمبرائیڈری) پر منحصر ہوتی ہے۔ آپ اپنی مطلوبہ پروڈکٹ اور اندازاً مقدار بتا دیں تاکہ ہم اونر سے درست MOQ کنفرم کر سکیں۔',
    customerInputUrduHint: 'گاہک کم از کم آرڈر کی مقدار (MOQ) یا چھوٹے بیچ کے آرڈر کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0019',
    category: 'moq_wholesale',
    customerEnglish: 'Do you do wholesale orders for retail stores and distributors?',
    alternatives: [
      'Can I buy wholesale from your factory?',
      'We are a retail shop looking for wholesale apparel',
      'Do you work with B2B wholesale buyers?',
    ],
    keywords: ['wholesale', 'retail', 'distributor', 'b2b', 'store', 'shop'],
    approvedResponseEnglish:
      'Yes, we supply wholesale and custom manufacturing orders for retail stores, sports clubs, and brand buyers worldwide. Let us know which products and quantities your store needs so our team can prepare a verified quote.',
    responseUrdu:
      'جی ہاں، ہم دنیا بھر کے ریٹیل اسٹورز، اسپورٹس کلبز اور برانڈز کے لیے ہول سیل اور کسٹم آرڈرز تیار کرتے ہیں۔ براہِ کرم اپنی پروڈکٹس اور مقدار کی ضرورت بتائیں۔',
    customerInputUrduHint: 'گاہک ریٹیل اسٹور یا ڈسٹری بیوٹر کے لیے ہول سیل سپلائی کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0020',
    category: 'bulk_order_quantities',
    customerEnglish: 'Can your factory handle bulk orders of 500 or 1,000 pieces?',
    alternatives: [
      'What is your production capacity for large orders?',
      'We need 300 team sets for a tournament',
      'Can you produce 500 custom t-shirts and 200 hoodies?',
    ],
    keywords: ['bulk', 'capacity', '500', '1000', '300', '200', 'large', 'tournament', 'pieces'],
    approvedResponseEnglish:
      'Yes, we handle bulk manufacturing orders for clubs, events, and brands. Please share your product breakdown, customization details, and target delivery timeline so our owner and production team can confirm production scheduling and pricing.',
    responseUrdu:
      'جی ہاں، ہم کلبز، ایونٹس اور برانڈز کے لیے بڑے بلک آرڈرز تیار کرتے ہیں۔ براہِ کرم اپنی مصنوعات کی تفصیل، کسٹمائزیشن اور مطلوبہ وقت بتائیں تاکہ ہماری ٹیم شیڈول اور قیمت کی تصدیق کر سکے۔',
    customerInputUrduHint: 'گاہک بڑے بلک آرڈر اور فیکٹری کی پیداواری صلاحیت کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0021',
    category: 'shipping_tracking_customs',
    customerEnglish: 'Do you deliver to the UK and USA?',
    alternatives: [
      'Do you ship internationally?',
      'Can you ship to California, Texas, or New York?',
      'How do shipping, tracking, and customs duties work?',
      'How much does shipping cost and how many days does delivery take?',
    ],
    keywords: ['ship', 'deliver', 'usa', 'uk', 'international', 'tracking', 'customs', 'duty', 'courier', 'dhl', 'fedex'],
    approvedResponseEnglish:
      'Yes, we deliver both locally within Pakistan and internationally to the USA, UK, Canada, Europe, and worldwide. Exact shipping charges, transit options, and customs details depend on your destination country and parcel weight—let me know your country and order details so our owner can confirm the verified shipping quote.',
    responseUrdu:
      'جی ہاں، ہم پاکستان کے اندر اور بین الاقوامی سطح پر امریکہ (USA)، برطانیہ (UK)، کینیڈا، یورپ اور دنیا بھر میں ڈلیوری کرتے ہیں۔ شپنگ چارجز اور کسٹمز کی تفصیلات آپ کے ملک اور وزن پر منحصر ہیں، جن کی تصدیق ہمارے اونر کریں گے۔',
    customerInputUrduHint: 'گاہک امریکہ، برطانیہ یا بین الاقوامی شپنگ، ٹریکنگ اور کسٹمز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0022',
    category: 'shipping_delivery',
    customerEnglish: 'How long does production and shipping take?',
    alternatives: [
      'What is your turnaround time?',
      'When can I receive my order?',
      'What is the delivery lead time?',
    ],
    keywords: ['delivery', 'shipping', 'lead', 'turnaround', 'timeline', 'receive', 'long'],
    approvedResponseEnglish:
      'Production and delivery timelines depend on the item, customization complexity, order quantity, and your destination country. Share your destination country and target date, and I will confirm a realistic verified schedule with our owner.',
    responseUrdu:
      'تیاری اور ڈلیوری کا وقت پروڈکٹ، کسٹمائزیشن، آرڈر کی مقدار اور آپ کے ملک پر منحصر ہوتا ہے۔ براہِ کرم اپنا ملک اور مطلوبہ تاریخ بتائیں تاکہ اونر آپ کو درست شیڈول کنفرم کر سکیں۔',
    customerInputUrduHint: 'گاہک آرڈر کی تیاری اور ڈلیوری کے وقت کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0023',
    category: 'international_buyers_regions',
    customerEnglish: 'Do you work with buyers in Canada, Germany, France, or Australia?',
    alternatives: [
      'I am messaging from Canada, can I order from you?',
      'Do you export to European Union countries?',
      'We are based in Australia, do you supply here?',
    ],
    keywords: ['canada', 'europe', 'eu', 'germany', 'france', 'australia', 'spain', 'italy', 'export', 'abroad', 'overseas'],
    approvedResponseEnglish:
      'Yes, we supply custom sportswear and apparel to international buyers across the USA, UK, Canada, Europe, Australia, and other regions. Tell us which country you are located in and what products you are looking for.',
    responseUrdu:
      'جی ہاں، ہم امریکہ، برطانیہ، کینیڈا، یورپ، آسٹریلیا اور دیگر ممالک کے خریداروں کو کسٹم اسپورٹس ویئر اور ملبوسات سپلائی کرتے ہیں۔ براہِ کرم اپنا ملک اور مطلوبہ پروڈکٹ بتائیں۔',
    customerInputUrduHint: 'گاہک کینیڈا، یورپ، آسٹریلیا یا دیگر بین الاقوامی خطوں میں سپلائی کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0024',
    category: 'payment_payoneer_billing',
    customerEnglish: 'Do you accept Payoneer payment?',
    alternatives: [
      'How do international customers pay?',
      'What payment methods do you accept?',
      'Can I pay via Payoneer invoice, card, or bank wire?',
      'Do you take a deposit before production?',
    ],
    keywords: ['pay', 'payoneer', 'payment', 'invoice', 'wire', 'bank', 'card', 'paypal', 'deposit', 'balance'],
    approvedResponseEnglish:
      'Our intended international payment method is Payoneer. Once your order details, pricing, and shipping are finalized, our business owner will confirm the official payment terms and share approved Payoneer payment instructions directly with you.',
    responseUrdu:
      'بین الاقوامی ادائیگی کے لیے ہمارا مجوزہ طریقہ Payoneer ہے۔ جب آپ کے آرڈر کی تفصیلات، قیمت اور شپنگ طے ہو جائے گی تو ہمارے اونر خود آپ کو Payoneer کی تصدیق شدہ ہدایات فراہم کریں گے۔',
    customerInputUrduHint: 'گاہک ادائیگی کے طریقوں اور Payoneer کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0025',
    category: 'payment_payoneer',
    customerEnglish: 'Can you send me your Payoneer email or payment link right now?',
    alternatives: [
      'Where do I send Payoneer money?',
      'Give me your Payoneer account details',
      'How do I pay my Payoneer invoice?',
    ],
    keywords: ['payoneer', 'email', 'link', 'account', 'invoice', 'send'],
    approvedResponseEnglish:
      'For security and accuracy, we never share Payoneer account credentials or payment links automatically in chat. Once our owner confirms your quote and final order summary, they will provide verified Payoneer payment instructions directly.',
    responseUrdu:
      'سیکیورٹی اور درستگی کے لیے ہم چیٹ میں خودکار طور پر Payoneer اکاؤنٹ کی تفصیلات یا ادائیگی کا لنک نہیں دیتے۔ جب اونر آپ کا آرڈر اور کوٹیشن کنفرم کریں گے تو وہ خود تصدیق شدہ Payoneer ہدایات بھیجیں گے۔',
    customerInputUrduHint: 'گاہک فوری طور پر Payoneer ای میل یا ادائیگی کا لنک مانگ رہا ہے۔',
  },
  {
    id: 'WL-0026',
    category: 'samples_design_approvals',
    customerEnglish: 'Can I order a sample before placing a bulk order?',
    alternatives: [
      'Do you make pre-production samples?',
      'Can you show me a digital mockup and product photos first?',
      'How do design approvals work before bulk production?',
    ],
    keywords: ['sample', 'prototype', 'pps', 'mockup', 'photo', 'picture', 'pic', 'approval'],
    approvedResponseEnglish:
      'Yes, sample requests, product photos, and pre-production design approvals can be arranged depending on your item and customization. Let us know what product you want to sample, and our owner will confirm sample availability, timeline, and terms with you.',
    responseUrdu:
      'جی ہاں، پروڈکٹ اور کسٹمائزیشن کے مطابق سیمپل، پروڈکٹ کی تصاویر اور پروڈکشن سے پہلے ڈیزائن کی منظوری کا انتظام کیا جا سکتا ہے۔ براہِ کرم بتائیں کہ آپ کو کس پروڈکٹ کا سیمپل چاہیے۔',
    customerInputUrduHint: 'گاہک بلک آرڈر سے پہلے سیمپل، موک اپ یا ڈیزائن اپروول کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0027',
    category: 'samples',
    customerEnglish: 'Do you offer free samples or how much is a sample?',
    alternatives: [
      'Can you send a sample kit?',
      'What is the cost for one custom sample hoodie?',
    ],
    keywords: ['sample', 'free', 'cost', 'kit'],
    approvedResponseEnglish:
      'Sample terms and fees depend on the specific garment and customization involved. Please share the item and your destination country, and I will check exact sample details with our owner.',
    responseUrdu:
      'سیمپل کی شرائط اور فیس مطلوبہ ملبوسات اور کسٹمائزیشن پر منحصر ہوتی ہے۔ براہِ کرم اپنی پروڈکٹ اور ملک بتا دیں تاکہ میں اونر سے سیمپل کی تفصیلات کنفرم کر سکوں۔',
    customerInputUrduHint: 'گاہک سیمپل کی قیمت یا مفت سیمپل کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0028',
    category: 'colors_sizes_fabrics',
    customerEnglish: 'What fabrics, colors, and sizes do you offer?',
    alternatives: [
      'Do you have a size chart?',
      'What GSM cotton or polyester blends do you use?',
      'Can you dye custom Pantone colors?',
      'Do you make youth and adult sizes up to 3XL?',
    ],
    keywords: ['fabric', 'material', 'gsm', 'cotton', 'polyester', 'fleece', 'pique', 'mesh', 'color', 'pantone', 'size', 'chart'],
    approvedResponseEnglish:
      'We work with athletic polyester, cotton, fleece, french terry, pique, and custom blends across youth and adult sizes and custom colorways. Share the garment type and any target fabric weight or size chart needs so our production team can confirm the exact verified specifications.',
    responseUrdu:
      'ہم مختلف فیبرکس جیسے پولی یسٹر، کاٹن، فلیس، فرینچ ٹیری اور پیکی میں یوتھ اور ایڈلٹ سائزز اور کسٹم رنگوں کے ساتھ کام کرتے ہیں۔ براہِ کرم اپنی مطلوبہ پروڈکٹ اور فیبرک یا سائز کی ضرورت بتائیں۔',
    customerInputUrduHint: 'گاہک فیبرک، GSM، رنگوں اور سائز چارٹ کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0029',
    category: 'fabric_sizing',
    customerEnglish: 'Do your garments follow US, UK, or European sizing standards?',
    alternatives: [
      'Can we use our own size chart measurements?',
      'How do oversized boxy fits measure?',
      'Will the fabric shrink or pill after washing?',
    ],
    keywords: ['size', 'sizing', 'measurement', 'chart', 'fit', 'oversized', 'boxy', 'shrink', 'pill', 'cotton'],
    approvedResponseEnglish:
      'We can manufacture according to standard US/UK/EU sizing or your own custom measurement spec sheet. Share your preferred fit and target sizing standard, and our production team will verify the exact chart with you before production.',
    responseUrdu:
      'ہم US، UK یا یورپی سائزنگ کے معیار یا آپ کے اپنے دیے گئے پیمائش چارٹ کے مطابق ملبوسات تیار کر سکتے ہیں۔ براہِ کرم اپنی پسندیدہ فٹنگ اور سائز چارٹ کی ضرورت بتائیں۔',
    customerInputUrduHint: 'گاہک سائزنگ اسٹینڈرڈز، پیمائش اور فیبرک کی کوالٹی کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0030',
    category: 'fabric_stitching_sizing_edge',
    customerEnglish: 'How is your stitching quality and seam durability?',
    alternatives: [
      'Do you do double stitching and reinforced seams?',
      'Are your zippers YKK or heavy duty?',
      'Tell me about fabric quality and finishing',
    ],
    keywords: ['stitch', 'stitching', 'seam', 'quality', 'zipper', 'heavyweight', 'lightweight'],
    approvedResponseEnglish:
      'Quality stitching and clean finishing are core priorities in our Sialkot manufacturing workflow. If you have specific stitching, seam, or hardware requirements for your garment, let us know and our production team will confirm what options apply to your order.',
    responseUrdu:
      'سیالکوٹ میں ہماری پیداوار کے دوران معیاری سلائی اور عمدہ فنشنگ پر خصوصی توجہ دی جاتی ہے۔ اگر آپ کی کوئی مخصوص سلائی یا زپ کی ضرورت ہے تو بتائیں تاکہ ہماری پروڈکشن ٹیم تصدیق کر سکے۔',
    customerInputUrduHint: 'گاہک سلائی کے معیار، سیمز اور ہارڈویئر کی پائیداری کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0031',
    category: 'availability_general',
    customerEnglish: 'What products do you have available right now?',
    alternatives: [
      'Do you have a catalog I can look at?',
      'Do you have ready stock or is everything made to order?',
      'What blanks do you carry?',
    ],
    keywords: ['available', 'availability', 'catalog', 'catalogue', 'stock', 'ready', 'blank', 'blanks'],
    approvedResponseEnglish:
      'We primarily manufacture custom-to-order sportswear and apparel, and our team can also check whether any ready items or blanks match your request. Tell us which product you are looking for so our team can confirm current availability.',
    responseUrdu:
      'ہم بنیادی طور پر کسٹم آرڈر کے مطابق اسپورٹس ویئر اور ملبوسات تیار کرتے ہیں، اور ہماری ٹیم موجودہ اسٹاک یا بلینکس کی دستیابی بھی چیک کر سکتی ہے۔ براہِ کرم بتائیں کہ آپ کو کون سی پروڈکٹ درکار ہے۔',
    customerInputUrduHint: 'گاہک کیٹلاگ، دستیاب اسٹاک یا بلینک آئٹمز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0032',
    category: 'stock_availability',
    customerEnglish: 'Do you keep ready to ship blank hoodies or t-shirts in stock?',
    alternatives: [
      'Is this in stock for immediate dispatch?',
      'Can I order pre-made stock items?',
    ],
    keywords: ['stock', 'ready', 'immediate', 'inventory', 'blank'],
    approvedResponseEnglish:
      'Most of our production is made to order to match buyer specs, though our team can verify if any ready-to-ship blanks or stock items are currently available. Please let us know the product, color, and quantity you need.',
    responseUrdu:
      'ہمارا زیادہ تر کام خریدار کی ضرورت کے مطابق تیار کیا جاتا ہے، تاہم ہماری ٹیم چیک کر سکتی ہے کہ آیا کوئی ریڈی اسٹاک یا بلینکس دستیاب ہیں یا نہیں۔ براہِ کرم پروڈکٹ اور مقدار بتائیں۔',
    customerInputUrduHint: 'گاہک فوری ترسیل کے لیے ریڈی اسٹاک یا بلینکس کی موجودگی پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0033',
    category: 'trust_factory_verification',
    customerEnglish: 'Are you ISO 9001 certified?',
    alternatives: [
      'Do you have ISO, BSCI, or OEKO-TEX certifications?',
      'How do I know your factory is legitimate?',
      'Can you verify your Sialkot manufacturing facility?',
      'Are you a real factory or scam?',
    ],
    keywords: ['iso', 'bsci', 'oeko', 'certification', 'certified', 'legit', 'verify', 'factory', 'trust'],
    approvedResponseEnglish:
      'We operate from Sialkot, Pakistan as W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT (wlordmarket.com). For any specific quality certifications, factory documentation, or audit verification requests, I will note your request so our business owner can share accurate, verified information directly.',
    responseUrdu:
      'ہم سیالکوٹ، پاکستان میں W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے طور پر کام کرتے ہیں۔ کسی بھی مخصوص کوالٹی سرٹیفیکیشن یا فیکٹری کی تصدیقی دستاویزات کے لیے میں آپ کی درخواست اونر تک پہنچا دوں گا تاکہ درست معلومات فراہم کی جائیں۔',
    customerInputUrduHint: 'گاہک فیکٹری کی تصدیق یا ISO/کوالٹی سرٹیفیکیشنز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0034',
    category: 'order_confirmation_details',
    customerEnglish: 'How do I confirm and finalize my order?',
    alternatives: [
      'What details do you need to start my order?',
      'Ready to confirm my order details',
      'What happens after I confirm the mockup and quote?',
    ],
    keywords: ['confirm', 'confirmation', 'finalize', 'start', 'details', 'order'],
    approvedResponseEnglish:
      'To confirm an order, we collect your name, email or WhatsApp contact, destination country/address, product, quantity, sizes, colors, and logo/customization details. Once you review and confirm those details, our owner finalizes pricing, shipping, and approved Payoneer payment instructions.',
    responseUrdu:
      'آرڈر کی تصدیق کے لیے ہمیں آپ کا نام، ای میل یا واٹس ایپ، ملک/پتہ، پروڈکٹ، مقدار، سائزز، رنگ اور لوگو کی تفصیلات درکار ہوتی ہیں۔ تصدیق کے بعد اونر حتمی قیمت، شپنگ اور Payoneer ہدایات فراہم کرتے ہیں۔',
    customerInputUrduHint: 'گاہک آرڈر کی تصدیق کے طریقہ کار اور ضروری تفصیلات کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0035',
    category: 'complaints_returns_support',
    customerEnglish: 'What happens if items arrive damaged, defective, or missing?',
    alternatives: [
      'What is your return or replacement policy?',
      'My shipment had a defect or wrong size',
      'There is a print cracking or peeling issue',
      'My parcel is delayed, can you help?',
    ],
    keywords: ['damage', 'defect', 'miss', 'wrong', 'return', 'refund', 'replace', 'exchange', 'delay', 'late', 'broken', 'crack', 'peeling'],
    approvedResponseEnglish:
      'We take product issues, shortages, and delivery concerns seriously. Please share your order reference, photos if applicable, and what went wrong—I will escalate this directly to our business owner and team so we can review and resolve it promptly.',
    responseUrdu:
      'ہم نقصان، کمی، پرنٹنگ کے مسئلے یا تاخیر کی شکایات کو سنجیدگی سے لیتے ہیں۔ براہِ کرم اپنے آرڈر کی تفصیل اور مسئلے کی وضاحت (اور اگر ممکن ہو تو تصاویر) شیئر کریں تاکہ ہمارے اونر اور ٹیم فوری جائزہ لے کر حل فراہم کر سکیں۔',
    customerInputUrduHint: 'گاہک خراب سامان، کمی، واپسی یا آرڈر میں مسئلے کی شکایت کر رہا ہے۔',
  },
  {
    id: 'WL-0036',
    category: 'followup_closing_sales',
    customerEnglish: 'Let me check with my team and get back to you',
    alternatives: [
      'I will think about it and message you later',
      'Thanks for the help, talk soon',
      'Okay, I will prepare my logo file first',
    ],
    keywords: ['later', 'think', 'check', 'soon', 'thank', 'thanks'],
    approvedResponseEnglish:
      'Of course, take your time reviewing with your team. Whenever you have your logo, quantities, or destination country ready, reach back out to us at W Lord Market and we will be happy to assist you.',
    responseUrdu:
      'جی بالکل، آپ اپنی ٹیم کے ساتھ مشورہ کر لیں۔ جب بھی آپ اپنا لوگو، مقدار یا تفصیلات تیار کر لیں، W Lord Market سے دوبارہ رابطہ کریں—ہمیں آپ کی مدد کر کے خوشی ہوگی۔',
    customerInputUrduHint: 'گاہک نے مشورہ کرنے یا بعد میں رابطہ کرنے کا کہا ہے۔',
  },
  {
    id: 'WL-0037',
    category: 'closing',
    customerEnglish: 'Thank you, goodbye!',
    alternatives: [
      'Thanks a lot for your time',
      'Appreciate the help, have a great day',
      'Bye for now',
    ],
    keywords: ['thank', 'goodbye', 'bye', 'appreciate', 'great'],
    approvedResponseEnglish:
      'Thank you for contacting W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT. Have a wonderful day, and feel free to reach out anytime you need custom sportswear or apparel.',
    responseUrdu:
      'W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT سے رابطہ کرنے کا شکریہ۔ آپ کا دن اچھا گزرے، کسی بھی وقت دوبارہ رابطہ کر سکتے ہیں۔',
    customerInputUrduHint: 'گاہک نے شکریہ ادا کر کے بات چیت ختم کی۔',
  },
  {
    id: 'WL-0038',
    category: 'informal_short_typos',
    customerEnglish: 'yo u guys make custom hoddies n tshrt?',
    alternatives: [
      'wat is ur moq bro',
      'how mch for 100 jersy?',
      'u ship 2 usa?',
      'need custom traksuit asap',
    ],
    keywords: ['hoddie', 'tshrt', 'jersy', 'traksuit', 'moq', 'wat', 'mch'],
    approvedResponseEnglish:
      'Yes, we manufacture custom hoodies, t-shirts, jerseys, and tracksuits in Sialkot, Pakistan and ship to the USA and worldwide. Tell us which item and quantity you need, and we will help you right away.',
    responseUrdu:
      'جی ہاں، ہم سیالکوٹ، پاکستان میں کسٹم ہوڈیز، ٹی شرٹس، جرسیز اور ٹریک سوٹس تیار کرتے ہیں اور امریکہ سمیت دنیا بھر میں شپ کرتے ہیں۔ براہِ کرم اپنی مطلوبہ پروڈکٹ اور مقدار بتائیں۔',
    customerInputUrduHint: 'گاہک نے مختصر یا غیر رسمی انگریزی/اسپیلنگ کی غلطیوں کے ساتھ پروڈکٹ یا قیمت کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0039',
    category: 'brand_startup_discovery',
    customerEnglish: 'I am starting a new clothing brand, can you help a startup?',
    alternatives: [
      'We are a new streetwear startup looking for a manufacturer',
      'I have never manufactured clothes before, how do we start?',
      'Can you guide a new apparel brand owner?',
    ],
    keywords: ['startup', 'new', 'brand', 'streetwear', 'start', 'guide'],
    approvedResponseEnglish:
      'Congratulations on launching your brand! We work with both emerging clothing brands and established buyers. Start by telling us your first 1 or 2 garment styles, your logo/branding idea, and your destination country, and we will guide you step by step.',
    responseUrdu:
      'اپنا نیا برانڈ شروع کرنے پر مبارکباد! ہم نئے اور تجربہ کار دونوں برانڈز کے ساتھ کام کرتے ہیں۔ پہلے اپنی مطلوبہ 1 یا 2 پروڈکٹس، لوگو آئیڈیا اور ملک بتائیں تاکہ ہم مرحلہ وار رہنمائی کر سکیں۔',
    customerInputUrduHint: 'گاہک نیا کلاتھنگ برانڈ یا اسٹارٹ اپ شروع کرنے کے لیے رہنمائی چاہتا ہے۔',
  },
  {
    id: 'WL-0040',
    category: 'ecommerce_events_misc',
    customerEnglish: 'We need custom shirts and merchandise for a corporate event or ecommerce store',
    alternatives: [
      'Can you supply merchandise for an online Shopify store?',
      'We need event uniforms and promotional t-shirts',
      'Do you make charity run or tournament merch?',
    ],
    keywords: ['event', 'merchandise', 'ecommerce', 'shopify', 'store', 'promotional', 'tournament', 'online'],
    approvedResponseEnglish:
      'Yes, we manufacture custom apparel and team merchandise for events, tournaments, and e-commerce stores. Share the products, quantities, logo artwork, and your event timeline so our team can confirm production options and pricing.',
    responseUrdu:
      'جی ہاں، ہم ایونٹس، ٹورنامنٹس اور ای کامرس اسٹورز کے لیے کسٹم ملبوسات اور مرچنڈائز تیار کرتے ہیں۔ براہِ کرم پروڈکٹس، مقدار، لوگو اور ٹائم لائن شیئر کریں۔',
    customerInputUrduHint: 'گاہک ایونٹ، ٹورنامنٹ یا آن لائن اسٹور کے لیے کسٹم ملبوسات بنوانے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0041',
    category: 'human_handoff',
    customerEnglish: 'Can I speak directly with the owner or a sales manager?',
    alternatives: [
      'Please connect me to a human representative',
      'I want to talk to the factory owner directly',
      'Can the manager call or WhatsApp me?',
    ],
    keywords: ['human', 'owner', 'manager', 'speak', 'direct', 'representative', 'call'],
    approvedResponseEnglish:
      'Certainly. Please share your name, email or WhatsApp contact, and a brief note on what you are looking to order, and I will pass your request directly to our business owner and sales team for personal follow-up.',
    responseUrdu:
      'جی ضرور۔ براہِ کرم اپنا نام، ای میل یا واٹس ایپ نمبر اور اپنی ضرورت کی مختصر تفصیل بتا دیں تاکہ میں آپ کی درخواست براہِ راست اونر اور سیلز ٹیم تک پہنچا دوں۔',
    customerInputUrduHint: 'گاہک براہِ راست اونر یا سیلز مینیجر سے بات کرنا چاہتا ہے۔',
  },
  ...REGIONAL_EXPANSION_ENTRIES,
  ...EXPANDED_LIBRARY_ENTRIES,
];

export function getLibraryArchitectureMeta(
  activeEntries: SalesLibraryEntry[] = STARTER_SALES_LIBRARY
): LibraryArchitectureMeta {
  const totalAlternativePhrases = activeEntries.reduce(
    (sum, entry) => sum + 1 + entry.alternatives.length + (entry.asrVariations?.length ?? 0),
    0
  );
  const categories = new Set(activeEntries.map((entry) => entry.category));
  return {
    targetCapacity: Math.max(50000, activeEntries.length),
    loadedStarterEntries: activeEntries.length,
    totalAlternativePhrases,
    categoriesCount: categories.size,
  };
}
