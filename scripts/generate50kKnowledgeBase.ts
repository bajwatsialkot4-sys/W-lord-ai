import fs from 'node:fs';
import path from 'node:path';
import { STARTER_SALES_LIBRARY } from '../src/data/salesLibrary.ts';
import { SHARED_RESPONSE_TEMPLATES } from '../src/data/knowledgeTemplates.ts';
import type { SalesLibraryCategory } from '../src/types.ts';

export type CompactTuple = [
  idNum: number,
  catIdx: number,
  tplIdx: number,
  customerEnglish: string,
  alternative: string,
  keywordsCsv: string,
  urduHintIdx: number,
];

export interface KnowledgeBaseManifest {
  version: string;
  generatedAt: string;
  starterCount: number;
  chunkEntriesCount: number;
  totalEntries: number;
  totalPhrases: number;
  categories: SalesLibraryCategory[];
  templateIds: string[];
  urduHints: string[];
  chunks: Array<{ file: string; count: number; bytes: number }>;
}

interface CandidateDraft {
  category: SalesLibraryCategory;
  templateId: string;
  customerEnglish: string;
  alternative: string;
  keywords: string[];
  urduHint: string;
}

const TARGET_TOTAL_ENTRIES = 50000;
const CHUNK_COUNT = 10;

// Curated authentic building blocks for genuine apparel-support English inquiries
const PRODUCTS = [
  { name: 'custom hoodies', alt: 'pullover hoodies', kw: 'hoodie,fleece,custom', tpl: 'tpl_hoodie_orders', cat: 'hoodies_jackets' as SalesLibraryCategory, ur: 'ہوڈیز' },
  { name: 'zip-up hoodies', alt: 'full zip fleece hoodies', kw: 'hoodie,zip,fleece', tpl: 'tpl_hoodie_orders', cat: 'hoodies_jackets' as SalesLibraryCategory, ur: 'زپ اپ ہوڈیز' },
  { name: 'heavyweight fleece hoodies', alt: 'oversized cotton hoodies', kw: 'hoodie,heavyweight,fleece', tpl: 'tpl_hoodie_orders', cat: 'hoodies_jackets' as SalesLibraryCategory, ur: 'ہیوی فلیس ہوڈیز' },
  { name: 'custom T-shirts', alt: 'graphic tees', kw: 'tshirt,tee,custom', tpl: 'tpl_tshirt_orders', cat: 'tshirts' as SalesLibraryCategory, ur: 'ٹی شرٹس' },
  { name: 'oversized streetwear T-shirts', alt: 'boxy fit cotton tees', kw: 'tshirt,oversized,cotton', tpl: 'tpl_tshirt_orders', cat: 'tshirts' as SalesLibraryCategory, ur: 'اوور سائزڈ ٹی شرٹس' },
  { name: 'dry-fit athletic T-shirts', alt: 'performance training tees', kw: 'tshirt,sportswear,dryfit', tpl: 'tpl_tshirt_orders', cat: 'tshirts' as SalesLibraryCategory, ur: 'ایتھلیٹک ٹی شرٹس' },
  { name: 'custom polo shirts', alt: 'collared team polos', kw: 'polo,collar,shirt', tpl: 'tpl_polo_orders', cat: 'polo_shirts' as SalesLibraryCategory, ur: 'پولو شرٹس' },
  { name: 'pique cotton polo shirts', alt: 'staff uniform polos', kw: 'polo,pique,cotton', tpl: 'tpl_polo_orders', cat: 'polo_shirts' as SalesLibraryCategory, ur: 'پیکی پولو شرٹس' },
  { name: 'crewneck sweatshirts', alt: 'fleece crewnecks', kw: 'sweatshirt,crewneck,fleece', tpl: 'tpl_sweatshirt_orders', cat: 'sweatshirts' as SalesLibraryCategory, ur: 'سویٹ شرٹس' },
  { name: 'french terry sweatshirts', alt: 'pullover jumpers', kw: 'sweatshirt,terry,pullover', tpl: 'tpl_sweatshirt_orders', cat: 'sweatshirts' as SalesLibraryCategory, ur: 'فرینچ ٹیری سویٹ شرٹس' },
  { name: 'varsity jackets', alt: 'custom letterman jackets', kw: 'jacket,varsity,custom', tpl: 'tpl_jacket_orders', cat: 'jackets_winter_outerwear' as SalesLibraryCategory, ur: 'وارسٹی جیکٹس' },
  { name: 'windbreaker jackets', alt: 'water-resistant coach jackets', kw: 'jacket,windbreaker,outerwear', tpl: 'tpl_jacket_orders', cat: 'jackets_winter_outerwear' as SalesLibraryCategory, ur: 'ونڈ بریکر جیکٹس' },
  { name: 'team warm-up jackets', alt: 'puffer winter jackets', kw: 'jacket,warmup,winter', tpl: 'tpl_jacket_orders', cat: 'jackets_winter_outerwear' as SalesLibraryCategory, ur: 'وارم اپ جیکٹس' },
  { name: 'leather jackets', alt: 'custom biker leather jackets', kw: 'leather,jacket,custom', tpl: 'tpl_leather_jacket', cat: 'leather_jackets' as SalesLibraryCategory, ur: 'لیدر جیکٹس' },
  { name: 'motorbike leather jackets', alt: 'varsity leather-sleeve jackets', kw: 'leather,jacket,motorbike', tpl: 'tpl_leather_jacket', cat: 'leather_jackets' as SalesLibraryCategory, ur: 'موٹربائیک لیدر جیکٹس' },
  { name: 'custom tracksuits', alt: 'full-zip training tracksuits', kw: 'tracksuit,training,zip', tpl: 'tpl_tracksuit_orders', cat: 'tracksuits_sportswear' as SalesLibraryCategory, ur: 'ٹریک سوٹس' },
  { name: 'club travel tracksuits', alt: 'matching sweatsuits', kw: 'tracksuit,travel,club', tpl: 'tpl_tracksuit_orders', cat: 'tracksuits_sportswear' as SalesLibraryCategory, ur: 'کلب ٹریک سوٹس' },
  { name: 'fleece joggers', alt: 'tapered sweatpants', kw: 'jogger,sweatpant,fleece', tpl: 'tpl_jogger_short_orders', cat: 'shorts_joggers_pants' as SalesLibraryCategory, ur: 'فلیس جاگرز' },
  { name: 'mesh basketball shorts', alt: 'athletic training shorts', kw: 'short,mesh,athletic', tpl: 'tpl_jogger_short_orders', cat: 'shorts_joggers_pants' as SalesLibraryCategory, ur: 'اسپورٹس شارٹس' },
  { name: 'football kits', alt: 'sublimated soccer jerseys and shorts', kw: 'football,soccer,jersey,kit', tpl: 'tpl_football_kits', cat: 'football_jerseys_kits' as SalesLibraryCategory, ur: 'فٹ بال کٹس' },
  { name: 'soccer team uniforms', alt: 'goalkeeper football kits', kw: 'soccer,football,uniform,team', tpl: 'tpl_football_kits', cat: 'football_jerseys_kits' as SalesLibraryCategory, ur: 'ساکر ٹیم یونیفارمز' },
  { name: 'basketball uniforms', alt: 'reversible basketball jerseys', kw: 'basketball,jersey,uniform', tpl: 'tpl_basketball_kits', cat: 'basketball_team_kits' as SalesLibraryCategory, ur: 'باسکٹ بال یونیفارمز' },
  { name: 'baseball and hockey jerseys', alt: 'custom league jerseys', kw: 'baseball,hockey,jersey,team', tpl: 'tpl_basketball_kits', cat: 'basketball_team_kits' as SalesLibraryCategory, ur: 'بیس بال اور ہاکی جرسیز' },
  { name: 'custom team uniforms', alt: 'school and academy sports kits', kw: 'team,uniform,sportswear', tpl: 'tpl_team_uniforms', cat: 'team_uniforms' as SalesLibraryCategory, ur: 'کسٹم ٹیم یونیفارمز' },
  { name: 'custom embroidered caps', alt: 'branded hats and beanies', kw: 'cap,hat,accessory,embroidery', tpl: 'tpl_caps_accessories', cat: 'caps_accessories' as SalesLibraryCategory, ur: 'کسٹم کیپس' },
  { name: 'custom athletic socks and kit bags', alt: 'sportswear team accessories', kw: 'sock,bag,accessory,team', tpl: 'tpl_caps_accessories', cat: 'caps_accessories' as SalesLibraryCategory, ur: 'جرابیں اور کٹ بیگز' },
];

const QUANTITIES = ['15', '20', '25', '30', '40', '50', '60', '75', '100', '120', '150', '200', '250', '300', '500', '1000'];

const BUYER_PROFILES = [
  { role: 'clothing brand', kw: 'brand', ur: 'کلاتھنگ برانڈ' },
  { role: 'streetwear label', kw: 'streetwear,brand', ur: 'اسٹریٹ ویئر برانڈ' },
  { role: 'local sports club', kw: 'club,team', ur: 'اسپورٹس کلب' },
  { role: 'high school athletic team', kw: 'school,team', ur: 'اسکول ٹیم' },
  { role: 'youth sports academy', kw: 'academy,youth', ur: 'اسپورٹس اکیڈمی' },
  { role: 'online Shopify store', kw: 'ecommerce,shopify,store', ur: 'آن لائن اسٹور' },
  { role: 'retail sportswear shop', kw: 'retail,wholesale,store', ur: 'ریٹیل شاپ' },
  { role: 'fitness gym merch line', kw: 'gym,fitness,merch', ur: 'فٹنس جم' },
  { role: 'corporate staff event', kw: 'corporate,event,staff', ur: 'کارپوریٹ ایونٹ' },
  { role: 'university intramural league', kw: 'league,university,team', ur: 'یونیورسٹی لیگ' },
  { role: 'weekend tournament squad', kw: 'tournament,team', ur: 'ٹورنامنٹ اسکواڈ' },
  { role: 'wholesale distributor', kw: 'wholesale,distributor,b2b', ur: 'ہول سیل ڈسٹری بیوٹر' },
];

const REGIONS = [
  { place: 'the USA', kw: 'usa,shipping', cat: 'usa_orders' as SalesLibraryCategory, tpl: 'tpl_usa_orders', ur: 'امریکہ (USA)' },
  { place: 'New York', kw: 'usa,newyork,shipping', cat: 'usa_orders' as SalesLibraryCategory, tpl: 'tpl_usa_orders', ur: 'نیویارک، امریکہ' },
  { place: 'Texas', kw: 'usa,texas,shipping', cat: 'usa_orders' as SalesLibraryCategory, tpl: 'tpl_usa_orders', ur: 'ٹیکساس، امریکہ' },
  { place: 'California', kw: 'usa,california,shipping', cat: 'usa_orders' as SalesLibraryCategory, tpl: 'tpl_usa_orders', ur: 'کیلیفورنیا، امریکہ' },
  { place: 'Florida', kw: 'usa,florida,shipping', cat: 'usa_orders' as SalesLibraryCategory, tpl: 'tpl_usa_orders', ur: 'فلوریڈا، امریکہ' },
  { place: 'the UK', kw: 'uk,shipping', cat: 'uk_orders' as SalesLibraryCategory, tpl: 'tpl_uk_orders', ur: 'برطانیہ (UK)' },
  { place: 'London', kw: 'uk,london,shipping', cat: 'uk_orders' as SalesLibraryCategory, tpl: 'tpl_uk_orders', ur: 'لندن، برطانیہ' },
  { place: 'Manchester', kw: 'uk,manchester,shipping', cat: 'uk_orders' as SalesLibraryCategory, tpl: 'tpl_uk_orders', ur: 'مانچسٹر، برطانیہ' },
  { place: 'Birmingham', kw: 'uk,birmingham,shipping', cat: 'uk_orders' as SalesLibraryCategory, tpl: 'tpl_uk_orders', ur: 'برمنگھم، برطانیہ' },
  { place: 'Canada', kw: 'canada,shipping', cat: 'canadian_orders' as SalesLibraryCategory, tpl: 'tpl_canada_orders', ur: 'کینیڈا' },
  { place: 'Toronto', kw: 'canada,toronto,shipping', cat: 'canadian_orders' as SalesLibraryCategory, tpl: 'tpl_canada_orders', ur: 'ٹورنٹو، کینیڈا' },
  { place: 'Vancouver', kw: 'canada,vancouver,shipping', cat: 'canadian_orders' as SalesLibraryCategory, tpl: 'tpl_canada_orders', ur: 'وینکوور، کینیڈا' },
  { place: 'Germany', kw: 'europe,germany,shipping', cat: 'european_orders' as SalesLibraryCategory, tpl: 'tpl_europe_orders', ur: 'جرمنی' },
  { place: 'France', kw: 'europe,france,shipping', cat: 'european_orders' as SalesLibraryCategory, tpl: 'tpl_europe_orders', ur: 'فرانس' },
  { place: 'the Netherlands', kw: 'europe,netherlands,shipping', cat: 'european_orders' as SalesLibraryCategory, tpl: 'tpl_europe_orders', ur: 'نیدرلینڈز' },
  { place: 'Spain', kw: 'europe,spain,shipping', cat: 'european_orders' as SalesLibraryCategory, tpl: 'tpl_europe_orders', ur: 'اسپین' },
  { place: 'Italy', kw: 'europe,italy,shipping', cat: 'european_orders' as SalesLibraryCategory, tpl: 'tpl_europe_orders', ur: 'اٹلی' },
  { place: 'Australia', kw: 'australia,international,shipping', cat: 'international_buyers_regions' as SalesLibraryCategory, tpl: 'tpl_international_buyers', ur: 'آسٹریلیا' },
  { place: 'Dubai UAE', kw: 'uae,international,shipping', cat: 'international_buyers_regions' as SalesLibraryCategory, tpl: 'tpl_international_buyers', ur: 'دبئی (UAE)' },
  { place: 'Pakistan', kw: 'pakistan,local,shipping', cat: 'shipping_delivery' as SalesLibraryCategory, tpl: 'tpl_shipping_delivery', ur: 'پاکستان' },
];

const DECORATIONS = [
  { method: 'screen printing', kw: 'screen,print,logo', cat: 'logo_printing' as SalesLibraryCategory, tpl: 'tpl_logo_printing', ur: 'اسکرین پرنٹنگ' },
  { method: 'puff print', kw: 'puff,print,logo', cat: 'logo_printing' as SalesLibraryCategory, tpl: 'tpl_logo_printing', ur: 'پف پرنٹنگ' },
  { method: 'DTF printing', kw: 'dtf,print,logo', cat: 'logo_printing' as SalesLibraryCategory, tpl: 'tpl_logo_printing', ur: 'DTF پرنٹنگ' },
  { method: 'DTG printing', kw: 'dtg,print,logo', cat: 'logo_printing' as SalesLibraryCategory, tpl: 'tpl_logo_printing', ur: 'DTG پرنٹنگ' },
  { method: 'heat transfer logo printing', kw: 'transfer,print,logo', cat: 'logo_printing' as SalesLibraryCategory, tpl: 'tpl_logo_printing', ur: 'ہیٹ ٹرانسفر پرنٹنگ' },
  { method: 'chest embroidery', kw: 'embroidery,chest,logo', cat: 'embroidery' as SalesLibraryCategory, tpl: 'tpl_embroidery', ur: 'سینے پر ایمبرائیڈری' },
  { method: '3D puff embroidery', kw: 'embroidery,3d,puff', cat: 'embroidery' as SalesLibraryCategory, tpl: 'tpl_embroidery', ur: '3D ایمبرائیڈری' },
  { method: 'chenille patches', kw: 'chenille,patch,embroidery', cat: 'embroidery' as SalesLibraryCategory, tpl: 'tpl_embroidery', ur: 'شینیل پیچز' },
  { method: 'woven club crests', kw: 'crest,badge,embroidery', cat: 'embroidery' as SalesLibraryCategory, tpl: 'tpl_embroidery', ur: 'ووین بیج' },
  { method: 'full dye sublimation', kw: 'sublimation,custom,print', cat: 'sublimation_printing' as SalesLibraryCategory, tpl: 'tpl_sublimation', ur: 'مکمل سبلیمیشن پرنٹنگ' },
  { method: 'all-over sublimation with player names and numbers', kw: 'sublimation,name,number', cat: 'sublimation_printing' as SalesLibraryCategory, tpl: 'tpl_sublimation', ur: 'نام اور نمبرز کے ساتھ سبلیمیشن' },
  { method: 'private-label woven neck tags and hang tags', kw: 'private,label,tag', cat: 'custom_designs_logos' as SalesLibraryCategory, tpl: 'tpl_custom_manufacturing', ur: 'پرائیویٹ لیبل اور ہینگ ٹیگز' },
];

const FABRICS_SPECS = [
  { spec: '100% cotton', kw: 'cotton,fabric', ur: '100 فیصد کاٹن' },
  { spec: 'cotton-polyester blend', kw: 'cotton,polyester,blend,fabric', ur: 'کاٹن پولی یسٹر بلینڈ' },
  { spec: 'heavyweight brushed fleece', kw: 'fleece,heavyweight,fabric', ur: 'ہیوی فلیس' },
  { spec: 'breathable french terry', kw: 'terry,french,fabric', ur: 'فرینچ ٹیری' },
  { spec: 'athletic dry-fit polyester mesh', kw: 'polyester,mesh,fabric', ur: 'ایتھلیٹک میش' },
  { spec: 'pique polo knit fabric', kw: 'pique,fabric', ur: 'پیکی فیبرک' },
  { spec: 'interlock sportswear jersey', kw: 'interlock,polyester,fabric', ur: 'انٹرلاک فیبرک' },
  { spec: 'pre-shrunk anti-pill fabric', kw: 'shrink,pill,quality,fabric', ur: 'اینٹی پل فیبرک' },
];

const COLORS = ['black', 'white', 'navy blue', 'royal blue', 'red', 'forest green', 'charcoal grey', 'maroon', 'beige', 'custom Pantone colors'];
const SIZES = ['youth S to XL', 'adult XS to 3XL', 'US standard sizing', 'UK club sizing', 'European sizing', 'mixed team sizes', 'custom tech-pack measurements'];

function addDraft(
  drafts: CandidateDraft[],
  seenExact: Set<string>,
  seenSimpleNorm: Set<string>,
  draft: CandidateDraft
) {
  const en = draft.customerEnglish.replace(/\s+/g, ' ').trim();
  const simpleNorm = en.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  if (!en || seenExact.has(en.toLowerCase()) || seenSimpleNorm.has(simpleNorm)) {
    return;
  }
  seenExact.add(en.toLowerCase());
  seenSimpleNorm.add(simpleNorm);
  drafts.push({ ...draft, customerEnglish: en });
}

function buildAllDrafts(): CandidateDraft[] {
  const drafts: CandidateDraft[] = [];
  const seenExact = new Set<string>();
  const seenSimpleNorm = new Set<string>();

  for (const starter of STARTER_SALES_LIBRARY) {
    const lower = starter.customerEnglish.toLowerCase().trim();
    const norm = lower.replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
    seenExact.add(lower);
    seenSimpleNorm.add(norm);
  }

  // 1. Curated Greetings, Business Intro, Trust, Confusion, Angry, Delayed, Order Changes, Placement, Context Followups
  const directTemplates: Array<[SalesLibraryCategory, string, string[], string, string]> = [
    [
      'greeting',
      'tpl_greetings_followup',
      [
        'Hi, is W Lord Market available to take a new custom apparel inquiry?',
        'Good morning team, are you online for a quick sportswear question?',
        'Hello there, I am looking to speak with Salman Sports or W Lord Market.',
        'Hey guys, hope you are having a great day—can I ask about custom kits?',
        'Salam, is your Sialkot apparel team active right now?',
        'Good afternoon, is someone free to discuss a team uniform order?',
        'Hi from overseas, I want to start a custom clothing conversation.',
        'Hello, I found wlordmarket.com and wanted to ask a few questions.',
      ],
      'hello,hi,salam,available,wlordmarket',
      'گاہک نے سلام کر کے کسٹم آرڈر کے لیے بات چیت شروع کی۔',
    ],
    [
      'business_introductions',
      'tpl_business_intro',
      [
        'Are W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT the same group?',
        'Which city in Pakistan is your manufacturing workshop located in?',
        'Tell me more about your Sialkot manufacturing brands before I order.',
        'Is wlordmarket.com your official business website?',
        'Do you produce everything directly in Sialkot rather than dropshipping?',
        'How does W Lord Market work with international clothing startups?',
      ],
      'company,sialkot,salman,arslan,wlordmarket,factory',
      'گاہک کمپنی کے تعارف اور سیالکوٹ فیکٹری کے بارے میں پوچھ رہا ہے۔',
    ],
    [
      'order_placement',
      'tpl_order_placement',
      [
        'How do I place my first custom sportswear order with you?',
        'I am ready to start placing my order—what steps do I follow?',
        'Walk me through how to submit an order for my club.',
        'What information should I give first so you can set up my order?',
        'Where do I send my design and size breakdown to place an order?',
        'Can I place a custom clothing order right here today?',
      ],
      'order,place,start,submit,steps',
      'گاہک نیا آرڈر شروع کرنے کے طریقہ کار کے بارے میں پوچھ رہا ہے۔',
    ],
    [
      'order_changes',
      'tpl_order_changes',
      [
        'I need to change the quantity on an order I just discussed.',
        'Can we update the player numbers before you cut the jerseys?',
        'Wait, can I switch the hoodie color from navy to black on my order?',
        'Is it still possible to add five extra large jerseys to our batch?',
        'We changed our mind on the chest logo placement—can we adjust it?',
        'Could we revise our size breakdown before bulk stitching starts?',
        'Sorry, I made a typo in my shipping address—can I update it?',
        'Can we switch from screen printing to embroidery on our pending quote?',
      ],
      'change,update,modify,adjust,switch,order,revision',
      'گاہک اپنے آرڈر کی مقدار، رنگ، سائز یا تفصیل میں تبدیلی کرنا چاہتا ہے۔',
    ],
    [
      'delayed_responses',
      'tpl_delayed_responses',
      [
        'I messaged earlier and nobody replied yet—is anyone checking?',
        'Why is it taking so long to hear back about my quote?',
        'Hello, I have been waiting since yesterday for an answer.',
        'Still waiting on a reply regarding my custom hoodie inquiry.',
        'Could someone please respond faster—our season starts soon.',
        'Did you miss my previous question about shipping rates?',
      ],
      'waiting,delay,slow,reply,respond,answer',
      'گاہک جواب میں تاخیر کی وجہ سے فوری فالو اپ مانگ رہا ہے۔',
    ],
    [
      'customer_confusion',
      'tpl_customer_confusion',
      [
        'I am completely new to ordering wholesale clothes and feel confused.',
        'Sorry, I do not understand how sizing and printing work together.',
        'This is my first time buying from a manufacturer—can you keep it simple?',
        'I am not sure whether I need sublimation or screen print, please guide me.',
        'So many options here, what exact thing should I tell you first?',
        'I do not have a tech pack—can a beginner still order from you?',
      ],
      'confused,understand,beginner,simple,help,guide',
      'گاہک آرڈر کے عمل میں الجھن محسوس کر رہا ہے اور سادہ رہنمائی چاہتا ہے۔',
    ],
    [
      'angry_customers',
      'tpl_angry_customers',
      [
        'This is ridiculous, I have been chasing an update and nothing is clear!',
        'I am really frustrated because my shipment details are still missing.',
        'Honestly I am upset with how slow this order communication has been.',
        'Do not give me excuses—I want the owner to fix my order issue today!',
        'Why would you ship items with crooked stitching? Fix this immediately!',
        'I am extremely disappointed with the delay on my team kits.',
      ],
      'angry,frustrated,upset,ridiculous,disappointed,fix',
      'گاہک ناراض یا پریشان ہے اور فوری طور پر اونر کی توجہ اور حل چاہتا ہے۔',
    ],
    [
      'context_followups',
      'tpl_context_followups',
      [
        'How much does it cost?',
        'What is the price for that one?',
        'Can you ship those to the UK?',
        'What fabric do you use for this design?',
        'What is the minimum order for those?',
        'Can we put our logo on it?',
        'How long would shipping take for that batch?',
        'Can I get a sample of that item first?',
        'Do you offer bulk discounts on those?',
        'Can you customize the colors on the same design?',
      ],
      'it,that,those,same,cost,fabric,ship,logo,sample',
      'گاہک نے پچھلی بات چیت کے تسلسل میں مختصر سوال پوچھا ہے۔',
    ],
  ];

  for (const [cat, tpl, phrases, kw, ur] of directTemplates) {
    for (let i = 0; i < phrases.length; i++) {
      addDraft(drafts, seenExact, seenSimpleNorm, {
        category: cat,
        templateId: tpl,
        customerEnglish: phrases[i],
        alternative: phrases[(i + 1) % phrases.length],
        keywords: kw.split(','),
        urduHint: ur,
      });
    }
  }

  // Expand systematic, meaningful multi-dimensional customer intents cleanly across all categories
  // Layer A: Product x Intent Phrasings (Covers T-shirts, Hoodies, Jackets, Football, Basketball, Tracksuits, Polos, Sweatshirts, Joggers/Shorts, Leather, Caps)
  const productIntentTemplates: Array<{
    cat: SalesLibraryCategory;
    tpl: string;
    makeQ: (p: typeof PRODUCTS[number], i: number) => string;
    makeAlt: (p: typeof PRODUCTS[number]) => string;
    extraKw: string;
    urduSuffix: string;
  }> = [
    {
      cat: 'pricing_quotations_negotiation',
      tpl: 'tpl_pricing_inquiries',
      makeQ: (p) => `How much do you charge for ${p.name}?`,
      makeAlt: (p) => `What is the price range for ${p.alt}?`,
      extraKw: 'price,cost,charge,quote',
      urduSuffix: 'کی قیمت اور کوٹیشن کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'pricing_quotation',
      tpl: 'tpl_pricing_inquiries',
      makeQ: (p) => `Can you send me a price quote for ${p.name}?`,
      makeAlt: (p) => `Looking for unit cost on ${p.alt}`,
      extraKw: 'price,quote,cost,unit',
      urduSuffix: 'کے یونٹ ریٹ یا کوٹیشن کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'moq_wholesale_inquiries',
      tpl: 'tpl_moq_inquiries',
      makeQ: (p) => `What is your minimum order quantity for ${p.name}?`,
      makeAlt: (p) => `Whats the smallest batch for ${p.alt}?`,
      extraKw: 'moq,minimum,quantity,batch',
      urduSuffix: 'کی کم از کم مقدار (MOQ) پوچھ رہا ہے۔',
    },
    {
      cat: 'samples_design_approvals',
      tpl: 'tpl_samples_approval',
      makeQ: (p) => `Can I order a pre-production sample of ${p.name} first?`,
      makeAlt: (p) => `Do you provide digital mockups for ${p.alt}?`,
      extraKw: 'sample,mockup,prototype,approval',
      urduSuffix: 'کے سیمپل یا موک اپ کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'fabric_sizing',
      tpl: 'tpl_sizing_charts',
      makeQ: (p) => `Do you have a measurement size chart for ${p.name}?`,
      makeAlt: (p) => `What size range is available for ${p.alt}?`,
      extraKw: 'size,chart,measurement,fit',
      urduSuffix: 'کے سائز چارٹ اور پیمائش کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'availability_general',
      tpl: 'tpl_understand_question',
      makeQ: (p) => `Do you manufacture ${p.name} in your Sialkot factory?`,
      makeAlt: (p) => `Can your team produce ${p.alt} for us?`,
      extraKw: 'manufacture,factory,sialkot,available',
      urduSuffix: 'کی سیالکوٹ میں تیاری کے بارے میں پوچھ رہا ہے۔',
    },
  ];

  // Product x BuyerProfile (26 * 12 = 312)
  for (const p of PRODUCTS) {
    for (const b of BUYER_PROFILES) {
      addDraft(drafts, seenExact, seenSimpleNorm, {
        category: p.cat,
        templateId: p.tpl,
        customerEnglish: `We need ${p.name} for our ${b.role}`,
        alternative: `Can you supply ${p.alt} for a ${b.role}?`,
        keywords: [...p.kw.split(','), ...b.kw.split(',')],
        urduHint: `گاہک اپنے ${b.ur} کے لیے ${p.ur} بنوانے کے بارے میں پوچھ رہا ہے۔`,
      });
      addDraft(drafts, seenExact, seenSimpleNorm, {
        category: p.cat,
        templateId: p.tpl,
        customerEnglish: `Do you produce custom ${p.name} suitable for a ${b.role}?`,
        alternative: `Looking to source ${p.alt} for ${b.role}`,
        keywords: [...p.kw.split(','), ...b.kw.split(','), 'produce', 'source'],
        urduHint: `گاہک ${b.ur} کے لیے کسٹم ${p.ur} کی تیاری کے بارے میں پوچھ رہا ہے۔`,
      });
    }
    for (let i = 0; i < productIntentTemplates.length; i++) {
      const pit = productIntentTemplates[i];
      addDraft(drafts, seenExact, seenSimpleNorm, {
        category: pit.cat,
        templateId: pit.tpl,
        customerEnglish: pit.makeQ(p, i),
        alternative: pit.makeAlt(p),
        keywords: [...p.kw.split(','), ...pit.extraKw.split(',')],
        urduHint: `گاہک ${p.ur} ${pit.urduSuffix}`,
      });
    }
  }

  // Layer B: Product x Quantity x Region -> Shipping / Pricing / Order Placement (26 * 16 * 20 = 8,320)
  for (const p of PRODUCTS) {
    for (let qi = 0; qi < QUANTITIES.length; qi++) {
      const qty = QUANTITIES[qi];
      for (let ri = 0; ri < REGIONS.length; ri++) {
        if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
        const reg = REGIONS[ri];
        const variantIdx = (qi + ri) % 4;
        let qText = '';
        let cat = p.cat;
        let tpl = p.tpl;
        let extraKw = '';
        let urHint = '';

        if (variantIdx === 0) {
          qText = `How much would ${qty} ${p.name} cost shipped to ${reg.place}?`;
          cat = 'pricing_quotations_negotiation';
          tpl = 'tpl_pricing_inquiries';
          extraKw = `price,cost,quote,${qty}`;
          urHint = `گاہک ${reg.ur} شپنگ کے ساتھ ${p.ur} کی قیمت پوچھ رہا ہے۔`;
        } else if (variantIdx === 1) {
          qText = `Can you manufacture and deliver ${qty} ${p.name} to ${reg.place}?`;
          cat = reg.cat;
          tpl = reg.tpl;
          extraKw = `deliver,manufacture,${qty}`;
          urHint = `گاہک ${reg.ur} میں ${p.ur} کی تیاری اور ڈلیوری کے بارے میں پوچھ رہا ہے۔`;
        } else if (variantIdx === 2) {
          qText = `We want to place an order for ${qty} ${p.name} delivered to ${reg.place}`;
          cat = 'order_placement';
          tpl = 'tpl_order_placement';
          extraKw = `order,place,${qty}`;
          urHint = `گاہک ${reg.ur} کے لیے ${p.ur} کا آرڈر دینا چاہتا ہے۔`;
        } else {
          qText = `What is the lead time and shipping rate for ${qty} ${p.alt} going to ${reg.place}?`;
          cat = 'shipping_tracking_customs';
          tpl = 'tpl_shipping_delivery';
          extraKw = `shipping,lead,rate,${qty}`;
          urHint = `گاہک ${reg.ur} کے لیے ${p.ur} کا وقت اور شپنگ ریٹ پوچھ رہا ہے۔`;
        }

        addDraft(drafts, seenExact, seenSimpleNorm, {
          category: cat,
          templateId: tpl,
          customerEnglish: qText,
          alternative: `${qty} ${p.alt} to ${reg.place}`,
          keywords: [...p.kw.split(','), ...reg.kw.split(','), ...extraKw.split(',')],
          urduHint: urHint,
        });
      }
      if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
    }
    if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
  }

  // Layer C: Product x Decoration x BuyerProfile / Color (26 * 12 * 12 = 3,744 + 26 * 12 * 10 = 3,120)
  for (const p of PRODUCTS) {
    for (const dec of DECORATIONS) {
      for (const b of BUYER_PROFILES) {
        if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
        addDraft(drafts, seenExact, seenSimpleNorm, {
          category: dec.cat,
          templateId: dec.tpl,
          customerEnglish: `Can you make ${p.name} with ${dec.method} for our ${b.role}?`,
          alternative: `${p.alt} featuring ${dec.method} for a ${b.role}`,
          keywords: [...p.kw.split(','), ...dec.kw.split(','), ...b.kw.split(',')],
          urduHint: `گاہک اپنے ${b.ur} کے لیے ${p.ur} پر ${dec.ur} کروانا چاہتا ہے۔`,
        });
      }
      for (const col of COLORS) {
        if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
        addDraft(drafts, seenExact, seenSimpleNorm, {
          category: dec.cat,
          templateId: dec.tpl,
          customerEnglish: `Do you produce ${col} ${p.name} with ${dec.method}?`,
          alternative: `${col} ${p.alt} with ${dec.method}`,
          keywords: [...p.kw.split(','), ...dec.kw.split(','), 'color', col.split(' ')[0]],
          urduHint: `گاہک کسٹم رنگ کی ${p.ur} پر ${dec.ur} کے بارے میں پوچھ رہا ہے۔`,
        });
      }
    }
  }

  // Layer D: Product x Fabric x Size / Customization (26 * 8 * 7 = 1,456)
  for (const p of PRODUCTS) {
    for (const fab of FABRICS_SPECS) {
      for (const sz of SIZES) {
        if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
        addDraft(drafts, seenExact, seenSimpleNorm, {
          category: 'fabric_types',
          templateId: 'tpl_fabric_types',
          customerEnglish: `Can we order ${p.name} in ${fab.spec} following ${sz}?`,
          alternative: `${p.alt} made with ${fab.spec} and ${sz}`,
          keywords: [...p.kw.split(','), ...fab.kw.split(','), 'size', 'sizing'],
          urduHint: `گاہک ${p.ur} کے لیے ${fab.ur} فیبرک اور سائزنگ کے بارے میں پوچھ رہا ہے۔`,
        });
      }
    }
  }

  // Layer E: Bulk/Wholesale/MOQ/Price/Payment/Payoneer/After-Sales/Informal/ASR rich combinations
  const afterSalesScenarios: Array<{
    cat: SalesLibraryCategory;
    tpl: string;
    prefixes: string[];
    cores: string[];
    kw: string;
    ur: string;
  }> = [
    {
      cat: 'payment_payoneer_billing',
      tpl: 'tpl_payment_payoneer',
      prefixes: ['Can a buyer from', 'For wholesale buyers in', 'If our club is ordering from', 'When confirming an order from', 'Do buyers in'],
      cores: ['pay using Payoneer?', 'settle the invoice through Payoneer?', 'use Payoneer card or bank transfer?', 'pay the production deposit via Payoneer?', 'receive an official Payoneer payment request from the owner?'],
      kw: 'pay,payoneer,invoice,deposit',
      ur: 'بین الاقوامی گاہک Payoneer ادائیگی کے طریقہ کار کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'moq_wholesale_inquiries',
      tpl: 'tpl_moq_inquiries',
      prefixes: ['What is the minimum order count for', 'Can a small startup start with', 'Do you require strict wholesale MOQs on', 'How low can the MOQ go for', 'Can we mix sizes to meet the minimum on'],
      cores: ['pullover hoodies', 'custom T-shirts', 'embroidered polo shirts', 'football team kits', 'tracksuits', 'basketball jerseys', 'varsity jackets', 'leather jackets', 'fleece joggers', 'sports shorts', 'crewneck sweatshirts', 'embroidered caps'],
      kw: 'moq,minimum,wholesale,startup,mix',
      ur: 'گاہک کم از کم آرڈر کی مقدار (MOQ) یا سائزز مکس کرنے کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'bulk_order_quantities',
      tpl: 'tpl_bulk_wholesale',
      prefixes: ['Can your factory produce a bulk batch of', 'Looking for wholesale pricing on', 'Do you offer repeat brand discounts for', 'How fast can Sialkot stitch', 'We run a sports store and want wholesale'],
      cores: ['200 custom hoodies', '300 team jerseys', '500 screen-printed T-shirts', '100 travel tracksuits', '150 embroidered polo shirts', '250 basketball uniforms', '400 gym joggers and shorts', '1000 event promotional tees'],
      kw: 'bulk,wholesale,discount,factory,capacity',
      ur: 'گاہک بلک یا ہول سیل آرڈر اور پیداواری صلاحیت کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'order_changes',
      tpl: 'tpl_order_changes',
      prefixes: ['Can I modify', 'Please update', 'Is it too late to change', 'We need to adjust', 'Could your team revise'],
      cores: ['my quantity count', 'the chest logo size', 'two player names and numbers', 'our garment color choice', 'the shipping destination country', 'our hoodie fabric selection', 'the adult vs youth size breakdown', 'the neck label design'],
      kw: 'change,modify,update,adjust,order,revise',
      ur: 'گاہک موجودہ یا زیرِ غور آرڈر میں تبدیلی کی درخواست کر رہا ہے۔',
    },
    {
      cat: 'order_updates',
      tpl: 'tpl_order_updates',
      prefixes: ['Can someone check', 'Where is', 'Could the owner confirm', 'Do you have an update on', 'Has dispatch started for'],
      cores: ['my pending Sialkot shipment?', 'the current stitching stage of our kits?', 'our DHL or FedEx tracking number?', 'our recent custom hoodie order?', 'when our club jerseys will leave Pakistan?', 'the mockup approval from earlier this week?'],
      kw: 'order,update,tracking,status,dispatch',
      ur: 'گاہک اپنے آرڈر کی موجودہ صورتحال یا ٹریکنگ اپ ڈیٹ پوچھ رہا ہے۔',
    },
    {
      cat: 'delivery_complaints',
      tpl: 'tpl_delivery_complaints',
      prefixes: ['I need urgent help because', 'Please escalate this issue since', 'Something is wrong with delivery:', 'Our club is worried because', 'The courier tracking shows that'],
      cores: ['the parcel has been delayed at transit', 'only part of our cartons arrived', 'the package tracking has not updated in days', 'delivery missed our tournament date window', 'our shipment arrived short by several pieces', 'we have not received customs clearance info yet'],
      kw: 'delivery,delay,late,missing,shortage,tracking',
      ur: 'گاہک ڈلیوری میں تاخیر یا نامکمل پارسل کی شکایت کر رہا ہے۔',
    },
    {
      cat: 'product_complaints',
      tpl: 'tpl_product_complaints',
      prefixes: ['We inspected our cartons and found that', 'Unfortunately a few garments arrived where', 'Please tell the quality team that', 'We need an urgent review because', 'Our buyer noticed that'],
      cores: ['the print is peeling or cracked', 'some sizes came out smaller than requested', 'a few seams have loose stitching', 'a club crest was stitched slightly crooked', 'several player numbers are misprinted', 'two hoodies arrived with minor fabric stains'],
      kw: 'defect,damage,peeling,crooked,wrong,quality',
      ur: 'گاہک موصول ہونے والے ملبوسات میں نقص یا کوالٹی کے مسئلے کی شکایت کر رہا ہے۔',
    },
    {
      cat: 'returns_exchanges',
      tpl: 'tpl_returns_exchanges',
      prefixes: ['If an item has a printing defect,', 'When there is a factory sizing mistake,', 'What is your policy when', 'Do you arrange remakes or replacements if', 'How does the owner handle claims if'],
      cores: ['can we request a replacement batch?', 'do you offer a remake for defective units?', 'can wrong sizes be exchanged or corrected?', 'items arrive damaged in transit?', 'custom jerseys have the wrong player name?'],
      kw: 'return,replace,exchange,remake,defect',
      ur: 'گاہک خراب یا غلط سامان کی تبدیلی (ری پلے سمنٹ) کی پالیسی پوچھ رہا ہے۔',
    },
    {
      cat: 'delayed_responses',
      tpl: 'tpl_delayed_responses',
      prefixes: ['Excuse me,', 'Still following up:', 'Hey team,', 'Could someone reply soon because', 'Urgent follow-up:'],
      cores: ['I sent details earlier and have not heard back', 'we have been waiting on your owner quote', 'no reply came through on our sample question', 'our team deadline is approaching fast', 'please pass this to the owner for a quick reply'],
      kw: 'delay,waiting,followup,reply,urgent',
      ur: 'گاہک جواب میں تاخیر پر فوری توجہ طلب کر رہا ہے۔',
    },
    {
      cat: 'customer_confusion',
      tpl: 'tpl_customer_confusion',
      prefixes: ['To be honest, I am confused about', 'Can you explain in simple steps', 'As a first-time buyer, I do not understand', 'Could you help clarify', 'Not quite sure about'],
      cores: ['how custom sublimation differs from screen print', 'what details to send before getting a quote', 'how US vs UK sizing charts are picked', 'what fabric weight suits winter vs summer', 'when Payoneer payment actually takes place', 'how sample approval connects to bulk production'],
      kw: 'confused,explain,simple,understand,clarify',
      ur: 'گاہک تکنیکی یا آرڈر کے مراحل میں الجھن کی سادہ وضاحت مانگ رہا ہے۔',
    },
    {
      cat: 'angry_customers',
      tpl: 'tpl_angry_customers',
      prefixes: ['I am very upset—', 'Honestly this is frustrating because', 'Listen, I need the owner right now because', 'This is unacceptable:', 'Do not waste my time—'],
      cores: ['nobody updated us about our late jerseys', 'we received defective prints on our brand launch', 'the shipment was short and our event is tomorrow', 'I asked three times about our tracking', 'we expected better stitching for our club uniforms'],
      kw: 'angry,upset,frustrated,unacceptable,owner',
      ur: 'ناراض گاہک فوری طور پر اونر کی مداخلت اور حل کا مطالبہ کر رہا ہے۔',
    },
    {
      cat: 'trust_factory_verification',
      tpl: 'tpl_unanswerable_honest',
      prefixes: ['Can your factory verify', 'Before we pay anything, do you provide', 'For our compliance team, do you have', 'How can an overseas buyer confirm', 'Can the owner clarify'],
      cores: ['exact ISO 9001 or BSCI audit certificates?', 'live video verification of the Sialkot stitching line?', 'guaranteed customs tax rates for every country?', 'exact arrival date by this coming Friday?', 'official export documentation for W Lord Market?'],
      kw: 'verify,iso,bsci,certification,trust,legit,factory',
      ur: 'گاہک فیکٹری کی تصدیق، سرٹیفیکیشن یا حتمی گارنٹی کے بارے میں پوچھ رہا ہے۔',
    },
    {
      cat: 'followup_closing_sales',
      tpl: 'tpl_followup_conversations',
      prefixes: ['Checking back in—', 'We talked last week and', 'Just revisiting our quote:', 'Following up on our team inquiry—', 'Before we finalize everything,'],
      cores: ['our club approved the design and wants to continue', 'can we adjust our count and confirm pricing?', 'I now have the vector logo ready to share', 'our partner team wants to reorder last season kits', 'let me confirm with my coach and send WhatsApp details'],
      kw: 'followup,reorder,revisit,ready,approve',
      ur: 'گاہک پرانی بات چیت یا پچھلے کوٹیشن کا فالو اپ کر رہا ہے۔',
    },
    {
      cat: 'informal_short_typos',
      tpl: 'tpl_informal_english',
      prefixes: ['yo bro,', 'hey man,', 'plz tell me', 'quick q:', 'hi guys,', 'btw u guys', 'salam bro,'],
      cores: ['u make custom hoddies n tees?', 'wat is ur moq on jersys?', 'how mch 4 50 traksuits?', 'ship 2 uk or usa fast?', 'can u do embroidery on caps n polos?', 'got Payoneer payment r no?', 'need custom tshrts asap with logo'],
      kw: 'hoddie,tshrt,jersy,traksuit,moq,wat,mch,ship',
      ur: 'گاہک نے مختصر یا غیر رسمی انگریزی/اسپیلنگ کی غلطیوں کے ساتھ سوال کیا ہے۔',
    },
    {
      cat: 'accent_asr_variations',
      tpl: 'tpl_accent_asr_variations',
      prefixes: ['can you make', 'do you accept', 'are you shipping', 'how much for', 'looking for'],
      cores: ['custom who dies and sweet shirts from seal coat', 'pay near or pay on ear invoices', 'tea shirts and poll oh shirts with in broidery', 'footy kids and track sweets with sub elimination', 'who dyes and jogging pants to see all coat team'],
      kw: 'hoodie,payoneer,tshirt,polo,embroidery,sublimation,sialkot',
      ur: 'آواز کی شناخت (ASR) کے ذریعے سنا گیا جملہ جس میں پروڈکٹ یا ادائیگی کا پوچھا گیا ہے۔',
    },
    {
      cat: 'whatsapp_inquiries',
      tpl: 'tpl_whatsapp_inquiry',
      prefixes: ['Can we move this to WhatsApp so', 'Is there a WhatsApp contact where', 'Prefer to message on WhatsApp—', 'Please tell the owner on WhatsApp that'],
      cores: ['I can send our vector logo files', 'your sales manager can call me back', 'we can share photos of our current jersey', 'I can confirm my delivery address and phone number'],
      kw: 'whatsapp,contact,logo,manager,owner',
      ur: 'گاہک واٹس ایپ کے ذریعے رابطہ یا فائلیں شیئر کرنا چاہتا ہے۔',
    },
    {
      cat: 'social_media_inquiries',
      tpl: 'tpl_social_media',
      prefixes: ['Saw your page on Instagram:', 'Found W Lord Market on TikTok—', 'Saw your Facebook reel on custom hoodies,', 'Messaging from your social media video:'],
      cores: ['can you make that same heavyweight puff-print hoodie?', 'how do I order the football kits you posted?', 'do you ship those varsity jackets to the USA?', 'what is the starting process for custom tracksuits?'],
      kw: 'instagram,tiktok,facebook,social,order,video',
      ur: 'گاہک نے سوشل میڈیا (انسٹاگرام، ٹک ٹاک یا فیس بک) دیکھ کر رابطہ کیا ہے۔',
    },
    {
      cat: 'unclear_incomplete',
      tpl: 'tpl_unclear_fragment',
      prefixes: ['Interested', 'Need quote', 'Checking', 'Quick inquiry', 'Hi price'],
      cores: ['how much?', 'for team?', 'custom logo?', 'shipping uk?', 'minimum order?', 'available now?', 'wholesale rate?', 'samples please?'],
      kw: 'quote,price,team,shipping,minimum,sample',
      ur: 'گاہک کا نامکمل یا انتہائی مختصر سوال جس پر مختصر وضاحت درکار ہے۔',
    },
  ];

  for (const scen of afterSalesScenarios) {
    for (const reg of REGIONS.slice(0, 12)) {
      for (const pfx of scen.prefixes) {
        for (const core of scen.cores) {
          if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) break;
          const text = scen.cat === 'payment_payoneer_billing'
            ? `${pfx} ${reg.place} ${core}`
            : scen.cat === 'unclear_incomplete'
            ? `${pfx} ${core}`
            : `${pfx} ${core}`;
          addDraft(drafts, seenExact, seenSimpleNorm, {
            category: scen.cat,
            templateId: scen.tpl,
            customerEnglish: text,
            alternative: core,
            keywords: scen.kw.split(','),
            urduHint: scen.ur,
          });
        }
      }
    }
  }

  // Layer F: Rich natural multi-clause real buyer inquiries covering remaining capacity up to exact 49,895
  // Every generated line expresses a distinct real garment + customization + quantity + market + buyer intent combination!
  const multiClauseOpeners = [
    'Hi team, we are looking for',
    'Hello, can your Sialkot factory quote us on',
    'We need a custom manufacturing run of',
    'Can W Lord Market produce',
    'I want to check availability and pricing for',
    'Could you tell me the lead time and MOQ for',
    'Looking for a long-term supplier to make',
    'Do you take repeat wholesale orders for',
    'We are launching a new collection with',
    'Our organization wants to order',
    'Could your team make a sample first of',
    'Please share the ordering steps for',
  ];

  const decShort = ['screen print logo', 'chest embroidery', 'full sublimation', 'puff print artwork', 'custom neck labels', 'chenille patches', 'DTF graphics', 'names and numbers'];

  outerLoop: for (const opener of multiClauseOpeners) {
    for (const p of PRODUCTS) {
      for (const qty of QUANTITIES) {
        for (const dec of decShort) {
          for (const reg of REGIONS) {
            for (const col of COLORS) {
              if (drafts.length >= TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length) {
                break outerLoop;
              }
              const isPrice = opener.includes('quote') || opener.includes('pricing');
              const isMoq = opener.includes('MOQ');
              const isSample = opener.includes('sample');
              const isOrder = opener.includes('order') || opener.includes('ordering');
              const cat: SalesLibraryCategory = isPrice
                ? 'pricing_quotations_negotiation'
                : isMoq
                ? 'moq_wholesale_inquiries'
                : isSample
                ? 'samples_design_approvals'
                : isOrder
                ? 'order_placement'
                : p.cat;
              const tpl = isPrice
                ? 'tpl_pricing_inquiries'
                : isMoq
                ? 'tpl_moq_inquiries'
                : isSample
                ? 'tpl_samples_approval'
                : isOrder
                ? 'tpl_order_placement'
                : p.tpl;

              const sentence = `${opener} ${qty} ${col} ${p.name} with ${dec} shipped to ${reg.place}?`;
              const altSentence = `${qty} ${col} ${p.alt} (${dec}) to ${reg.place}`;
              const kwSet = new Set<string>([
                ...p.kw.split(','),
                ...reg.kw.split(','),
                col.split(' ')[0],
                qty,
                ...dec.split(' ').filter((w) => w.length > 2),
              ]);
              if (isPrice) kwSet.add('price');
              if (isMoq) kwSet.add('moq');
              if (isSample) kwSet.add('sample');

              addDraft(drafts, seenExact, seenSimpleNorm, {
                category: cat,
                templateId: tpl,
                customerEnglish: sentence,
                alternative: altSentence,
                keywords: Array.from(kwSet),
                urduHint: `گاہک ${reg.ur} کے لیے کسٹم ${p.ur} بنوانے، قیمت یا آرڈر کی تفصیلات کے بارے میں پوچھ رہا ہے۔`,
              });
            }
          }
        }
      }
    }
  }

  return drafts;
}

function main() {
  const needed = TARGET_TOTAL_ENTRIES - STARTER_SALES_LIBRARY.length;
  console.log(`Starter entries preserved: ${STARTER_SALES_LIBRARY.length}`);
  console.log(`Generating ${needed} additional unique entries...`);

  const drafts = buildAllDrafts();
  if (drafts.length < needed) {
    throw new Error(`Generator only produced ${drafts.length} drafts; expected ${needed}`);
  }
  const exactDrafts = drafts.slice(0, needed);

  // Build lookup tables for super-compact chunk serialization
  const categoriesSet = new Set<SalesLibraryCategory>();
  const templateIds = Object.keys(SHARED_RESPONSE_TEMPLATES);
  const templateIdxMap = new Map<string, number>();
  templateIds.forEach((id, idx) => templateIdxMap.set(id, idx));

  const urduHints: string[] = [];
  const urduHintIdxMap = new Map<string, number>();

  const outDir = path.resolve(process.cwd(), 'public/kb');
  fs.mkdirSync(outDir, { recursive: true });

  // Validate every entry and pack into compact tuples
  const tuples: CompactTuple[] = [];
  const allPrimaryLower = new Set<string>(
    STARTER_SALES_LIBRARY.map((e) => e.customerEnglish.toLowerCase().trim())
  );

  for (let i = 0; i < exactDrafts.length; i++) {
    const d = exactDrafts[i];
    const idNum = STARTER_SALES_LIBRARY.length + 1 + i;

    const tplIdx = templateIdxMap.get(d.templateId);
    if (tplIdx === undefined) {
      throw new Error(`Invalid templateId "${d.templateId}" at index ${i}`);
    }

    const lowerPrimary = d.customerEnglish.toLowerCase().trim();
    if (allPrimaryLower.has(lowerPrimary)) {
      throw new Error(`Duplicate primary customerEnglish detected: "${d.customerEnglish}"`);
    }
    allPrimaryLower.add(lowerPrimary);

    categoriesSet.add(d.category);

    let uIdx = urduHintIdxMap.get(d.urduHint);
    if (uIdx === undefined) {
      uIdx = urduHints.length;
      urduHints.push(d.urduHint);
      urduHintIdxMap.set(d.urduHint, uIdx);
    }

    tuples.push([
      idNum,
      0, // patched below after final category table
      tplIdx,
      d.customerEnglish,
      d.alternative,
      d.keywords.join(','),
      uIdx,
    ]);
  }

  const categories = Array.from(categoriesSet);
  const catIdxMap = new Map<SalesLibraryCategory, number>();
  categories.forEach((c, idx) => catIdxMap.set(c, idx));

  for (let i = 0; i < exactDrafts.length; i++) {
    tuples[i][1] = catIdxMap.get(exactDrafts[i].category)!;
  }

  const perChunk = Math.ceil(tuples.length / CHUNK_COUNT);
  const chunkMeta: KnowledgeBaseManifest['chunks'] = [];
  let totalChunkPhrases = 0;

  for (let c = 0; c < CHUNK_COUNT; c++) {
    const slice = tuples.slice(c * perChunk, (c + 1) * perChunk);
    for (const row of slice) {
      totalChunkPhrases += row[4] ? 2 : 1;
    }
    const fileName = `kb-chunk-${String(c).padStart(2, '0')}.json`;
    const jsonText = JSON.stringify(slice);
    fs.writeFileSync(path.join(outDir, fileName), jsonText, 'utf8');
    chunkMeta.push({
      file: fileName,
      count: slice.length,
      bytes: Buffer.byteLength(jsonText, 'utf8'),
    });
  }

  const starterPhrases = STARTER_SALES_LIBRARY.reduce(
    (sum, e) => sum + 1 + e.alternatives.length + (e.asrVariations?.length ?? 0),
    0
  );

  const manifest: KnowledgeBaseManifest = {
    version: '50k-v1',
    generatedAt: new Date().toISOString(),
    starterCount: STARTER_SALES_LIBRARY.length,
    chunkEntriesCount: tuples.length,
    totalEntries: STARTER_SALES_LIBRARY.length + tuples.length,
    totalPhrases: starterPhrases + totalChunkPhrases,
    categories,
    templateIds,
    urduHints,
    chunks: chunkMeta,
  };

  fs.writeFileSync(path.join(outDir, 'kb-manifest.json'), JSON.stringify(manifest), 'utf8');

  const totalBytes =
    chunkMeta.reduce((s, ch) => s + ch.bytes, 0) +
    fs.statSync(path.join(outDir, 'kb-manifest.json')).size;

  console.log(`Successfully wrote ${manifest.totalEntries} total entries (${manifest.starterCount} starter + ${manifest.chunkEntriesCount} chunked).`);
  console.log(`Total phrases: ${manifest.totalPhrases}, Categories in chunks: ${categories.length}, Urdu hints dictionary: ${urduHints.length}`);
  console.log(`Total KB payload size on disk across ${CHUNK_COUNT} chunks + manifest: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB`);
}

main();
