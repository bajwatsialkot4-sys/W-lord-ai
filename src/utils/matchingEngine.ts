import {
  FALLBACK_RESPONSE_ENGLISH,
  FALLBACK_RESPONSE_URDU,
  STARTER_SALES_LIBRARY,
} from '../data/salesLibrary.ts';
import type { MatchConfidenceTier, MatchResult, SalesLibraryEntry } from '../types.ts';

export const RELIABLE_MATCH_THRESHOLD = 0.80;
export const CLARIFY_MATCH_THRESHOLD = 0.60;

type IntentType =
  | 'price'
  | 'quantity'
  | 'design'
  | 'printing'
  | 'fabric'
  | 'size'
  | 'color'
  | 'sample'
  | 'shipping'
  | 'payment'
  | 'availability'
  | 'complaint'
  | 'order'
  | 'greeting'
  | 'company';

type ProductType =
  | 'tshirt'
  | 'polo'
  | 'hoodie'
  | 'sweatshirt'
  | 'jacket'
  | 'leather_jacket'
  | 'tracksuit'
  | 'jogger'
  | 'short'
  | 'soccer'
  | 'basketball'
  | 'baseball'
  | 'hockey'
  | 'cap_accessory'
  | 'sportswear';

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'can', 'could', 'would', 'will', 'shall', 'should', 'may', 'might',
  'i', 'we', 'you', 'he', 'she', 'it', 'they', 'me', 'us', 'my', 'our', 'your', 'their',
  'to', 'for', 'of', 'in', 'on', 'at', 'by', 'with', 'from', 'about', 'as', 'into',
  'and', 'or', 'but', 'if', 'so', 'that', 'this', 'these', 'those', 'there', 'here',
  'please', 'pls', 'plz', 'tell', 'know', 'want', 'need', 'looking', 'give', 'send',
  'have', 'has', 'had', 'get', 'any', 'some', 'very', 'much', 'many', 'more', 'got',
  'guys', 'hey', 'bro', 'friend', 'sir', 'team', 'just', 'like', 'really', 'also',
]);

const STEM_MAP: Record<string, string> = {
  hoodies: 'hoodie',
  hoody: 'hoodie',
  hoddie: 'hoodie',
  hodie: 'hoodie',
  sweatshirts: 'sweatshirt',
  crewnecks: 'crewneck',
  jumpers: 'sweatshirt',
  jumper: 'sweatshirt',
  jerseys: 'jersey',
  jersy: 'jersey',
  jersies: 'jersey',
  uniforms: 'uniform',
  kits: 'kit',
  footy: 'football',
  tracksuits: 'tracksuit',
  traksuit: 'tracksuit',
  trackies: 'tracksuit',
  trackie: 'tracksuit',
  jackets: 'jacket',
  windbreakers: 'windbreaker',
  joggers: 'jogger',
  sweatpants: 'sweatpant',
  sweatsuits: 'sweatsuit',
  shorts: 'short',
  shirts: 'shirt',
  tshirt: 'tshirt',
  tshirts: 'tshirt',
  tshrt: 'tshirt',
  tshrit: 'tshirt',
  tee: 'tshirt',
  tees: 'tshirt',
  polos: 'polo',
  caps: 'cap',
  hats: 'cap',
  hat: 'cap',
  beanies: 'cap',
  beanie: 'cap',
  socks: 'sock',
  bags: 'bag',
  backpacks: 'bag',
  accessories: 'accessory',
  logos: 'logo',
  designs: 'design',
  mockups: 'mockup',
  artworks: 'artwork',
  labels: 'label',
  tags: 'tag',
  patches: 'patch',
  badges: 'badge',
  crests: 'crest',
  colors: 'color',
  colours: 'color',
  colour: 'color',
  colorways: 'colorway',
  sizes: 'size',
  sizing: 'size',
  measurements: 'measurement',
  charts: 'chart',
  fabrics: 'fabric',
  materials: 'material',
  blends: 'blend',
  cottons: 'cotton',
  inks: 'ink',
  prices: 'price',
  pricing: 'price',
  prise: 'price',
  costs: 'cost',
  costing: 'cost',
  rates: 'rate',
  quotes: 'quote',
  quotations: 'quotation',
  discounts: 'discount',
  samples: 'sample',
  prototypes: 'prototype',
  photos: 'photo',
  pictures: 'picture',
  pics: 'pic',
  countries: 'country',
  states: 'state',
  ships: 'ship',
  shipped: 'ship',
  shipping: 'ship',
  shiping: 'ship',
  shipment: 'shipment',
  shipments: 'shipment',
  delivers: 'deliver',
  delivered: 'deliver',
  delivering: 'deliver',
  delivery: 'deliver',
  delivry: 'deliver',
  parcels: 'parcel',
  cartons: 'carton',
  boxes: 'box',
  packages: 'package',
  manufactures: 'manufacture',
  manufactured: 'manufacture',
  manufacturing: 'manufacture',
  manufacturer: 'manufacture',
  factories: 'factory',
  making: 'make',
  makes: 'make',
  producing: 'produce',
  produces: 'produce',
  supplying: 'supply',
  supplies: 'supply',
  orders: 'order',
  ordered: 'order',
  ordering: 'order',
  reorders: 'reorder',
  pieces: 'piece',
  pcs: 'piece',
  units: 'unit',
  sets: 'set',
  customize: 'custom',
  customise: 'custom',
  customized: 'custom',
  customised: 'custom',
  customizing: 'custom',
  customization: 'custom',
  personalize: 'personalize',
  personalised: 'personalize',
  personalized: 'personalize',
  printing: 'print',
  printed: 'print',
  prints: 'print',
  embroidered: 'embroidery',
  embroider: 'embroidery',
  embroydery: 'embroidery',
  embroidry: 'embroidery',
  sublimated: 'sublimation',
  sublimate: 'sublimation',
  sublimaton: 'sublimation',
  payments: 'pay',
  payment: 'pay',
  paying: 'pay',
  paid: 'pay',
  payoner: 'payoneer',
  payneer: 'payoneer',
  invoices: 'invoice',
  quantities: 'quantity',
  qty: 'quantity',
  qantity: 'quantity',
  min: 'minimum',
  minimums: 'minimum',
  products: 'product',
  items: 'item',
  buying: 'buy',
  buyers: 'buyer',
  located: 'location',
  thanks: 'thank',
  collars: 'collar',
  zippers: 'zipper',
  pockets: 'pocket',
  goalkeepers: 'goalkeeper',
  numbers: 'number',
  names: 'name',
  cuffs: 'cuff',
  waistbands: 'waistband',
  watsapp: 'whatsapp',
  whatsap: 'whatsapp',
  insta: 'instagram',
  ig: 'instagram',
  fb: 'facebook',
  missing: 'miss',
  missed: 'miss',
  shortage: 'miss',
  damaged: 'damage',
  defective: 'defect',
  defects: 'defect',
  returns: 'return',
  refunds: 'refund',
  exchanges: 'exchange',
  arrived: 'arrive',
  received: 'receive',
  updates: 'update',
  status: 'update',
  brands: 'brand',
  certifications: 'certification',
  certified: 'certification',
  certificates: 'certification',
};

const TOKEN_TO_INTENTS: Record<string, IntentType[]> = {
  // Price
  price: ['price'],
  cost: ['price'],
  rate: ['price'],
  quote: ['price'],
  quotation: ['price'],
  discount: ['price'],
  cheap: ['price'],
  cheaper: ['price'],
  expensive: ['price'],
  budget: ['price'],
  usd: ['price'],
  dollar: ['price'],
  dollars: ['price'],
  fee: ['price'],
  charge: ['price'],
  charges: ['price'],
  wholesale: ['price', 'quantity'],

  // Quantity / MOQ
  moq: ['quantity'],
  minimum: ['quantity'],
  quantity: ['quantity'],
  bulk: ['quantity'],
  piece: ['quantity'],
  unit: ['quantity'],
  batch: ['quantity'],
  carton: ['quantity'],

  // Design / Customization / Private label
  custom: ['design'],
  design: ['design'],
  logo: ['design'],
  artwork: ['design'],
  mockup: ['design'],
  techpack: ['design'],
  pack: ['design'],
  label: ['design'],
  tag: ['design'],
  personalize: ['design'],
  brand: ['design'],
  branding: ['design'],
  private: ['design'],
  patch: ['design', 'printing'],
  badge: ['design', 'printing'],

  // Printing & Decoration methods
  ink: ['printing'],
  plastisol: ['printing'],
  puff: ['printing'],
  screen: ['printing'],
  print: ['printing'],
  sublimation: ['printing'],
  dtg: ['printing'],
  dtf: ['printing'],
  vinyl: ['printing'],
  transfer: ['printing'],
  embroidery: ['printing'],
  chenille: ['printing'],
  foil: ['printing'],
  silicone: ['printing'],
  reflective: ['printing'],

  // Fabric / Material / Construction
  fabric: ['fabric'],
  material: ['fabric'],
  gsm: ['fabric'],
  cotton: ['fabric'],
  polyester: ['fabric'],
  fleece: ['fabric'],
  terry: ['fabric'],
  french: ['fabric'],
  spandex: ['fabric'],
  elastane: ['fabric'],
  pique: ['fabric'],
  mesh: ['fabric'],
  interlock: ['fabric'],
  blend: ['fabric'],
  shrink: ['fabric'],
  shrinkage: ['fabric'],
  pill: ['fabric'],
  pilling: ['fabric'],
  heavyweight: ['fabric'],
  lightweight: ['fabric'],
  stitch: ['fabric'],
  stitching: ['fabric'],
  seam: ['fabric'],
  quality: ['fabric'],
  zipper: ['fabric'],

  // Sizing & Fit
  size: ['size'],
  chart: ['size'],
  measurement: ['size'],
  fit: ['size'],
  oversized: ['size'],
  boxy: ['size'],
  slim: ['size'],
  chest: ['size'],
  length: ['size'],
  youth: ['size'],
  adult: ['size'],
  tall: ['size'],
  xxl: ['size'],
  xxxl: ['size'],

  // Colors
  color: ['color'],
  pantone: ['color'],
  shade: ['color'],
  dye: ['color'],
  colorway: ['color'],
  neon: ['color'],

  // Samples & Photos
  sample: ['sample'],
  prototype: ['sample'],
  photo: ['sample'],
  picture: ['sample'],
  pic: ['sample'],
  pps: ['sample'],

  // Shipping & Geography
  ship: ['shipping'],
  shipment: ['shipping'],
  deliver: ['shipping'],
  courier: ['shipping'],
  dhl: ['shipping'],
  fedex: ['shipping'],
  ups: ['shipping'],
  usps: ['shipping'],
  freight: ['shipping'],
  cargo: ['shipping'],
  tracking: ['shipping'],
  track: ['shipping'],
  customs: ['shipping'],
  duty: ['shipping'],
  tariff: ['shipping'],
  usa: ['shipping'],
  uk: ['shipping'],
  canada: ['shipping'],
  europe: ['shipping'],
  eu: ['shipping'],
  germany: ['shipping'],
  france: ['shipping'],
  australia: ['shipping'],
  california: ['shipping'],
  texas: ['shipping'],
  florida: ['shipping'],
  newyork: ['shipping'],
  worldwide: ['shipping'],
  international: ['shipping'],
  abroad: ['shipping'],
  overseas: ['shipping'],

  // Payment
  pay: ['payment'],
  payoneer: ['payment'],
  invoice: ['payment', 'order'],
  wire: ['payment'],
  bank: ['payment'],
  card: ['payment'],
  paypal: ['payment'],
  deposit: ['payment'],
  balance: ['payment'],
  escrow: ['payment'],

  // Availability / Catalog / Blanks
  stock: ['availability'],
  ready: ['availability'],
  available: ['availability'],
  availability: ['availability'],
  catalog: ['availability'],
  catalogue: ['availability'],
  blank: ['availability'],
  blanks: ['availability'],

  // Complaints / Returns
  miss: ['complaint'],
  damage: ['complaint'],
  defect: ['complaint'],
  wrong: ['complaint'],
  mistake: ['complaint'],
  return: ['complaint'],
  refund: ['complaint'],
  exchange: ['complaint'],
  replace: ['complaint'],
  remake: ['complaint'],
  faulty: ['complaint'],
  overdue: ['complaint'],
  crooked: ['complaint'],
  smudge: ['complaint'],
  late: ['complaint'],
  delay: ['complaint'],
  broken: ['complaint'],
  torn: ['complaint'],
  stain: ['complaint'],
  crack: ['complaint'],
  cracking: ['complaint'],
  peeling: ['complaint'],

  // Order & Lead Time
  order: ['order'],
  confirm: ['order'],
  confirmation: ['order'],
  reorder: ['order'],
  update: ['order'],
  progress: ['order'],
  turnaround: ['order'],
  timeline: ['order'],
  whatsapp: ['order'],
  email: ['order'],

  // Greeting
  hello: ['greeting'],
  hi: ['greeting'],
  hey: ['greeting'],
  salam: ['greeting'],
  morning: ['greeting'],
  afternoon: ['greeting'],
  evening: ['greeting'],

  // Company / Factory / Trust / Social
  company: ['company'],
  factory: ['company'],
  sialkot: ['company'],
  salman: ['company'],
  arslan: ['company'],
  legit: ['company'],
  scam: ['company'],
  trust: ['company'],
  guarantee: ['company'],
  instagram: ['company'],
  tiktok: ['company'],
  facebook: ['company'],
  certification: ['company'],
  iso: ['company'],
  bsci: ['company'],
  oeko: ['company'],
};

const PRODUCT_TOKENS: Record<string, ProductType> = {
  shirt: 'tshirt',
  tee: 'tshirt',
  tshirt: 'tshirt',
  polo: 'polo',
  hoodie: 'hoodie',
  sweatshirt: 'sweatshirt',
  crewneck: 'sweatshirt',
  pullover: 'hoodie',
  jacket: 'jacket',
  windbreaker: 'jacket',
  varsity: 'jacket',
  puffer: 'jacket',
  leather: 'leather_jacket',
  tracksuit: 'tracksuit',
  sweatsuit: 'tracksuit',
  jogger: 'jogger',
  sweatpant: 'jogger',
  short: 'short',
  soccer: 'soccer',
  football: 'soccer',
  basketball: 'basketball',
  baseball: 'baseball',
  softball: 'baseball',
  hockey: 'hockey',
  cap: 'cap_accessory',
  sock: 'cap_accessory',
  bag: 'cap_accessory',
  headband: 'cap_accessory',
  accessory: 'cap_accessory',
  sportswear: 'sportswear',
  activewear: 'sportswear',
  gymwear: 'sportswear',
};

const PRODUCT_LABELS: Record<ProductType, { en: string; ur: string }> = {
  tshirt: { en: 'T-shirts', ur: 'ٹی شرٹس' },
  polo: { en: 'polo shirts', ur: 'پولو شرٹس' },
  hoodie: { en: 'hoodies', ur: 'ہوڈیز' },
  sweatshirt: { en: 'sweatshirts', ur: 'سویٹ شرٹس' },
  jacket: { en: 'jackets', ur: 'جیکٹس' },
  leather_jacket: { en: 'leather jackets', ur: 'لیدر جیکٹس' },
  tracksuit: { en: 'tracksuits', ur: 'ٹریک سوٹس' },
  jogger: { en: 'joggers & sweatpants', ur: 'جاگرز / سویٹ پینٹس' },
  short: { en: 'shorts', ur: 'شارٹس' },
  soccer: { en: 'soccer / football kits', ur: 'ساکر / فٹ بال کٹس' },
  basketball: { en: 'basketball uniforms', ur: 'باسکٹ بال یونیفارمز' },
  baseball: { en: 'baseball jerseys', ur: 'بیس بال جرسیز' },
  hockey: { en: 'hockey jerseys', ur: 'ہاکی جرسیز' },
  cap_accessory: { en: 'caps & sportswear accessories', ur: 'کیپس اور اسپورٹس ایکسیسریز' },
  sportswear: { en: 'custom sportswear', ur: 'کسٹم اسپورٹس ویئر' },
};

const CATEGORY_DEFAULT_INTENTS: Partial<Record<string, IntentType[]>> = {
  greeting: ['greeting'],
  company_info: ['company'],
  business_introductions: ['company'],
  pricing_quotation: ['price'],
  pricing_quotations_negotiation: ['price'],
  price_negotiations: ['price'],
  discounts: ['price'],
  moq_wholesale: ['quantity'],
  moq_wholesale_inquiries: ['quantity'],
  product_quantities: ['quantity'],
  bulk_order_quantities: ['quantity'],
  samples: ['sample'],
  samples_design_approvals: ['sample', 'design'],
  shipping_delivery: ['shipping'],
  shipping_tracking_customs: ['shipping'],
  usa_orders: ['shipping'],
  uk_orders: ['shipping'],
  canadian_orders: ['shipping'],
  european_orders: ['shipping'],
  international_buyers_regions: ['shipping'],
  payment_payoneer: ['payment'],
  payment_payoneer_billing: ['payment'],
  order_collection: ['order'],
  order_confirmation_details: ['order'],
  order_placement: ['order'],
  order_changes: ['order'],
  order_updates: ['order'],
  whatsapp_inquiries: ['order'],
  social_media_inquiries: ['company'],
  complaints_returns_support: ['complaint'],
  delivery_complaints: ['complaint'],
  product_complaints: ['complaint'],
  returns_exchanges: ['complaint'],
  delayed_responses: ['complaint', 'order'],
  angry_customers: ['complaint'],
  customer_confusion: ['design'],
  manufacturing_printing_embroidery: ['printing'],
  logo_printing: ['printing'],
  embroidery: ['printing'],
  sublimation_printing: ['printing'],
  custom_designs_logos: ['design'],
  customization: ['design'],
  fabric_sizing: ['fabric', 'size'],
  fabric_types: ['fabric'],
  fabric_quality: ['fabric'],
  fabric_stitching_sizing_edge: ['fabric', 'size'],
  stock_availability: ['availability'],
  availability_general: ['availability'],
  trust_factory_verification: ['company'],
  difficult_questions: ['company', 'price'],
};

const CONCEPT_GROUPS: Record<string, string> = {
  price: 'concept_price',
  cost: 'concept_price',
  rate: 'concept_price',
  quote: 'concept_price',
  quotation: 'concept_price',
  discount: 'concept_price',
  expensive: 'concept_price',
  cheap: 'concept_price',
  budget: 'concept_price',
  usd: 'concept_price',
  dollar: 'concept_price',

  ship: 'concept_shipping',
  deliver: 'concept_shipping',
  freight: 'concept_shipping',
  dispatch: 'concept_shipping',
  courier: 'concept_shipping',
  worldwide: 'concept_shipping',
  international: 'concept_shipping',
  usa: 'concept_shipping',
  uk: 'concept_shipping',
  canada: 'concept_shipping',
  europe: 'concept_shipping',

  pay: 'concept_payment',
  payoneer: 'concept_payment',
  invoice: 'concept_payment',
  deposit: 'concept_payment',

  moq: 'concept_moq',
  minimum: 'concept_moq',
  wholesale: 'concept_moq',
  bulk: 'concept_moq',
  quantity: 'concept_moq',

  stock: 'concept_stock',
  inventory: 'concept_stock',
  warehouse: 'concept_stock',
  blank: 'concept_stock',

  sample: 'concept_sample',
  prototype: 'concept_sample',

  logo: 'concept_custom',
  design: 'concept_custom',
  mockup: 'concept_custom',
  label: 'concept_custom',
  custom: 'concept_custom',

  sublimation: 'concept_printing',
  embroidery: 'concept_printing',
  print: 'concept_printing',
  ink: 'concept_printing',
  plastisol: 'concept_printing',
  dtf: 'concept_printing',
  dtg: 'concept_printing',

  soccer: 'concept_sport_kit',
  football: 'concept_sport_kit',
  basketball: 'concept_sport_kit',
  baseball: 'concept_sport_kit',
  jersey: 'concept_sport_kit',
  uniform: 'concept_sport_kit',
  kit: 'concept_sport_kit',

  hello: 'concept_greet',
  hi: 'concept_greet',
  hey: 'concept_greet',
  salam: 'concept_greet',
  morning: 'concept_greet',
  afternoon: 'concept_greet',
  evening: 'concept_greet',

  miss: 'concept_complaint',
  damage: 'concept_complaint',
  defect: 'concept_complaint',
  refund: 'concept_complaint',
  return: 'concept_complaint',
};

// Truly unsupported non-apparel or unrelated topics force safe team confirmation (< 60%).
const UNVERIFIED_FORCE_FALLBACK_PATTERNS: RegExp[] = [
  /\b(cricket bat|tennis racket|shoes|boots|sneakers|cleats|football boots|footwear|laptop|iphone|ipad|macbook|phone case|tablet|furniture|watches|electronics|mug|mugs|weather|bitcoin|crypto|flight)\b/i,
];

const NORMALIZE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bi['’]m\b/g, 'i am'],
  [/\bwe['’]re\b/g, 'we are'],
  [/\byou['’]re\b/g, 'you are'],
  [/\bwhat['’]s\b/g, 'what is'],
  [/\bwhere['’]s\b/g, 'where is'],
  [/\bhow['’]s\b/g, 'how is'],
  [/\bit['’]s\b/g, 'it is'],
  [/\bthat['’]s\b/g, 'that is'],
  [/\bdon['’]t\b/g, 'do not'],
  [/\bdoesn['’]t\b/g, 'does not'],
  [/\bcan['’]t\b/g, 'can not'],
  [/\bwon['’]t\b/g, 'will not'],
  [/\bwanna\b/g, 'want to'],
  [/\bgonna\b/g, 'going to'],
  [/\btryna\b/g, 'trying to'],
  [/\bgimme\b/g, 'give me'],
  [/\blemme\b/g, 'let me'],
  [/\bkinda\b/g, 'kind of'],
  [/\bneed\s+['’]?em\b/g, 'need them'],
  [/\bship\s+['’]?em\b/g, 'ship them'],
  [/\bmake\s+['’]?em\b/g, 'make them'],
  [/\by['’]?all\b|\byall\b/g, 'you all'],
  [/\bhasn['’]t\b/g, 'has not'],
  [/\bhaven['’]t\b/g, 'have not'],
  [/\bcut\s*n\s*sew\b|\bcut\s*&\s*sew\b/g, 'cut and sew'],
  [/\bdrop\s*shoulder\b/g, 'oversized'],
  [/\bmerch(?:andise)?\b/g, 'apparel custom'],
  [/\bdrip\b|\bfitwear\b/g, 'streetwear'],
  [/\bturnaround\b|\blead\s*time\b|\bhow\s+fast\b|\bhow\s+long\b/g, 'timeline delivery'],
  [/\bpay\s*near\b|\bpay\s*on\s*ear\b|\bpay\s+and\s+near\b|\bpioneer\b/g, 'payoneer'],
  [/\bwho\s*dies\b|\bwho\s*dyes\b|\bhuddie\b/g, 'hoodies'],
  [/\btea\s*shirts?\b|\bt[-\s]?shirts?\b|\btees?\b/g, 'tshirt'],
  [/\bpoll\s*oh\b|\bpole\s*oh\b/g, 'polo'],
  [/\btrack\s*suits?\b|\btrack\s*shoots?\b|\btrex\s*suits?\b|\bsweat\s*suits?\b/g, 'tracksuit'],
  [/\bsweat\s*shirts?\b|\bsweet\s*shirts?\b/g, 'sweatshirt'],
  [/\bsweat\s*pants?\b|\bswat\s*pants?\b/g, 'sweatpant'],
  [/\bgerseys?\b|\bjursys?\b|\bjurseys?\b/g, 'jersey'],
  [/\bvar\s*city\b|\bvarcity\b/g, 'varsity'],
  [/\bsial\s*coat\b|\bsee\s*all\s*coat\b|\bseal\s*coat\b/g, 'sialkot'],
  [/\bsal\s*man\b/g, 'salman'],
  [/\barsa?lan\b/g, 'arslan'],
  [/\bdouble\s*you\s*lord\b/g, 'w lord'],
  [/\bin\s*broidery\b/g, 'embroidery'],
  [/\bsub\s*elimination\b|\bsub\s*limb\s*nation\b|\bsub\s*liminal\b/g, 'sublimation'],
  [/\bsilk\s*screen\b/g, 'screen print'],
  [/\bwhat['’]?s\s+app\b|\bwhats\s+app\b/g, 'whatsapp'],
  [/\btick\s*tock\b|\btik\s*tok\b/g, 'tiktok'],
  [/\bface\s*book\b/g, 'facebook'],
  [/\binsta\s*gram\b/g, 'instagram'],
  [/\bd\s+t\s+f\b/g, 'dtf'],
  [/\bd\s+t\s+g\b/g, 'dtg'],
  [/\b[em]m\s*o\s*q\b|\bem\s+oh\s+cue\b|\bm\s+o\s+q\b/g, 'minimum order quantity moq'],
  [/\bu\.?s\.?a\.?\b|\bunited states\b|\bamerica\b|\bthe states\b|\bus\b/g, 'usa'],
  [/\bu\.?k\.?\b|\bunited kingdom\b|\bengland\b|\bbritain\b/g, 'uk'],
  [/\bcali\b/g, 'california'],
  [/\bnew york\b|\bny\b/g, 'newyork'],
  [/\bu\b/g, 'you'],
  [/\bur\b/g, 'your'],
  [/\br\b/g, 'are'],
  [/\bwat\b|\bwht\b/g, 'what'],
  [/\bmch\b/g, 'much'],
  [/\bmoq\b/g, 'minimum order quantity moq'],
  [/\bqty\b/g, 'quantity'],
  [/\bpcs\b/g, 'pieces'],
  [/\btech pack\b/g, 'techpack'],
];

const FAST_SLANG_GATE =
  /'|’|&|\b(?:wanna|gonna|tryna|gimme|lemme|kinda|need\s+['’]?em|ship\s+['’]?em|make\s+['’]?em|yall|hasn|haven|cut\s*n\s*sew|drop\s*shoulder|merch|merchandise|drip|fitwear|turnaround|lead\s*time|how\s+fast|how\s+long|pay|pioneer|who\s*di|huddie|tea\s*shirt|t[-\s]?shirt|tee|tees|poll\s*oh|pole\s*oh|track\s*s[hu]|trex\s*suit|sweat\s*s|sweet\s*shirt|sweat\s*p|swat\s*p|gersey|jursy|jursey|var\s*city|varcity|sial|see\s*all|seal\s*coat|sal\s*man|arsa?lan|double\s*you\s*lord|in\s*broidery|sub\s*elim|sub\s*limb|sub\s*liminal|silk\s*screen|whats?\s*app|tick\s*tock|tik\s*tok|face\s*book|insta\s*gram|d\s+t\s+[fg]|(?:em\s+oh\s+cue|m\s+o\s+q)|u\.?s\.?a?|usa|us|united\s+states|america|the\s+states|u\.?k|uk|united\s+kingdom|england|britain|cali|new\s*york|ny|u|ur|r|wat|wht|mch|moq|qty|pcs|tech\s*pack)\b/;

export function normalizeEnglishText(input: string): string {
  let text = input.toLowerCase();

  if (FAST_SLANG_GATE.test(text)) {
    for (let i = 0; i < NORMALIZE_REPLACEMENTS.length; i++) {
      const pair = NORMALIZE_REPLACEMENTS[i];
      text = text.replace(pair[0], pair[1]);
    }
  }

  text = text.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  const parts = text.split(' ');
  for (let i = 0; i < parts.length; i++) {
    parts[i] = STEM_MAP[parts[i]] || parts[i];
  }
  return parts.join(' ');
}

function getContentTokens(normalized: string): string[] {
  return normalized
    .split(' ')
    .filter((t) => t.length > 0 && !STOPWORDS.has(t));
}

function getConcepts(tokens: string[]): Set<string> {
  const concepts = new Set<string>();
  for (const t of tokens) {
    if (CONCEPT_GROUPS[t]) {
      concepts.add(CONCEPT_GROUPS[t]);
    }
  }
  return concepts;
}

function detectIntentsAndProducts(
  rawText: string,
  normText: string,
  category?: string
): { intents: Set<IntentType>; products: Set<ProductType> } {
  const intents = new Set<IntentType>();
  const products = new Set<ProductType>();

  // Remove "price tag(s)" before token-level price intent scan so hang-tag entries aren't flagged as price quotes
  const cleanPriceTagNorm = normText.replace(/\bprice tags?\b/g, 'hang tag');

  const tokens = cleanPriceTagNorm.split(' ').filter(Boolean);
  for (const tok of tokens) {
    const mapped = TOKEN_TO_INTENTS[tok];
    if (mapped) {
      for (const intent of mapped) intents.add(intent);
    }
    const prod = PRODUCT_TOKENS[tok];
    if (prod) products.add(prod);
  }

  // Phrase-level intent cues
  if (
    /\b(how much|price range|price of|cost of|charge for|per piece|per unit|unit cost|each cost|how much is|how much are)\b|\$\s*\d+/i.test(
      rawText
    )
  ) {
    intents.add('price');
  }
  if (
    /\b(how many|minimum order|smallest batch|min qty|at least how many)\b|\b\d{1,5}\s*(pieces?|pcs|units?|shirts?|t ?shirts?|tees?|hoodies?|jerseys?|kits?|sets?|tracksuits?)\b/i.test(
      rawText
    )
  ) {
    intents.add('quantity');
  }
  if (/\bt[-\s]?shirt\b/i.test(normText)) {
    products.add('tshirt');
  }
  if (/\bleather\s+(?:[a-z]+\s+){0,2}jackets?\b|\bleather\b/i.test(normText)) {
    products.add('leather_jacket');
    products.delete('jacket');
  }
  if (/\bbaseball caps?\b/i.test(normText)) {
    products.add('cap_accessory');
    products.delete('baseball');
  }
  if (/\b(in stock|ready to ship|ready stock|do you have|do you carry|do you sell|do you make|do you manufacture)\b/i.test(rawText)) {
    intents.add('availability');
  }
  if (/\b(water[- ]?based|plastisol|puff print|screen print|heat press|heat transfer|ink|inks)\b/i.test(rawText)) {
    intents.add('printing');
  }
  if (/\b(how long|lead time|production time|turnaround|place an order|place order|change my order|update my order)\b/i.test(rawText)) {
    intents.add('order');
  }

  if (category && CATEGORY_DEFAULT_INTENTS[category]) {
    for (const cInt of CATEGORY_DEFAULT_INTENTS[category]!) {
      intents.add(cInt);
    }
  }

  return { intents, products };
}

function charBigrams(str: string): string[] {
  const clean = str.replace(/\s+/g, ' ').trim();
  if (clean.length < 2) return [clean];
  const grams: string[] = [];
  for (let i = 0; i < clean.length - 1; i++) {
    grams.push(clean.slice(i, i + 2));
  }
  return grams;
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const gramsA = charBigrams(a);
  const gramsB = charBigrams(b);
  const counts = new Map<string, number>();
  for (const g of gramsA) counts.set(g, (counts.get(g) || 0) + 1);
  let overlap = 0;
  for (const g of gramsB) {
    const c = counts.get(g) || 0;
    if (c > 0) {
      overlap++;
      counts.set(g, c - 1);
    }
  }
  return (2 * overlap) / (gramsA.length + gramsB.length);
}

function wordBigrams(tokens: string[]): string[] {
  if (tokens.length < 2) return tokens;
  const pairs: string[] = [];
  for (let i = 0; i < tokens.length - 1; i++) {
    pairs.push(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return pairs;
}

function setOverlapRatioFast(
  listA: string[],
  setB: Set<string>
): { jaccard: number; recallA: number; recallB: number } {
  if (listA.length === 0 || setB.size === 0) return { jaccard: 0, recallA: 0, recallB: 0 };
  const setA = new Set(listA);
  let common = 0;
  for (const item of setA) {
    if (setB.has(item)) common++;
  }
  const union = setA.size + setB.size - common;
  return {
    jaccard: common / union,
    recallA: common / setA.size,
    recallB: common / setB.size,
  };
}

function fuzzyTokenCoverage(tokensA: string[], tokensBList: string[], tokensBSet: Set<string>): number {
  if (tokensA.length === 0 || tokensBList.length === 0) return 0;
  let matched = 0;
  for (const a of tokensA) {
    if (tokensBSet.has(a)) {
      matched += 1;
    } else if (/^\d+$/.test(a) && tokensBList.some((b) => /^\d+$/.test(b))) {
      // Different quantity numbers (e.g. 50 vs 100) still match structurally
      matched += 0.75;
    } else if (a.length >= 4) {
      for (const b of tokensBList) {
        if (b.length >= 4 && Math.abs(a.length - b.length) <= 2 && diceSimilarity(a, b) >= 0.80) {
          matched += 0.85;
          break;
        }
      }
    }
  }
  return matched / tokensA.length;
}

interface IndexedPhrase {
  raw: string;
  norm: string;
  tokens: string[];
}

interface IndexedEntry {
  index: number;
  entry: SalesLibraryEntry;
  excludeNorms: string[];
  phrases: IndexedPhrase[];
  keywords: Array<{ raw: string; norm: string }>;
  entryIntents: Set<IntentType>;
  entryProducts: Set<ProductType>;
}

interface LibrarySearchIndex {
  entries: IndexedEntry[];
  exactNormMap: Map<string, { entryIdx: number; rawPhrase: string }>;
  tokenToEntries: Map<string, number[]>;
  conceptToEntries: Map<string, number[]>;
  intentProductBuckets: Map<string, number[]>;
  vocabTokens: string[];
}

const LIBRARY_INDEX_CACHE = new WeakMap<SalesLibraryEntry[], LibrarySearchIndex>();

function addPosting(map: Map<string, number[]>, key: string, entryIdx: number) {
  let list = map.get(key);
  if (!list) {
    list = [entryIdx];
    map.set(key, list);
  } else if (list[list.length - 1] !== entryIdx) {
    list.push(entryIdx);
  }
}

const SIMPLE_LOWER_ALPHA = /^[a-z0-9]{3,}$/;
const SPECIAL_SHORT_NORM = new Set(['usa', 'moq', 'qty', 'pcs', 'tee', 'tees', 'ny', 'wat', 'wht', 'mch']);

function indexSingleEntry(
  entry: SalesLibraryEntry,
  entryIdx: number,
  exactNormMap: Map<string, { entryIdx: number; rawPhrase: string }>,
  tokenToEntries: Map<string, number[]>,
  conceptToEntries: Map<string, number[]>,
  intentProductBuckets: Map<string, number[]>
): IndexedEntry {
  const rawPhrases = [
    entry.customerEnglish,
    ...entry.alternatives,
    ...(entry.asrVariations ?? []),
  ];
  const phrases: IndexedPhrase[] = [];
  for (let pIdx = 0; pIdx < rawPhrases.length; pIdx++) {
    const raw = rawPhrases[pIdx];
    const norm = normalizeEnglishText(raw);
    if (!norm) continue;
    if (!exactNormMap.has(norm)) {
      exactNormMap.set(norm, { entryIdx, rawPhrase: raw });
    }
    const content = getContentTokens(norm);
    const tokensB = content.length > 0 ? content : norm.split(' ');
    const uniqueTokensB = Array.from(new Set(tokensB));

    for (const t of uniqueTokensB) addPosting(tokenToEntries, t, entryIdx);
    for (const c of getConcepts(content)) addPosting(conceptToEntries, c, entryIdx);

    phrases.push({
      raw,
      norm,
      tokens: uniqueTokensB,
    });
  }

  const keywords: Array<{ raw: string; norm: string }> = [];
  for (let kIdx = 0; kIdx < entry.keywords.length; kIdx++) {
    const raw = entry.keywords[kIdx];
    const norm =
      SIMPLE_LOWER_ALPHA.test(raw) && !SPECIAL_SHORT_NORM.has(raw)
        ? STEM_MAP[raw] || raw
        : normalizeEnglishText(raw);
    if (!norm) continue;
    keywords.push({ raw, norm });
    if (norm.indexOf(' ') === -1) {
      if (!STOPWORDS.has(norm)) addPosting(tokenToEntries, norm, entryIdx);
    } else {
      for (const kt of norm.split(' ')) {
        if (kt && !STOPWORDS.has(kt)) addPosting(tokenToEntries, kt, entryIdx);
      }
    }
  }

  // Index intents ONLY from customer phrases, keywords, and category (not follow-up words inside assistant reply!)
  const combinedCustomerRaw = `${entry.customerEnglish} ${entry.alternatives.join(' ')} ${entry.keywords.join(' ')}`;
  const combinedCustomerNorm =
    phrases.map((p) => p.norm).join(' ') + ' ' + keywords.map((k) => k.norm).join(' ');
  const { intents: entryIntents, products: entryProducts } = detectIntentsAndProducts(
    combinedCustomerRaw,
    combinedCustomerNorm,
    entry.category
  );

  for (const intent of entryIntents) {
    addPosting(intentProductBuckets, `${intent}|*`, entryIdx);
    for (const prod of entryProducts) {
      addPosting(intentProductBuckets, `${intent}|${prod}`, entryIdx);
    }
  }
  for (const prod of entryProducts) {
    addPosting(intentProductBuckets, `*|${prod}`, entryIdx);
  }

  const excludeNorms = (entry.excludeKeywords || [])
    .map((kw) => normalizeEnglishText(kw))
    .filter(Boolean);

  return {
    index: entryIdx,
    entry,
    excludeNorms,
    phrases,
    keywords,
    entryIntents,
    entryProducts,
  };
}

function getIndexedLibrary(library: SalesLibraryEntry[]): LibrarySearchIndex {
  const cached = LIBRARY_INDEX_CACHE.get(library);
  if (cached) return cached;

  const exactNormMap = new Map<string, { entryIdx: number; rawPhrase: string }>();
  const tokenToEntries = new Map<string, number[]>();
  const conceptToEntries = new Map<string, number[]>();
  const intentProductBuckets = new Map<string, number[]>();

  const entries: IndexedEntry[] = library.map((entry, entryIdx) =>
    indexSingleEntry(
      entry,
      entryIdx,
      exactNormMap,
      tokenToEntries,
      conceptToEntries,
      intentProductBuckets
    )
  );

  const vocabTokens = Array.from(tokenToEntries.keys()).filter((t) => t.length >= 3);

  const indexObj: LibrarySearchIndex = {
    entries,
    exactNormMap,
    tokenToEntries,
    conceptToEntries,
    intentProductBuckets,
    vocabTokens,
  };
  LIBRARY_INDEX_CACHE.set(library, indexObj);
  return indexObj;
}

export async function prewarmLibraryIndexAsync(
  library: SalesLibraryEntry[],
  batchSize = 2000
): Promise<void> {
  if (LIBRARY_INDEX_CACHE.has(library)) return;

  const exactNormMap = new Map<string, { entryIdx: number; rawPhrase: string }>();
  const tokenToEntries = new Map<string, number[]>();
  const conceptToEntries = new Map<string, number[]>();
  const intentProductBuckets = new Map<string, number[]>();
  const entries: IndexedEntry[] = new Array(library.length);

  for (let start = 0; start < library.length; start += batchSize) {
    const end = Math.min(library.length, start + batchSize);
    for (let idx = start; idx < end; idx++) {
      entries[idx] = indexSingleEntry(
        library[idx],
        idx,
        exactNormMap,
        tokenToEntries,
        conceptToEntries,
        intentProductBuckets
      );
    }
    if (end < library.length) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const vocabTokens = Array.from(tokenToEntries.keys()).filter((t) => t.length >= 3);
  LIBRARY_INDEX_CACHE.set(library, {
    entries,
    exactNormMap,
    tokenToEntries,
    conceptToEntries,
    intentProductBuckets,
    vocabTokens,
  });
}

function collectCandidateIndices(
  userTokensA: string[],
  userConceptsArr: string[],
  userIntents: Set<IntentType>,
  userProducts: Set<ProductType>,
  rawQuery: string,
  searchIndex: LibrarySearchIndex,
  maxCandidates = 80
): number[] {
  const total = searchIndex.entries.length;
  if (total <= maxCandidates) {
    return searchIndex.entries.map((x) => x.index);
  }

  const candidateHits = new Map<number, number>();
  const highFreqCutoff = total > 2000 ? Math.max(4000, Math.floor(total * 0.25)) : total;

  // 1. Starter curated entries (first 105) always remain reachable if high-signal product/intent overlaps
  const activeIntents = Array.from(userIntents).filter((i) => i !== 'greeting');
  if (activeIntents.length > 0 && userProducts.size > 0) {
    for (const intent of activeIntents) {
      for (const prod of userProducts) {
        const list = searchIndex.intentProductBuckets.get(`${intent}|${prod}`);
        if (list) {
          const cap = Math.min(list.length, 400);
          for (let i = 0; i < cap; i++) {
            const idx = list[i];
            candidateHits.set(idx, (candidateHits.get(idx) || 0) + 12);
          }
        }
      }
    }
  } else if (userProducts.size > 0) {
    for (const prod of userProducts) {
      const list = searchIndex.intentProductBuckets.get(`*|${prod}`);
      if (list) {
        const cap = Math.min(list.length, 300);
        for (let i = 0; i < cap; i++) {
          const idx = list[i];
          candidateHits.set(idx, (candidateHits.get(idx) || 0) + 8);
        }
      }
    }
  } else {
    for (const intent of activeIntents) {
      const list = searchIndex.intentProductBuckets.get(`${intent}|*`);
      if (list) {
        const cap = Math.min(list.length, 300);
        for (let i = 0; i < cap; i++) {
          const idx = list[i];
          candidateHits.set(idx, (candidateHits.get(idx) || 0) + 6);
        }
      }
    }
  }

  // 2. Sort tokens rarest-first (IDF priority) so high-discriminating terms dominate
  const tokenLists = userTokensA
    .map((t) => ({
      token: t,
      list: searchIndex.tokenToEntries.get(t),
    }))
    .filter((x): x is { token: string; list: number[] } => Boolean(x.list && x.list.length > 0))
    .sort((a, b) => a.list.length - b.list.length);

  for (const { token, list } of tokenLists) {
    const isVeryCommon = list.length > highFreqCutoff && candidateHits.size >= 30;
    if (isVeryCommon) continue;
    const weight = list.length < 500 ? 7 : list.length < 3000 ? 5 : 3;
    const cap = Math.min(list.length, 1500);
    for (let i = 0; i < cap; i++) {
      const idx = list[i];
      candidateHits.set(idx, (candidateHits.get(idx) || 0) + weight);
    }
    if (token === 'shirt' || token === 'tshirt') {
      const altList = searchIndex.tokenToEntries.get(token === 'shirt' ? 'tshirt' : 'shirt');
      if (altList) {
        const altCap = Math.min(altList.length, 800);
        for (let i = 0; i < altCap; i++) {
          const idx = altList[i];
          candidateHits.set(idx, (candidateHits.get(idx) || 0) + 3);
        }
      }
    }
  }

  for (const c of userConceptsArr) {
    const list = searchIndex.conceptToEntries.get(c);
    if (list && (list.length <= highFreqCutoff || candidateHits.size < 25)) {
      const cap = Math.min(list.length, 600);
      for (let i = 0; i < cap; i++) {
        const idx = list[i];
        candidateHits.set(idx, (candidateHits.get(idx) || 0) + 3);
      }
    }
  }

  // 3. Fast vocabulary fuzzy expansion when customer misspellings yield few exact tokens
  if (candidateHits.size < 20) {
    for (const ut of userTokensA) {
      if (ut.length < 4 || searchIndex.tokenToEntries.has(ut)) continue;
      for (const vt of searchIndex.vocabTokens) {
        if (Math.abs(ut.length - vt.length) <= 2 && diceSimilarity(ut, vt) >= 0.78) {
          const list = searchIndex.tokenToEntries.get(vt);
          if (list) {
            const cap = Math.min(list.length, 120);
            for (let i = 0; i < cap; i++) {
              const idx = list[i];
              candidateHits.set(idx, (candidateHits.get(idx) || 0) + 4);
            }
          }
        }
      }
    }
  }

  // Always include top starter matches if query has contact details
  if (/\S+@\S+\.\S+/.test(rawQuery) || /\+?\d[\d\s-]{6,}/.test(rawQuery)) {
    const contactIdx = searchIndex.entries.findIndex((x) => x.entry.id === 'WL-0016');
    if (contactIdx >= 0) candidateHits.set(contactIdx, 200);
  }

  // Always score curated WL-0001..WL-0105 core intents that overlap at all so handcrafted nuanced answers compete fairly
  const starterCap = Math.min(105, total);
  for (let sIdx = 0; sIdx < starterCap; sIdx++) {
    if (!candidateHits.has(sIdx)) {
      const starter = searchIndex.entries[sIdx];
      let starterBoost = 0;
      for (const ui of activeIntents) {
        if (starter.entryIntents.has(ui)) starterBoost += 4;
      }
      for (const up of userProducts) {
        if (starter.entryProducts.has(up)) starterBoost += 5;
      }
      if (starterBoost > 0) candidateHits.set(sIdx, starterBoost);
    }
  }

  return Array.from(candidateHits.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxCandidates)
    .map(([idx]) => idx);
}

function scoreCandidatePhrase(
  userNorm: string,
  userTokensA: string[],
  userWordBigrams: string[],
  userConceptsArr: string[],
  cand: IndexedPhrase
): { score: number; isExact: boolean } {
  if (userNorm === cand.norm) return { score: 1.0, isExact: true };

  // Compute sets lazily only for top ~80 shortlisted entries (sub-0.5ms total)
  const candTokenSet = new Set(cand.tokens);
  const { jaccard, recallA, recallB } = setOverlapRatioFast(userTokensA, candTokenSet);
  const fuzzyRecallA =
    recallA >= 0.99 ? recallA : Math.max(recallA, fuzzyTokenCoverage(userTokensA, cand.tokens, candTokenSet));

  const candWordBigramsSet = new Set(wordBigrams(cand.norm.split(' ')));
  const bigramOverlap = setOverlapRatioFast(userWordBigrams, candWordBigramsSet).jaccard;

  const candConcepts = getConcepts(cand.tokens);
  const conceptOverlap =
    userConceptsArr.length > 0 && candConcepts.size > 0
      ? setOverlapRatioFast(userConceptsArr, candConcepts).recallB
      : 0;

  const fuzzy = diceSimilarity(userNorm, cand.norm);

  const containsBonus =
    Math.min(userNorm.length, cand.norm.length) >= 6 &&
    (userNorm.includes(cand.norm) || cand.norm.includes(userNorm))
      ? 0.14
      : 0;

  const combined =
    jaccard * 0.25 +
    fuzzyRecallA * 0.34 +
    recallB * 0.16 +
    fuzzy * 0.11 +
    bigramOverlap * 0.08 +
    conceptOverlap * 0.06 +
    containsBonus;

  return { score: Math.min(0.96, combined), isExact: false };
}

const STRONG_TRANSACTIONAL_INTENTS: IntentType[] = [
  'price',
  'quantity',
  'shipping',
  'payment',
  'sample',
  'size',
  'fabric',
  'printing',
  'complaint',
  'color',
];

function computeIntentAndProductAdjustment(
  userIntents: Set<IntentType>,
  userProducts: Set<ProductType>,
  entryIntents: Set<IntentType>,
  entryProducts: Set<ProductType>,
  bestPhraseScore: number
): { adjustment: number; intentCompatible: boolean; capScore: number } {
  const activeUserIntents = Array.from(userIntents).filter((i) => i !== 'greeting');
  const activeTransactional = activeUserIntents.filter((i) =>
    STRONG_TRANSACTIONAL_INTENTS.includes(i)
  );

  let sharedIntentsCount = 0;
  for (const ui of activeUserIntents) {
    if (entryIntents.has(ui)) sharedIntentsCount++;
  }

  let sharedTransactional = 0;
  for (const ti of activeTransactional) {
    if (entryIntents.has(ti)) sharedTransactional++;
  }

  // Hard guard: if user asks a clear transactional question (e.g. quantity, price, shipping, payment, size, fabric)
  // and the candidate entry has ZERO shared transactional intent (e.g. a printing-ink entry when user asked quantity),
  // prevent high score purely on shared garment word like "t shirt".
  if (activeTransactional.length > 0 && sharedTransactional === 0) {
    return {
      adjustment: -0.26,
      intentCompatible: false,
      capScore: 0.54,
    };
  }

  // Partial intent guard: e.g. user asks "50 custom designed t-shirts" (quantity + design)
  // and candidate is printing-only (no quantity intent at all) -> forbid reliable 80%+ match.
  if (
    userIntents.has('quantity') &&
    !entryIntents.has('quantity') &&
    entryIntents.has('printing')
  ) {
    return {
      adjustment: -0.24,
      intentCompatible: false,
      capScore: 0.56,
    };
  }

  if (
    userIntents.has('price') &&
    !entryIntents.has('price') &&
    (entryIntents.has('printing') || entryIntents.has('fabric') || entryIntents.has('size'))
  ) {
    return {
      adjustment: -0.22,
      intentCompatible: false,
      capScore: 0.58,
    };
  }

  if (
    userIntents.has('complaint') &&
    !entryIntents.has('complaint') &&
    entryIntents.has('shipping')
  ) {
    return {
      adjustment: -0.22,
      intentCompatible: false,
      capScore: 0.58,
    };
  }

  // Product alignment check
  let productBonus = 0;
  if (userProducts.size > 0 && entryProducts.size > 0) {
    let sharedProd = 0;
    for (const p of userProducts) {
      if (entryProducts.has(p)) sharedProd++;
    }
    if (sharedProd > 0) {
      productBonus = 0.08;
    } else if (!entryProducts.has('sportswear')) {
      // Different specific product (e.g. user asks T-shirts, entry is strictly about leather jackets)
      return {
        adjustment: -0.20,
        intentCompatible: false,
        capScore: 0.58,
      };
    }
  } else if (userProducts.size > 0 && entryProducts.size === 0) {
    // Generic entry matching a product-specific query gets slightly lower priority than product-specific entry
    productBonus = -0.02;
  }

  let intentBonus = 0;
  if (activeUserIntents.length > 0 && bestPhraseScore >= 0.28) {
    const intentRecall = sharedIntentsCount / activeUserIntents.length;
    intentBonus = intentRecall * 0.25 + (sharedTransactional > 0 ? 0.08 : 0);
  }

  return {
    adjustment: intentBonus + productBonus,
    intentCompatible: true,
    capScore: 0.96,
  };
}

function scoreEntry(
  userRaw: string,
  userNorm: string,
  userContent: string[],
  userTokensA: string[],
  userWordBigrams: string[],
  userConceptsArr: string[],
  userIntents: Set<IntentType>,
  userProducts: Set<ProductType>,
  item: IndexedEntry
): { score: number; bestPhrase: string; matchedKeywords: string[]; intentCompatible: boolean } {
  const { entry } = item;
  if (item.excludeNorms.some((kwNorm) => userNorm.includes(kwNorm))) {
    return { score: 0, bestPhrase: entry.customerEnglish, matchedKeywords: [], intentCompatible: false };
  }

  let bestPhrase = entry.customerEnglish;
  let bestPhraseScore = 0;
  let hasExact = false;

  for (const cand of item.phrases) {
    const res = scoreCandidatePhrase(
      userNorm,
      userTokensA,
      userWordBigrams,
      userConceptsArr,
      cand
    );
    if (res.score > bestPhraseScore) {
      bestPhraseScore = res.score;
      bestPhrase = cand.raw;
      hasExact = res.isExact;
    }
  }

  const matchedKeywords: string[] = [];
  for (const kw of item.keywords) {
    if (
      userNorm.includes(kw.norm) ||
      userContent.some((t) => t === kw.norm || (t.length >= 4 && diceSimilarity(t, kw.norm) >= 0.85))
    ) {
      matchedKeywords.push(kw.raw);
    }
  }

  const { adjustment, intentCompatible, capScore } = computeIntentAndProductAdjustment(
    userIntents,
    userProducts,
    item.entryIntents,
    item.entryProducts,
    bestPhraseScore
  );

  if (hasExact && intentCompatible) {
    return { score: 0.99, bestPhrase, matchedKeywords, intentCompatible: true };
  }

  const kwCoverage =
    entry.keywords.length > 0 ? matchedKeywords.length / entry.keywords.length : 0;
  const keywordScore =
    matchedKeywords.length === 0
      ? 0
      : Math.min(1, 0.32 + kwCoverage * 0.48 + Math.min(matchedKeywords.length, 3) * 0.08);

  const hasContactInfo = /\S+@\S+\.\S+/.test(userRaw) || /\+?\d[\d\s-]{6,}/.test(userRaw);
  const contactBoost =
    (entry.category === 'order_collection' || entry.category === 'order_confirmation_details') &&
    hasContactInfo
      ? 0.20
      : 0;

  // Calibrated combination:
  // Good paraphrases with aligned intent + keywords land in 0.80 - 0.96;
  // Partial / underspecified queries land in 0.60 - 0.79 (clarify);
  // Weak / intent-mismatched queries drop below 0.60 (safe team fallback).
  const rawScore =
    bestPhraseScore * 0.68 +
    keywordScore * 0.24 +
    adjustment +
    contactBoost;

  const clamped = Math.max(0, Math.min(capScore, rawScore));

  return { score: clamped, bestPhrase, matchedKeywords, intentCompatible };
}

function buildClarifyingQuestion(
  cleanRaw: string,
  userIntents: Set<IntentType>,
  userProducts: Set<ProductType>,
  topCandidate: SalesLibraryEntry | null
): { english: string; urdu: string; customerUrdu: string } {
  const firstProduct = Array.from(userProducts)[0];
  const prodLabel = firstProduct ? PRODUCT_LABELS[firstProduct] : null;
  const prodEn = prodLabel ? prodLabel.en : 'items';
  const prodUr = prodLabel ? prodLabel.ur : 'مصنوعات';

  if (userIntents.has('quantity') || userIntents.has('price')) {
    return {
      english: `To help you accurately with ${prodEn}, could you clarify whether you need a price quote, minimum order quantity details, or custom logo design options first?`,
      urdu: `${prodUr} کے حوالے سے درست رہنمائی کے لیے براہِ کرم وضاحت کریں کہ آپ کو پہلے قیمت کا تخمینہ، کم از کم آرڈر کی مقدار (MOQ) یا کسٹم لوگو ڈیزائن کی تفصیلات چاہئیں؟`,
      customerUrdu: `گاہک ${prodUr} کی مقدار، قیمت یا ڈیزائن کے بارے میں پوچھ رہا ہے — مزید وضاحت طلب کی گئی۔`,
    };
  }

  if (userIntents.has('design') || userIntents.has('printing') || userIntents.has('fabric')) {
    return {
      english: `Could you clarify what you would like to confirm for your ${prodEn}—fabric weight/material, printing or embroidery method, or your logo and sizing details?`,
      urdu: `براہِ کرم وضاحت کریں کہ آپ اپنی ${prodUr} کے لیے فیبرک، پرنٹنگ/ایمبرائیڈری کے طریقے، یا لوگو اور سائز کی تفصیلات میں سے کیا جاننا چاہتے ہیں؟`,
      customerUrdu: `گاہک ${prodUr} کے ڈیزائن، پرنٹنگ یا فیبرک کے بارے میں پوچھ رہا ہے — مختصر وضاحت طلب کی گئی۔`,
    };
  }

  if (userIntents.has('shipping') || userIntents.has('order')) {
    return {
      english: `Could you share your destination country and which product you are planning to order so I can guide you clearly—or let me confirm exact details with our team?`,
      urdu: `براہِ کرم اپنا ملک اور مطلوبہ پروڈکٹ بتا دیں تاکہ میں آپ کی بہتر رہنمائی کر سکوں، یا ہماری ٹیم درست تفصیلات کی تصدیق کر سکے؟`,
      customerUrdu: `گاہک آرڈر یا شپنگ کے بارے میں پوچھ رہا ہے — ملک اور پروڈکٹ کی وضاحت طلب کی گئی۔`,
    };
  }

  if (prodLabel) {
    return {
      english: `Sure—are you looking for pricing, bulk order quantities, custom logos, or fabric and sizing details for ${prodEn}?`,
      urdu: `جی ضرور — کیا آپ ${prodUr} کی قیمت، ہول سیل مقدار، کسٹم لوگو، یا فیبرک اور سائز کی تفصیلات جاننا چاہتے ہیں؟`,
      customerUrdu: `گاہک ${prodUr} کے بارے میں عمومی سوال پوچھ رہا ہے — مخصوص ضرورت کی وضاحت طلب کی گئی۔`,
    };
  }

  const fallbackTopicHint = topCandidate ? '' : '';
  void fallbackTopicHint;

  return {
    english: `Could you share a little more detail about what you need—such as the product type, custom logo/printing option, or your destination country?`,
    urdu: `براہِ کرم اپنی ضرورت کے بارے میں تھوڑی مزید وضاحت بتائیں—مثلاً کون سی پروڈکٹ، کسٹم لوگو/پرنٹنگ یا کس ملک میں ڈلیوری درکار ہے؟`,
    customerUrdu: `گاہک کا پیغام ("${cleanRaw}") مزید وضاحت کا متقاضی ہے تاکہ درست رہنمائی کی جا سکے۔`,
  };
}

export function matchCustomerInput(
  customerInput: string,
  library: SalesLibraryEntry[] = STARTER_SALES_LIBRARY
): MatchResult {
  const cleanRaw = customerInput.trim();
  if (!cleanRaw) {
    return {
      matched: false,
      isFallback: true,
      matchTier: 'fallback',
      confidence: 0,
      entryId: null,
      category: 'fallback',
      matchedPhrase: null,
      matchedKeywords: [],
      responseEnglish: FALLBACK_RESPONSE_ENGLISH,
      responseUrdu: FALLBACK_RESPONSE_URDU,
      customerUrduTranslation: '',
    };
  }

  if (UNVERIFIED_FORCE_FALLBACK_PATTERNS.some((re) => re.test(cleanRaw))) {
    return {
      matched: false,
      isFallback: true,
      matchTier: 'fallback',
      confidence: 25,
      entryId: null,
      category: 'fallback',
      matchedPhrase: null,
      matchedKeywords: [],
      responseEnglish: FALLBACK_RESPONSE_ENGLISH,
      responseUrdu: FALLBACK_RESPONSE_URDU,
      customerUrduTranslation: `گاہک نے غیر دستیاب یا مختلف آئٹم کے بارے میں پوچھا ("${cleanRaw}") — ٹیم سے تصدیق درکار ہے۔`,
    };
  }

  const userNorm = normalizeEnglishText(cleanRaw);
  const searchIndex = getIndexedLibrary(library);

  // O(1) exact normalized phrase lookup
  const exactHit = searchIndex.exactNormMap.get(userNorm);
  if (exactHit) {
    const exactItem = searchIndex.entries[exactHit.entryIdx];
    const excluded = exactItem.excludeNorms.some((kw) => userNorm.includes(kw));
    if (!excluded) {
      const userContentExact = getContentTokens(userNorm);
      const matchedKeywords = exactItem.keywords
        .filter(
          (kw) =>
            userNorm.includes(kw.norm) ||
            userContentExact.some((t) => t === kw.norm || (t.length >= 4 && diceSimilarity(t, kw.norm) >= 0.85))
        )
        .map((k) => k.raw);
      return {
        matched: true,
        isFallback: false,
        matchTier: 'reliable',
        confidence: 99,
        entryId: exactItem.entry.id,
        category: exactItem.entry.category,
        matchedPhrase: exactHit.rawPhrase,
        matchedKeywords,
        responseEnglish: exactItem.entry.approvedResponseEnglish,
        responseUrdu: exactItem.entry.responseUrdu,
        customerUrduTranslation: exactItem.entry.customerInputUrduHint,
      };
    }
  }

  // Strip optional leading greeting/polite filler when substantial product/business intent follows
  const strippedGreetingRaw = cleanRaw
    .replace(
      /^(hi|hello|hey|good morning|good afternoon|good evening|salam|assalam o alaikum)[,!.\s]+(there[,!.\s]+)?((can|could|would) you (please )?(help me|tell me|assist me)( with)?\s+|i want to\s+|i need to\s+|quick question[,:\s]+)?/i,
      ''
    )
    .trim();
  const strippedNorm =
    strippedGreetingRaw.length >= 4 && strippedGreetingRaw.length < cleanRaw.length
      ? normalizeEnglishText(strippedGreetingRaw)
      : '';
  const strippedContent = strippedNorm ? getContentTokens(strippedNorm) : [];
  const effectiveNorm = strippedContent.length >= 2 ? strippedNorm : userNorm;
  const effectiveRaw = strippedContent.length >= 2 ? strippedGreetingRaw : cleanRaw;

  const userContent = getContentTokens(effectiveNorm);
  const userTokensA = userContent.length > 0 ? userContent : effectiveNorm.split(' ');
  const userWordBigrams = wordBigrams(effectiveNorm.split(' '));
  const userConcepts = getConcepts(userContent);
  const userConceptsArr = Array.from(userConcepts);
  const { intents: userIntents, products: userProducts } = detectIntentsAndProducts(
    effectiveRaw,
    effectiveNorm
  );

  // Fast composite + IDF-ranked candidate harvesting across up to 50,000+ entries
  const candidateIndices = collectCandidateIndices(
    userTokensA,
    userConceptsArr,
    userIntents,
    userProducts,
    cleanRaw,
    searchIndex,
    80
  );

  let topEntry: SalesLibraryEntry | null = null;
  let topScore = 0;
  let topPhrase = '';
  let topKeywords: string[] = [];
  let topIntentCompatible = false;

  for (const idx of candidateIndices) {
    const item = searchIndex.entries[idx];
    const res = scoreEntry(
      effectiveRaw,
      effectiveNorm,
      userContent,
      userTokensA,
      userWordBigrams,
      userConceptsArr,
      userIntents,
      userProducts,
      item
    );
    if (res.score > topScore) {
      topScore = res.score;
      topEntry = item.entry;
      topPhrase = res.bestPhrase;
      topKeywords = res.matchedKeywords;
      topIntentCompatible = res.intentCompatible;
    }
  }

  const confidence = Math.round(topScore * 100);

  // Tier 1: 80% or above AND intent-compatible -> Reliable direct answer
  if (topEntry && confidence >= 80 && topIntentCompatible) {
    const tier: MatchConfidenceTier = 'reliable';
    return {
      matched: true,
      isFallback: false,
      matchTier: tier,
      confidence,
      entryId: topEntry.id,
      category: topEntry.category,
      matchedPhrase: topPhrase,
      matchedKeywords: topKeywords,
      responseEnglish: topEntry.approvedResponseEnglish,
      responseUrdu: topEntry.responseUrdu,
      customerUrduTranslation: topEntry.customerInputUrduHint,
    };
  }

  // Tier 2: 60% to 79% (with compatible intent) -> Ask short clarifying question, do NOT mark reliable
  if (topEntry && confidence >= 60 && topIntentCompatible) {
    const clarify = buildClarifyingQuestion(cleanRaw, userIntents, userProducts, topEntry);
    const tier: MatchConfidenceTier = 'clarify';
    return {
      matched: false,
      isFallback: false,
      matchTier: tier,
      confidence,
      entryId: topEntry.id,
      category: topEntry.category,
      matchedPhrase: topPhrase,
      matchedKeywords: topKeywords,
      responseEnglish: clarify.english,
      responseUrdu: clarify.urdu,
      customerUrduTranslation: clarify.customerUrdu,
    };
  }

  // Tier 3: Below 60% OR intent mismatch -> Safe team confirmation fallback
  const fallbackTier: MatchConfidenceTier = 'fallback';
  return {
    matched: false,
    isFallback: true,
    matchTier: fallbackTier,
    confidence: topIntentCompatible ? confidence : Math.min(confidence, 54),
    entryId: null,
    category: 'fallback',
    matchedPhrase: null,
    matchedKeywords: [],
    responseEnglish: FALLBACK_RESPONSE_ENGLISH,
    responseUrdu: FALLBACK_RESPONSE_URDU,
    customerUrduTranslation: `گاہک کا پیغام ("${cleanRaw}") — درست اور تصدیق شدہ جواب کے لیے ٹیم سے تصدیق کی سفارش کی گئی۔`,
  };
}

export function retrieveRelevantLibraryFacts(
  customerInput: string,
  library: SalesLibraryEntry[] = STARTER_SALES_LIBRARY,
  limit = 3
): Array<{ entry: SalesLibraryEntry; confidence: number }> {
  const cleanRaw = customerInput.trim();
  if (!cleanRaw || UNVERIFIED_FORCE_FALLBACK_PATTERNS.some((re) => re.test(cleanRaw))) {
    return [];
  }

  const subClauses = cleanRaw
    .split(/(?:[?;!]+|\s*,\s*(?:and\s+|also\s+)?|\s+\band\s+(?:also\s+)?|\s+\balso\s+|\s+\bplus\s+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
  const segments = subClauses.length > 1 ? [cleanRaw, ...subClauses] : [cleanRaw];

  const searchIndex = getIndexedLibrary(library);
  const bestByEntryId = new Map<string, { entry: SalesLibraryEntry; confidence: number }>();

  for (const seg of segments) {
    const userNorm = normalizeEnglishText(seg);
    if (!userNorm) continue;
    const userContent = getContentTokens(userNorm);
    const userTokensA = userContent.length > 0 ? userContent : userNorm.split(' ');
    const userWordBigrams = wordBigrams(userNorm.split(' '));
    const userConcepts = getConcepts(userContent);
    const userConceptsArr = Array.from(userConcepts);
    const { intents: userIntents, products: userProducts } = detectIntentsAndProducts(seg, userNorm);

    const candidateIndices = collectCandidateIndices(
      userTokensA,
      userConceptsArr,
      userIntents,
      userProducts,
      seg,
      searchIndex,
      45
    );

    for (const idx of candidateIndices) {
      const item = searchIndex.entries[idx];
      const res = scoreEntry(
        seg,
        userNorm,
        userContent,
        userTokensA,
        userWordBigrams,
        userConceptsArr,
        userIntents,
        userProducts,
        item
      );
      const pct = Math.round(res.score * 100);
      if (pct >= 68 && res.intentCompatible) {
        const prev = bestByEntryId.get(item.entry.id);
        if (!prev || pct > prev.confidence) {
          bestByEntryId.set(item.entry.id, { entry: item.entry, confidence: pct });
        }
      }
    }
  }

  const scored = Array.from(bestByEntryId.values()).sort((a, b) => b.confidence - a.confidence);
  const diverse: Array<{ entry: SalesLibraryEntry; confidence: number }> = [];
  const seenCategories = new Set<string>();
  for (const item of scored) {
    if (seenCategories.has(item.entry.category)) continue;
    seenCategories.add(item.entry.category);
    diverse.push(item);
    if (diverse.length >= limit) break;
  }
  return diverse;
}
