import type { SalesLibraryEntry } from '../types.ts';

/**
 * Curated high-signal regional (USA, UK, Canada, Europe) & speech-recognition
 * expansion entries (WL-0042 to WL-0111) appended to STARTER_SALES_LIBRARY.
 * Preserves WL-0001..WL-0041 untouched while keeping total bundle size & RAM
 * tiny for fast Android mobile offline performance.
 */
export const REGIONAL_EXPANSION_ENTRIES: SalesLibraryEntry[] = [
  {
    id: 'WL-0042',
    category: 'greeting',
    customerEnglish: 'Hi, I am calling from the United States about custom sportswear',
    alternatives: [
      'Hey, calling from the US about team uniforms',
      'Hello from America, are you open right now?',
      'Good morning from New York, looking for apparel manufacturing',
      'Hi from California, do you take US orders?',
    ],
    keywords: ['usa', 'us', 'america', 'calling', 'united states', 'new york', 'california'],
    approvedResponseEnglish:
      'Hello and welcome to W Lord Market in Sialkot, Pakistan! We work regularly with buyers across the United States. What sportswear or custom clothing items are you looking to have made?',
    responseUrdu:
      'خوش آمدید! ہم سیالکوٹ، پاکستان میں W Lord Market سے امریکہ کے خریداروں کے ساتھ باقاعدگی سے کام کرتے ہیں۔ آپ کو کون سے اسپورٹس ویئر یا کسٹم ملبوسات درکار ہیں؟',
    customerInputUrduHint: 'امریکہ سے گاہک نے کال/پیغام کر کے کسٹم اسپورٹس ویئر کے بارے میں بات شروع کی۔',
  },
  {
    id: 'WL-0043',
    category: 'greeting',
    customerEnglish: 'Hello, I am reaching out from the UK about team kits',
    alternatives: [
      'Hi from London, looking for football kit suppliers',
      'Cheers, calling from England about custom hoodies',
      'Afternoon from Manchester, can we discuss an apparel order?',
    ],
    keywords: ['uk', 'england', 'london', 'manchester', 'britain', 'kits', 'cheers'],
    approvedResponseEnglish:
      'Hello and thanks for contacting W Lord Market! We regularly supply sports clubs and brands across the UK. What kits or garments are you planning to order?',
    responseUrdu:
      'ہیلو اور W Lord Market سے رابطہ کرنے کا شکریہ! ہم برطانیہ بھر کے اسپورٹس کلبز اور برانڈز کو باقاعدگی سے سپلائی کرتے ہیں۔ آپ کون سی کٹس یا ملبوسات بنوانے کا سوچ رہے ہیں؟',
    customerInputUrduHint: 'برطانیہ (UK) سے گاہک نے ٹیم کٹس یا ملبوسات کے لیے رابطہ کیا۔',
  },
  {
    id: 'WL-0044',
    category: 'international_buyers_regions',
    customerEnglish: 'We are a sports club in Canada looking for custom uniforms',
    alternatives: [
      'Do you ship custom jerseys to Toronto or Vancouver?',
      'Can a Canadian hockey or basketball league order from Sialkot?',
      'Looking for an apparel supplier that delivers to Canada',
    ],
    keywords: ['canada', 'canadian', 'toronto', 'vancouver', 'hockey', 'basketball', 'league'],
    approvedResponseEnglish:
      'Yes, we supply custom jerseys, hoodies, jackets, and team uniforms to clubs and leagues across Canada. Tell us which sport or garment style and how many sets you need so we can help.',
    responseUrdu:
      'جی ہاں، ہم کینیڈا بھر کے کلبز اور لیگز کو کسٹم جرسیز، ہوڈیز، جیکٹس اور ٹیم یونیفارمز سپلائی کرتے ہیں۔ براہِ کرم اپنی مطلوبہ پروڈکٹ اور سیٹس کی تعداد بتائیں۔',
    customerInputUrduHint: 'کینیڈا کے اسپورٹس کلب یا خریدار نے کسٹم یونیفارمز اور شپنگ کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0045',
    category: 'international_buyers_regions',
    customerEnglish: 'Do you export sportswear to Germany, France, Netherlands, and Spain?',
    alternatives: [
      'Can you deliver bulk hoodies to Europe?',
      'Looking for a custom clothing manufacturer for the EU market',
      'We are a brand in Germany, can we order from you?',
    ],
    keywords: ['europe', 'eu', 'germany', 'france', 'netherlands', 'spain', 'italy', 'export'],
    approvedResponseEnglish:
      'Yes, we export custom sportswear, team kits, and streetwear to Germany, France, the Netherlands, Spain, and across Europe. Share which garments, quantity, and EU country you need delivery to.',
    responseUrdu:
      'جی ہاں، ہم جرمنی، فرانس، نیدرلینڈز، اسپین اور پورے یورپ میں کسٹم اسپورٹس ویئر، ٹیم کٹس اور اسٹریٹ ویئر ایکسپورٹ کرتے ہیں۔ براہِ کرم اپنی پروڈکٹ، مقدار اور ملک بتائیں۔',
    customerInputUrduHint: 'یورپی یونین (جرمنی، فرانس، نیدرلینڈز، اسپین) کے خریدار نے ایکسپورٹ اور آرڈر کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0046',
    category: 'informal_short_typos',
    customerEnglish: 'Do you accept pay near for payment?',
    alternatives: [
      'Can we pay through pioneer or pay on ear?',
      'Do you take payoneer invoice?',
      'How does payoner billing work for US buyers?',
    ],
    keywords: ['payoneer', 'pay', 'pioneer', 'payoner', 'invoice', 'payment'],
    approvedResponseEnglish:
      'Yes, our intended international payment method is Payoneer. Once your quote and shipping details are confirmed, our owner shares official Payoneer payment instructions directly with you.',
    responseUrdu:
      'جی ہاں، بین الاقوامی ادائیگی کے لیے ہمارا مجوزہ طریقہ Payoneer ہے۔ کوٹیشن اور شپنگ کی تصدیق کے بعد ہمارے اونر خود آپ کو Payoneer کی تصدیق شدہ ہدایات فراہم کریں گے۔',
    customerInputUrduHint: 'گاہک نے آواز کی شناخت کی معمولی غلطی (Payoneer) کے ساتھ ادائیگی کے طریقے کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0047',
    category: 'informal_short_typos',
    customerEnglish: 'Can you make custom who dies and tea shirts?',
    alternatives: [
      'We need blank hoddies and tshrts',
      'Can you manufacture fleece hoodies and tee shirts?',
      'Looking for Sialkot seal coat hoodie supplier',
    ],
    keywords: ['hoodie', 'tshirt', 'fleece', 'sialkot', 'custom', 'blank'],
    approvedResponseEnglish:
      'Yes, we manufacture custom hoodies and T-shirts right here in Sialkot, Pakistan—with custom fabrics, colors, printing, embroidery, and your brand labels. What quantity and style are you looking for?',
    responseUrdu:
      'جی ہاں، ہم سیالکوٹ، پاکستان میں کسٹم ہوڈیز اور ٹی شرٹس تیار کرتے ہیں جن میں کسٹم فیبرک، رنگ، پرنٹنگ، ایمبرائیڈری اور آپ کے برانڈ کے لیبل شامل ہوتے ہیں۔',
    customerInputUrduHint: 'گاہک نے ہوڈیز اور ٹی شرٹس (اسپیچ ٹو ٹیکسٹ کی عام غلطیوں سمیت) کی تیاری کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0048',
    category: 'informal_short_typos',
    customerEnglish: 'What is your m o q and minimum order quantity?',
    alternatives: [
      'Whats your min order qty?',
      'How low can you go on minimum pieces?',
      'Is there a minimum per size or per color?',
    ],
    keywords: ['moq', 'minimum', 'qty', 'quantity', 'pieces', 'size', 'color'],
    approvedResponseEnglish:
      'Minimum order quantity depends on the garment style and whether it uses sublimation, screen printing, or embroidery. Share the product and rough piece count you need, and I will confirm the exact MOQ with our owner.',
    responseUrdu:
      'کم از کم آرڈر کی مقدار (MOQ) پروڈکٹ اور کسٹمائزیشن کے طریقے پر منحصر ہوتی ہے۔ براہِ کرم پروڈکٹ اور اندازاً مقدار بتائیں تاکہ اونر سے درست تعداد کنفرم کی جا سکے۔',
    customerInputUrduHint: 'گاہک کم از کم آرڈر کی مقدار (MOQ) یا فی سائز/رنگ کی کم از کم حد کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0049',
    category: 'football_jerseys_kits',
    customerEnglish: 'Can you supply youth and adult soccer kits for our academy?',
    alternatives: [
      'We run a youth football academy and need full uniform kits',
      'Can we mix kids sizes and men sizes in one soccer jersey order?',
      'Looking for sublimated football shirts shorts and socks style kits',
    ],
    keywords: ['youth', 'adult', 'kids', 'academy', 'soccer', 'football', 'kit', 'uniform'],
    approvedResponseEnglish:
      'Yes, we manufacture custom soccer and football uniforms across both youth and adult size ranges for academies and clubs, with full sublimation, club crests, and player names and numbers. How many total sets does your academy need?',
    responseUrdu:
      'جی ہاں، ہم اکیڈمیز اور کلبز کے لیے یوتھ اور ایڈلٹ دونوں سائزز میں کسٹم فٹ بال/ساکر یونیفارمز مکمل سبلیمیشن، کلب بیج اور کھلاڑیوں کے نام و نمبرز کے ساتھ تیار کرتے ہیں۔',
    customerInputUrduHint: 'فٹ بال اکیڈمی کے گاہک نے یوتھ اور ایڈلٹ سائز ساکر کٹس کے بارے میں پوچھا۔',
  },
  {
    id: 'WL-0050',
    category: 'basketball_team_kits',
    customerEnglish: 'We need reversible custom basketball jerseys and mesh shorts',
    alternatives: [
      'Can you make AAU basketball uniforms with team logo?',
      'Looking for sublimated basketball kits for a local league',
      'Do you make sleeveless shooting shirts and basketball uniforms?',
    ],
    keywords: ['basketball', 'reversible', 'mesh', 'shorts', 'aau', 'league', 'jersey'],
    approvedResponseEnglish:
      'Yes, we make custom basketball jerseys and mesh shorts—including reversible styles, custom logos, and player numbers—for clubs and leagues. Let us know how many uniforms you need and where they will ship.',
    responseUrdu:
      'جی ہاں، ہم کلبز اور لیگز کے لیے کسٹم باسکٹ بال جرسیز اور میش شارٹس (بشمول ریورسبل اسٹائل، لوگو اور نمبرز) تیار کرتے ہیں۔ براہِ کرم تعداد اور ملک بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم یا ریورسبل باسکٹ بال یونیفارمز اور شارٹس کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0051',
    category: 'hoodies_jackets',
    customerEnglish: 'Do you manufacture heavyweight cotton fleece hoodies for streetwear brands?',
    alternatives: [
      'Can you make drop shoulder boxy hoodies with puff print?',
      'Looking for thick fleece pullover hoodies with custom woven labels',
      'Do you produce french terry hoodies and matching sweatpants?',
    ],
    keywords: ['heavyweight', 'fleece', 'cotton', 'french', 'terry', 'streetwear', 'boxy', 'hoodie'],
    approvedResponseEnglish:
      'Yes, we produce custom fleece and french terry hoodies—including pullover, zip-up, and oversized streetwear cuts—with puff print, screen printing, embroidery, and custom woven labels. Share your preferred style and quantity so our team can confirm fabric specs and pricing.',
    responseUrdu:
      'جی ہاں، ہم کسٹم فلیس اور فرینچ ٹیری ہوڈیز (بشمول پل اوور، زپ اپ اور اوور سائزڈ کٹس) پف پرنٹ، اسکرین پرنٹنگ، ایمبرائیڈری اور کسٹم لیبلز کے ساتھ تیار کرتے ہیں۔',
    customerInputUrduHint: 'اسٹریٹ ویئر برانڈ کا گاہک ہیوی ویٹ فلیس یا فرینچ ٹیری ہوڈیز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0052',
    category: 'tshirts',
    customerEnglish: 'Can you make dry fit athletic t-shirts for running or gym training?',
    alternatives: [
      'Do you manufacture moisture wicking polyester sport tees?',
      'Looking for custom gym shirts with our fitness studio logo',
      'Can you print athletic t-shirts in full sublimation or DTF?',
    ],
    keywords: ['dry', 'fit', 'athletic', 'gym', 'running', 'polyester', 'tshirt', 'training'],
    approvedResponseEnglish:
      'Yes, we manufacture custom athletic polyester and cotton-blend T-shirts for gyms, fitness studios, and running clubs with sublimation, screen printing, or DTF logos. How many shirts are you looking to order?',
    responseUrdu:
      'جی ہاں، ہم جم، فٹنس اسٹوڈیوز اور رننگ کلبز کے لیے کسٹم ایتھلیٹک پولی یسٹر اور کاٹن بلینڈ ٹی شرٹس سبلیمیشن، اسکرین پرنٹنگ یا DTF لوگو کے ساتھ تیار کرتے ہیں۔',
    customerInputUrduHint: 'گاہک جم یا رننگ کے لیے ڈرائی فٹ/پولی یسٹر ایتھلیٹک ٹی شرٹس بنوانا چاہتا ہے۔',
  },
  {
    id: 'WL-0053',
    category: 'tshirts',
    customerEnglish: 'We need embroidered polo shirts for corporate staff uniforms',
    alternatives: [
      'Can you make custom pique cotton polo shirts with left chest embroidery?',
      'Looking for branded work polos for company employees',
      'Do you manufacture golf or event polo shirts?',
    ],
    keywords: ['polo', 'pique', 'corporate', 'staff', 'employee', 'embroidery', 'golf', 'uniform'],
    approvedResponseEnglish:
      'Yes, we manufacture custom polo shirts—including pique styles with embroidered chest logos and custom collar or sleeve details—for businesses, staff uniforms, and events. Share your quantity and logo setup to get started.',
    responseUrdu:
      'جی ہاں، ہم کمپنیز، اسٹاف یونیفارمز اور ایونٹس کے لیے کسٹم پولو شرٹس سینے پر ایمبرائیڈری لوگو اور کسٹم کالر کے ساتھ تیار کرتے ہیں۔',
    customerInputUrduHint: 'کارپوریٹ یا ایونٹ اسٹاف کے لیے ایمبرائیڈری والی پولو شرٹس کی انکوائری۔',
  },
  {
    id: 'WL-0054',
    category: 'jackets_winter_outerwear',
    customerEnglish: 'Can you manufacture custom varsity letterman jackets with chenille patches?',
    alternatives: [
      'Looking for custom school or team varsity jackets',
      'Do you make fleece or wool sleeve style varsity jackets?',
      'Can you put our mascot embroidery and initials on varsity jackets?',
    ],
    keywords: ['varsity', 'letterman', 'chenille', 'patch', 'jacket', 'school', 'mascot'],
    approvedResponseEnglish:
      'Yes, we manufacture custom varsity and warm-up jackets in Sialkot with custom patches, embroidery, snaps or zippers, and team branding. Share your design idea, quantity, and destination country so our production team can confirm specifications.',
    responseUrdu:
      'جی ہاں، ہم سیالکوٹ میں کسٹم وارسٹی اور وارم اپ جیکٹس کسٹم پیچز، ایمبرائیڈری اور ٹیم برانڈنگ کے ساتھ تیار کرتے ہیں۔ براہِ کرم ڈیزائن، مقدار اور ملک بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم وارسٹی/لیٹر مین جیکٹس اور پیچز کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0055',
    category: 'jackets_winter_outerwear',
    customerEnglish: 'Do you produce custom leather jackets for motorcycle or fashion brands?',
    alternatives: [
      'Can you manufacture genuine or custom biker leather jackets?',
      'Looking for a Sialkot leather jacket OEM manufacturer',
      'Do you add custom YKK zippers and inner lining to leather jackets?',
    ],
    keywords: ['leather', 'jacket', 'biker', 'motorcycle', 'fashion', 'zipper', 'oem'],
    approvedResponseEnglish:
      'Yes, we manufacture custom leather jackets tailored to your brand specs, sizing, hardware, and private labeling. Share your jacket design, approximate quantity, and country so our owner can confirm verified details.',
    responseUrdu:
      'جی ہاں، ہم آپ کے برانڈ کے ڈیزائن، سائزنگ، زپ ہارڈویئر اور پرائیویٹ لیبلنگ کے مطابق کسٹم لیدر جیکٹس تیار کرتے ہیں۔ براہِ کرم تفصیلات شیئر کریں۔',
    customerInputUrduHint: 'گاہک کسٹم لیدر جیکٹس کی مینوفیکچرنگ کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0056',
    category: 'tracksuits_sportswear',
    customerEnglish: 'Can we order custom windbreaker jackets and matching tracksuit pants?',
    alternatives: [
      'Looking for woven shell warm up tracksuits for our soccer squad',
      'Do you make zippered pocket training tracksuits with club badge?',
      'Need custom poly fleece or tricot tracksuits',
    ],
    keywords: ['windbreaker', 'tracksuit', 'pants', 'warm up', 'zippered', 'pocket', 'tricot'],
    approvedResponseEnglish:
      'Yes, we manufacture full custom tracksuits and windbreaker sets with zippered pockets, custom piping, woven or embroidered club crests, and matching pants. Let us know your colors and estimated quantity.',
    responseUrdu:
      'جی ہاں، ہم زپ پاکٹس، پائپنگ، کلب بیج اور میچنگ پینٹس کے ساتھ مکمل کسٹم ٹریک سوٹس اور ونڈ بریکر سیٹس تیار کرتے ہیں۔ براہِ کرم رنگ اور مقدار بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم ونڈ بریکر اور ٹریک سوٹ سیٹس کی تیاری کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0057',
    category: 'shorts_joggers_pants',
    customerEnglish: 'Do you make custom fight shorts, gym shorts, or fleece sweatpants?',
    alternatives: [
      'Looking for custom athletic shorts with side pockets',
      'Can you manufacture heavyweight cotton joggers with puff print logo?',
      'Need training shorts for our fitness club',
    ],
    keywords: ['shorts', 'joggers', 'sweatpants', 'gym', 'training', 'pockets', 'fleece'],
    approvedResponseEnglish:
      'Yes, we manufacture custom gym shorts, athletic training shorts, fleece joggers, and sweatpants with custom pockets, drawstrings, and your logo. Share the style and quantity you are planning.',
    responseUrdu:
      'جی ہاں، ہم کسٹم جم شارٹس، ٹریننگ شارٹس، فلیس جاگرز اور سویٹ پینٹس پاکٹس، ڈوری اور لوگو کے ساتھ تیار کرتے ہیں۔ براہِ کرم اسٹائل اور مقدار بتائیں۔',
    customerInputUrduHint: 'گاہک کسٹم جم شارٹس یا فلیس جاگرز/سویٹ پینٹس بنوانا چاہتا ہے۔',
  },
  {
    id: 'WL-0058',
    category: 'manufacturing_printing_embroidery',
    customerEnglish: 'What is the difference between sublimation, screen printing, and DTF?',
    alternatives: [
      'Which printing method lasts longest on sportswear jerseys?',
      'Should I choose embroidery or screen print for hoodies?',
      'Does sublimation peel or fade after washing?',
    ],
    keywords: ['sublimation', 'screen', 'dtf', 'embroidery', 'peel', 'fade', 'wash', 'method'],
    approvedResponseEnglish:
      'Sublimation infuses ink directly into polyester athletic fabrics so full-body patterns stay lightweight and vibrant, while screen printing and embroidery are popular on cotton and fleece hoodies or T-shirts. Share your garment and logo design, and our team can confirm the best option for your order.',
    responseUrdu:
      'سبلیمیشن پولی یسٹر اسپورٹس ویئر میں مکمل رنگوں کے لیے بہترین ہے، جبکہ کاٹن اور فلیس ہوڈیز یا ٹی شرٹس پر اسکرین پرنٹنگ اور ایمبرائیڈری زیادہ پسند کی جاتی ہے۔ اپنا ڈیزائن بتائیں تاکہ ہماری ٹیم بہترین طریقہ تجویز کر سکے۔',
    customerInputUrduHint: 'گاہک سبلیمیشن، اسکرین پرنٹنگ، DTF اور ایمبرائیڈری کے موازنے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0059',
    category: 'custom_designs_logos',
    customerEnglish: 'I only have a rough sketch or PNG logo, can you make a vector mockup?',
    alternatives: [
      'We do not have a vector AI file yet, only a picture of our logo',
      'Can your designers create a jersey mockup before production?',
      'How should I send my artwork files?',
    ],
    keywords: ['sketch', 'png', 'vector', 'mockup', 'artwork', 'designer', 'file', 'ai'],
    approvedResponseEnglish:
      'Even if you only have a rough sketch or PNG image, our team can review it and assist with mockup preparation before production. Feel free to share your design details and contact info when ready.',
    responseUrdu:
      'اگر آپ کے پاس صرف اسکیچ یا PNG تصویر بھی ہے تو ہماری ٹیم پروڈکشن سے پہلے موک اپ تیار کرنے میں مدد کر سکتی ہے۔ جب آپ تیار ہوں تو تفصیلات شیئر کریں۔',
    customerInputUrduHint: 'گاہک پوچھ رہا ہے کہ اگر صرف اسکیچ یا PNG لوگو ہو تو کیا ٹیم موک اپ بنا سکتی ہے۔',
  },
  {
    id: 'WL-0060',
    category: 'custom_designs_logos',
    customerEnglish: 'Can you add custom woven neck labels, size tags, and branded polybags?',
    alternatives: [
      'Do you offer private label packaging for clothing brands?',
      'Can you remove generic tags and stitch our brand neck tag?',
      'Do you include custom hang tags and barcode stickers?',
    ],
    keywords: ['woven', 'neck', 'label', 'tag', 'polybag', 'packaging', 'private', 'brand'],
    approvedResponseEnglish:
      'Yes, we support private labeling including custom neck labels, size tags, hang tags, and branded packaging options depending on your order. Let us know which garments and packaging specs you need so our team can confirm.',
    responseUrdu:
      'جی ہاں، ہم کسٹم نیک لیبلز، سائز ٹیگز، ہینگ ٹیگز اور برانڈڈ پیکجنگ سمیت پرائیویٹ لیبلنگ کی سہولت فراہم کرتے ہیں۔ براہِ کرم اپنی ضرورت بتائیں۔',
    customerInputUrduHint: 'گاہک پرائیویٹ لیبل نیک ٹیگز، ہینگ ٹیگز اور برانڈڈ پیکجنگ کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0061',
    category: 'colors_sizes_fabrics',
    customerEnglish: 'Can we match exact Pantone colours for our brand?',
    alternatives: [
      'Do you offer custom dyed fabric colours?',
      'We need navy blue and gold matching our club colours',
      'What colours are available for custom hoodies and jerseys?',
    ],
    keywords: ['pantone', 'colour', 'colours', 'color', 'colors', 'dye', 'dyed', 'shade'],
    approvedResponseEnglish:
      'Yes, we produce garments across a wide range of colors and can check custom colorway or Pantone matching options based on your fabric and quantity. Share your color preferences and item so our production team can confirm.',
    responseUrdu:
      'جی ہاں، ہم مختلف رنگوں میں ملبوسات تیار کرتے ہیں اور فیبرک و مقدار کے مطابق کسٹم رنگوں یا پینٹون میچنگ کے آپشنز چیک کر سکتے ہیں۔',
    customerInputUrduHint: 'گاہک کسٹم رنگوں یا پینٹون کلر میچنگ کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0062',
    category: 'fabric_sizing',
    customerEnglish: 'Can you manufacture 2XL, 3XL, 4XL, or tall athletic sizes?',
    alternatives: [
      'Do you cover extended plus sizes up to 4XL or 5XL?',
      'We need tall length basketball uniforms and oversized tees',
      'Can we mix different sizes across one bulk order?',
    ],
    keywords: ['2xl', '3xl', '4xl', '5xl', 'xxl', 'xxxl', 'tall', 'plus', 'size', 'mix'],
    approvedResponseEnglish:
      'Yes, you can mix sizes across an order, and we handle youth, standard adult, oversized, and extended sizes. Share your exact size breakdown or chart so our production team can verify it.',
    responseUrdu:
      'جی ہاں، آپ ایک ہی آرڈر میں مختلف سائزز شامل کر سکتے ہیں اور ہم یوتھ، ایڈلٹ، اوور سائزڈ اور بڑے سائزز بھی تیار کرتے ہیں۔ براہِ کرم اپنا سائز چارٹ شیئر کریں۔',
    customerInputUrduHint: 'گاہک بڑے سائزز (2XL/3XL/4XL) یا ایک آرڈر میں مختلف سائزز شامل کرنے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0063',
    category: 'pricing_quotations_negotiation',
    customerEnglish: 'Does unit price go down if we order 200 or 500 pieces?',
    alternatives: [
      'Do you offer tiered bulk pricing breaks?',
      'Is 100 pieces cheaper per unit than 50 pieces?',
      'Can we negotiate a better rate for recurring monthly orders?',
    ],
    keywords: ['price', 'tier', 'tiered', 'cheaper', 'discount', 'bulk', 'negotiate', 'recurring'],
    approvedResponseEnglish:
      'Larger order quantities generally allow more favorable production economics, though exact unit pricing depends on the garment, fabric, and artwork. Share your target quantities, and our owner will prepare a verified tiered quote for you.',
    responseUrdu:
      'بڑی مقدار میں آرڈر کرنے پر عام طور پر پیداواری لاگت بہتر ہوتی ہے، تاہم حتمی یونٹ ریٹ پروڈکٹ، فیبرک اور ڈیزائن پر منحصر ہے۔ براہِ کرم مقدار بتائیں تاکہ اونر آپ کو تصدیق شدہ کوٹیشن دیں۔',
    customerInputUrduHint: 'گاہک بڑی مقدار (200 یا 500 پیسز) پر بلک ڈسکاؤنٹ یا ریٹ کم ہونے کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0064',
    category: 'pricing_quotations_negotiation',
    customerEnglish: 'Is shipping included in your quote or billed separately?',
    alternatives: [
      'Do you quote EXW, FOB, or door-to-door DDP shipping prices?',
      'Are printing and logo setup fees separate?',
      'Are there any hidden charges besides the unit price?',
    ],
    keywords: ['included', 'shipping', 'fob', 'exw', 'ddp', 'setup', 'fee', 'quote', 'hidden'],
    approvedResponseEnglish:
      'When our owner prepares your verified quote, they break down product pricing, any customization details, and shipping options clearly for your destination country so there are no surprises. Share your destination and order specs to get started.',
    responseUrdu:
      'جب ہمارے اونر آپ کا تصدیق شدہ کوٹیشن بناتے ہیں تو اس میں پروڈکٹ کی قیمت، کسٹمائزیشن اور شپنگ کی تفصیلات واضح طور پر شامل ہوتی ہیں۔',
    customerInputUrduHint: 'گاہک پوچھ رہا ہے کہ آیا کوٹیشن میں شپنگ یا سیٹ اپ چارجز شامل ہوتے ہیں یا الگ۔',
  },
  {
    id: 'WL-0065',
    category: 'shipping_tracking_customs',
    customerEnglish: 'Do you ship door to door via DHL, FedEx, or UPS with tracking?',
    alternatives: [
      'Which courier do you use to ship from Pakistan to USA or UK?',
      'Will I get a tracking number once my order ships?',
      'Do you handle air freight or sea cargo for larger wholesale boxes?',
    ],
    keywords: ['dhl', 'fedex', 'ups', 'courier', 'tracking', 'door', 'air', 'cargo', 'freight'],
    approvedResponseEnglish:
      'Yes, international shipments include tracking details once dispatched, and our owner confirms the exact courier or freight method (and charges) based on parcel weight and your destination country.',
    responseUrdu:
      'جی ہاں، بین الاقوامی شپمنٹس روانہ ہونے کے بعد ٹریکنگ نمبر فراہم کیا جاتا ہے، اور اونر آپ کے ملک اور وزن کے مطابق بہترین کوریئر یا کارگو طریقہ اور چارجز کنفرم کرتے ہیں۔',
    customerInputUrduHint: 'گاہک DHL/FedEx/UPS ڈور ٹو ڈور ڈلیوری اور ٹریکنگ نمبر کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0066',
    category: 'shipping_tracking_customs',
    customerEnglish: 'Who pays import duties or customs clearance fees in my country?',
    alternatives: [
      'How do US or UK customs taxes work on apparel imports?',
      'Will my parcel get stuck in European customs?',
      'Do you provide commercial invoice and packing list for customs?',
    ],
    keywords: ['customs', 'duty', 'duties', 'tax', 'vat', 'clearance', 'import', 'invoice'],
    approvedResponseEnglish:
      'Import duties or local customs rules depend on your destination country and shipment value. Our owner will confirm export documentation and shipping terms for your country when finalizing your quote.',
    responseUrdu:
      'امپورٹ ڈیوٹی اور کسٹمز کے قوانین آپ کے ملک اور پارسل کی مالیت پر منحصر ہوتے ہیں۔ کوٹیشن فائنل کرتے وقت ہمارے اونر شپنگ اور دستاویزات کی تفصیلات واضح کر دیں گے۔',
    customerInputUrduHint: 'گاہک اپنے ملک میں امپورٹ ڈیوٹی، VAT اور کسٹمز کلیئرنس کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0067',
    category: 'shipping_delivery',
    customerEnglish: 'We have a tournament deadline next month, can you handle rush orders?',
    alternatives: [
      'How fast can you deliver an urgent team uniform order?',
      'Do you offer express production for an upcoming event?',
      'We need jerseys quickly, is express shipping possible?',
    ],
    keywords: ['rush', 'urgent', 'fast', 'deadline', 'express', 'quick', 'tournament', 'quickly'],
    approvedResponseEnglish:
      'Timelines depend on the item, decoration, quantity, and current production queue. Share your exact product, quantity, destination country, and target date so our owner can confirm honestly whether that schedule is achievable.',
    responseUrdu:
      'تیاری کا وقت پروڈکٹ، ڈیزائن، مقدار اور موجودہ شیڈول پر منحصر ہوتا ہے۔ براہِ کرم اپنی مطلوبہ تاریخ، تعداد اور ملک بتائیں تاکہ اونر ایمانداری سے تصدیق کر سکیں۔',
    customerInputUrduHint: 'گاہک ٹورنامنٹ یا ایونٹ کی قریبی تاریخ کے لیے ارجنٹ یا ایکسپریس آرڈر کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0068',
    category: 'samples_design_approvals',
    customerEnglish: 'Will you send photos or videos of my sample before shipping bulk?',
    alternatives: [
      'Can I inspect a photo of the first printed jersey before full production?',
      'Do you send quality check pictures before dispatch?',
      'How do we approve logo placement and colors?',
    ],
    keywords: ['photo', 'photos', 'video', 'inspect', 'check', 'approval', 'placement', 'dispatch'],
    approvedResponseEnglish:
      'Yes, design mockups and production/sample photo confirmations can be arranged so you can review logo placement and details before bulk completion. Our owner will confirm the exact approval steps for your order.',
    responseUrdu:
      'جی ہاں، بلک پروڈکشن مکمل ہونے سے پہلے لوگو اور تفصیلات کی جانچ کے لیے ڈیزائن موک اپ اور تصاویر کی تصدیق کا انتظام کیا جا سکتا ہے۔',
    customerInputUrduHint: 'گاہک پوچھ رہا ہے کہ آیا بلک شپنگ سے پہلے سیمپل یا کوالٹی چیک کی تصاویر بھیجی جاتی ہیں۔',
  },
  {
    id: 'WL-0069',
    category: 'payment_payoneer_billing',
    customerEnglish: 'Do you require 100% upfront payment or a deposit to start production?',
    alternatives: [
      'What are your payment terms for custom bulk orders?',
      'Can I pay half deposit first and balance before shipping?',
      'How does payment timing work on Payoneer?',
    ],
    keywords: ['deposit', 'upfront', 'half', 'balance', 'terms', 'payoneer', 'payment'],
    approvedResponseEnglish:
      'Payment terms and deposit structure are confirmed directly by our business owner once your quote and order specifications are finalized, using Payoneer for international transactions.',
    responseUrdu:
      'ادائیگی کی شرائط اور ایڈوانس/بقیہ رقم کی تفصیل آپ کا کوٹیشن اور آرڈر فائنل ہونے کے بعد ہمارے اونر خود Payoneer کے ذریعے کنفرم کرتے ہیں۔',
    customerInputUrduHint: 'گاہک ایڈوانس ڈپازٹ یا مکمل پیشگی ادائیگی کی شرائط کے بارے میں پوچھ رہا ہے۔',
  },
  {
    id: 'WL-0070',
    category: 'trust_factory_verification',
    customerEnglish: 'Can I verify your website or see your company brands before ordering?',
    alternatives: [
      'What are all your company names in Sialkot?',
      'Is wlordmarket.com your official website?',
      'Are Salman Sports SKT and Arslan Sports part of the same group?',
    ],
    keywords: ['website', 'wlordmarket', 'salman', 'arslan', 'fkt', 'skt', 'official', 'verify'],
    approvedResponseEnglish:
      'Yes, our official website is wlordmarket.com, and we operate in Sialkot, Pakistan under W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT. If you need any additional verification before ordering, our owner will be glad to assist directly.',
    responseUrdu:
      'جی ہاں، ہماری آفیشل ویب سائٹ wlordmarket.com ہے اور ہم سیالکوٹ، پاکستان میں W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے نام سے کام کرتے ہیں۔',
    customerInputUrduHint: 'گاہک کمپنی کے برانڈز اور آفیشل ویب سائٹ wlordmarket.com کی تصدیق کر رہا ہے۔',
  },
  {
    id: 'WL-0071',
    category: 'trust_factory_verification',
    customerEnglish: 'Are you a real person or an AI assistant?',
    alternatives: [
      'Am I talking to a robot or a human?',
      'Is this an automated voice bot?',
      'Who is speaking on the line?',
    ],
    keywords: ['ai', 'bot', 'robot', 'human', 'real', 'person', 'automated', 'voice'],
    approvedResponseEnglish:
      "I'm the W LORD AI sales assistant for W Lord Market in Sialkot, Pakistan. I use an automated voice here to help answer your product, customization, and shipping questions and pass verified quote requests to our business owner. How can I help with your order?",
    responseUrdu:
      'میں سیالکوٹ، پاکستان میں W Lord Market کی W LORD AI سیلز اسسٹنٹ ہوں۔ میں خودکار آواز کے ذریعے آپ کے سوالات کے جوابات دینے اور آرڈر کی تفصیلات اونر تک پہنچانے میں مدد کرتی ہوں۔',
    customerInputUrduHint: 'گاہک نے پوچھا کہ آیا وہ AI اسسٹنٹ سے بات کر رہا ہے یا انسان سے۔',
  },
  {
    id: 'WL-0072',
    category: 'complaints_returns_support',
    customerEnglish: 'What if there is a sizing mistake or spelling error on our jerseys?',
    alternatives: [
      'My last shipment had a wrong player name or size',
      'Some pieces arrived stained or damaged in transit',
      'We received fewer hoodies than we ordered',
    ],
    keywords: ['mistake', 'wrong', 'error', 'stained', 'damaged', 'fewer', 'missing', 'shortage'],
    approvedResponseEnglish:
      "I'm very sorry if there is any mistake or shortage. Please share your order details and what happened, and I will escalate it immediately to our business owner and production team so we can review and fix it promptly.",
    responseUrdu:
      'اگر سائز، نام یا گنتی میں کوئی غلطی یا کمی آئی ہے تو ہمیں افسوس ہے۔ براہِ کرم آرڈر کی تفصیل بتائیں تاکہ میں فوری طور پر اونر اور پروڈکشن ٹیم تک پہنچا کر حل کروا سکوں۔',
    customerInputUrduHint: 'گاہک جرسی یا آرڈر میں سائز، نام کی غلطی یا سامان کی کمی کی شکایت کر رہا ہے۔',
  },
  {
    id: 'WL-0073',
    category: 'order_collection',
    customerEnglish: 'Please note my details and have the owner contact me on WhatsApp or email',
    alternatives: [
      'Take down my contact number so the owner can message me',
      'Can someone follow up with me by email with the quote?',
      'Here is how to reach me for the invoice',
    ],
    keywords: ['whatsapp', 'email', 'contact', 'number', 'follow up', 'owner', 'note'],
    approvedResponseEnglish:
      'Of course—please share your name, email address or WhatsApp number, product, quantity, and destination country, and I will log everything clearly for our owner to follow up with a verified quote.',
    responseUrdu:
      'جی ضرور — براہِ کرم اپنا نام، ای میل یا واٹس ایپ نمبر، پروڈکٹ، مقدار اور ملک بتا دیں تاکہ میں سب تفصیلات اونر کے فالو اپ کے لیے محفوظ کر لوں۔',
    customerInputUrduHint: 'گاہک چاہتا ہے کہ اس کی رابطہ کی تفصیلات نوٹ کی جائیں تاکہ اونر واٹس ایپ یا ای میل پر رابطہ کریں۔',
  },
  {
    id: 'WL-0074',
    category: 'customer_needs',
    customerEnglish: 'Can we start with a small test order before committing to a huge run?',
    alternatives: [
      'I want to test your quality with a small batch first',
      'Can we do a trial order for our brand launch?',
      'We only need 20 to 30 pieces for our first batch',
    ],
    keywords: ['trial', 'test', 'small', 'batch', 'first', 'launch', 'commit'],
    approvedResponseEnglish:
      'Many new clubs and brands start with a smaller trial batch first. Let us know which product and customization style you need, and I will confirm the exact minimum order quantity and options with our owner.',
    responseUrdu:
      'بہت سے نئے کلبز اور برانڈز پہلے چھوٹے ٹرائل بیچ سے آغاز کرتے ہیں۔ براہِ کرم اپنی پروڈکٹ اور ڈیزائن بتائیں تاکہ اونر سے کم از کم مقدار کی تصدیق کی جا سکے۔',
    customerInputUrduHint: 'گاہک بڑے آرڈر سے پہلے چھوٹے ٹرائل یا ٹیسٹ آرڈر سے آغاز کرنا چاہتا ہے۔',
  },
  {
    id: 'WL-0075',
    category: 'followup_closing_sales',
    customerEnglish: 'Okay, I will email my logo files and get back to you shortly',
    alternatives: [
      'Let me finalize the size list with my players first',
      'I need to check budget with my partner and call back',
      'Sounds good, we will reach out once artwork is ready',
    ],
    keywords: ['finalize', 'players', 'partner', 'artwork', 'shortly', 'ready', 'back'],
    approvedResponseEnglish:
      'Sounds great! Take your time getting your artwork or size list together, and reach back out anytime—we will be right here at W Lord Market to help you.',
    responseUrdu:
      'بہت اچھا! آپ آرام سے اپنا ڈیزائن یا سائز لسٹ تیار کر لیں، جب بھی تیار ہوں رابطہ کریں—W Lord Market میں ہم آپ کی مدد کے لیے حاضر ہیں۔',
    customerInputUrduHint: 'گاہک لوگو یا سائز لسٹ فائنل کر کے جلد واپس رابطہ کرنے کا کہہ رہا ہے۔',
  },
];
