import { STARTER_SALES_LIBRARY } from '../data/salesLibrary.ts';
import type { MatchResult, SalesLibraryCategory, SalesLibraryEntry } from '../types.ts';
import { matchCustomerInput, retrieveRelevantLibraryFacts } from './matchingEngine.ts';
import { buildCustomerUrduTranslation } from './urduAndSummary.ts';

export type FollowUpTopic =
  | 'orderType'
  | 'logoStatus'
  | 'quantity'
  | 'destinationCountry'
  | 'decorationMethod'
  | 'contact';

export interface ConversationMemory {
  turnCount: number;
  greeted: boolean;
  product: string | null;
  productUrdu: string | null;
  quantity: string | null;
  color: string | null;
  orderType: 'team' | 'business' | 'wholesale' | null;
  logoStatus: 'has_file' | 'needs_design' | 'requested' | null;
  decorationMethod: string | null;
  fabricPreference: string | null;
  destinationCountry: string | null;
  destinationUrdu: string | null;
  customerName: string | null;
  customerContact: string | null;
  askedTopics: FollowUpTopic[];
  usedVariationIndices: Record<string, number[]>;
}

export interface ContextualReplyResult {
  responseEnglish: string;
  responseUrdu: string;
  customerUrduTranslation: string;
  matchResult: MatchResult;
  matchedEntryIds: string[];
  updatedMemory: ConversationMemory;
}

export function createInitialConversationMemory(): ConversationMemory {
  return {
    turnCount: 0,
    greeted: false,
    product: null,
    productUrdu: null,
    quantity: null,
    color: null,
    orderType: null,
    logoStatus: null,
    decorationMethod: null,
    fabricPreference: null,
    destinationCountry: null,
    destinationUrdu: null,
    customerName: null,
    customerContact: null,
    askedTopics: [],
    usedVariationIndices: {},
  };
}

const WORD_NUMBERS: Record<string, number> = {
  ten: 10,
  fifteen: 15,
  twenty: 20,
  twentyfive: 25,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
  twohundred: 200,
  threehundred: 300,
  fivehundred: 500,
  thousand: 1000,
};

const PRODUCT_DEFINITIONS: Array<{ regex: RegExp; en: string; ur: string }> = [
  { regex: /\b(baseball\s+(?:caps?|hats?)|caps?|hats?|beanies?|socks?|headbands?|wristbands?|sportswear\s+accessories|kit\s+bags?)\b/i, en: 'caps & accessories', ur: 'کیپس اور ایکسیسریز' },
  { regex: /\b(football|soccer|footy)\s*(jerseys?|kits?|uniforms?|shirts?)?\b/i, en: 'football jerseys', ur: 'فٹ بال جرسیز' },
  { regex: /\bbasketball\s*(jerseys?|kits?|uniforms?|shorts?)?\b/i, en: 'basketball uniforms', ur: 'باسکٹ بال یونیفارمز' },
  { regex: /\b(baseball|softball)(?!\s+(?:caps?|hats?))\s*(jerseys?|uniforms?|kits?)?\b/i, en: 'baseball uniforms', ur: 'بیس بال یونیفارمز' },
  { regex: /\bhockey\s*(jerseys?|uniforms?)?\b/i, en: 'hockey jerseys', ur: 'ہاکی جرسیز' },
  { regex: /\b(?:cowhide\s+|sheep\s+|genuine\s+)?leather\s*(?:biker|racing|varsity|motorcycle|motorbike)?\s*jackets?\b|\bleather\s+(?:outerwear|sleeves?)\b/i, en: 'leather jackets', ur: 'لیدر جیکٹس' },
  { regex: /\b(varsity|windbreaker|puffer|warm[- ]?up)\s*jackets?\b|\bjackets?\b/i, en: 'jackets', ur: 'جیکٹس' },
  { regex: /\b(tracksuits?|sweatsuits?|trackies?)\b/i, en: 'tracksuits', ur: 'ٹریک سوٹس' },
  { regex: /\b(hoodies?|hoody|hoddies?|who\s*dies?)\b/i, en: 'hoodies', ur: 'ہوڈیز' },
  { regex: /\b(sweatshirts?|crewnecks?|jumpers?)\b/i, en: 'sweatshirts', ur: 'سویٹ شرٹس' },
  { regex: /\bpolo\s*(shirts?)?\b|\bpolos\b/i, en: 'polo shirts', ur: 'پولو شرٹس' },
  { regex: /\b(t-?shirts?|tshrts?|tea\s*shirts?|tees?)\b/i, en: 'T-shirts', ur: 'ٹی شرٹس' },
  { regex: /\b(joggers?|sweatpants?)\b/i, en: 'joggers', ur: 'جاگرز' },
  { regex: /\bshorts?\b/i, en: 'sports shorts', ur: 'اسپورٹس شارٹس' },
  { regex: /\bjerseys?\b/i, en: 'sports jerseys', ur: 'اسپورٹس جرسیز' },
  { regex: /\b(sportswear|activewear|uniforms?)\b/i, en: 'custom sportswear', ur: 'کسٹم اسپورٹس ویئر' },
];

const COUNTRY_DEFINITIONS: Array<{ regex: RegExp; en: string; ur: string }> = [
  { regex: /\b(usa|u\.s\.a\.?|united states|america|california|texas|florida|new york|chicago|miami|atlanta|los angeles|new jersey)\b/i, en: 'the USA', ur: 'امریکہ (USA)' },
  { regex: /\b(uk|u\.k\.?|united kingdom|england|britain|london|manchester|birmingham|leeds|glasgow)\b/i, en: 'the UK', ur: 'برطانیہ (UK)' },
  { regex: /\b(canada|toronto|vancouver|ontario|montreal|calgary|alberta)\b/i, en: 'Canada', ur: 'کینیڈا' },
  { regex: /\baustralia\b/i, en: 'Australia', ur: 'آسٹریلیا' },
  { regex: /\bgermany\b/i, en: 'Germany', ur: 'جرمنی' },
  { regex: /\bfrance\b/i, en: 'France', ur: 'فرانس' },
  { regex: /\bitaly\b/i, en: 'Italy', ur: 'اٹلی' },
  { regex: /\bspain\b/i, en: 'Spain', ur: 'اسپین' },
  { regex: /\bbelgium\b/i, en: 'Belgium', ur: 'بیلجیم' },
  { regex: /\bnetherlands|holland|amsterdam\b/i, en: 'the Netherlands', ur: 'نیدرلینڈز' },
  { regex: /\b(europe|eu)\b/i, en: 'Europe', ur: 'یورپ' },
  { regex: /\b(uae|dubai|abu dhabi)\b/i, en: 'the UAE', ur: 'متحدہ عرب امارات' },
  { regex: /\b(saudi|ksa|riyadh)\b/i, en: 'Saudi Arabia', ur: 'سعودی عرب' },
  { regex: /\bpakistan\b/i, en: 'Pakistan', ur: 'پاکستان' },
];

const COLOR_REGEX =
  /\b(black|white|navy(?:\s+blue)?|royal\s+blue|sky\s+blue|blue|red|crimson|maroon|green|forest\s+green|olive|yellow|gold|orange|purple|violet|pink|grey|gray|charcoal|beige|cream|brown|neon|custom\s+colors?)\b/i;

const UNSUPPORTED_ITEM_REGEX =
  /\b(cricket bats?|tennis rackets?|shoes?|boots|sneakers|cleats|football boots|footwear|laptops?|iphones?|ipads?|macbooks?|phone cases?|tablets?|furniture|watch(?:es)?|electronics|mugs?|cameras?|headphones?|helmets?)\b/i;

function pickNonRepeatingVariant(
  memory: ConversationMemory,
  key: string,
  options: string[]
): { text: string; updatedIndices: Record<string, number[]> } {
  const prevUsed = memory.usedVariationIndices[key] || [];
  let chosenIdx = options.findIndex((_, idx) => !prevUsed.includes(idx));
  let nextUsed: number[];
  if (chosenIdx === -1) {
    // Rotate cleanly without repeating the very last one used
    const lastUsed = prevUsed[prevUsed.length - 1];
    chosenIdx = (typeof lastUsed === 'number' ? (lastUsed + 1) % options.length : 0);
    nextUsed = [chosenIdx];
  } else {
    nextUsed = [...prevUsed, chosenIdx];
  }
  return {
    text: options[chosenIdx],
    updatedIndices: {
      ...memory.usedVariationIndices,
      [key]: nextUsed,
    },
  };
}

function extractWordOrDigitQuantity(text: string): string | null {
  // Check explicit correction or standard quantity digits first
  const digitMatch = text.match(
    /\b(?:make\s+it|change\s+(?:it\s+)?to|update\s+(?:it\s+)?to|instead\s+of\s+\d+[^0-9]{0,12})?(\d{1,5})\s*(pieces?|pcs|units?|sets?|jerseys?|kits?|hoodies?|shirts?|t-?shirts?|tees?|tracksuits?|jackets?|shorts?|pairs?)?\b/i
  );
  if (digitMatch) {
    const rawNum = Number(digitMatch[1]);
    // Ignore likely years or phone fragments
    if (rawNum > 0 && rawNum < 100000 && !/\+?\d[\d\s-]{6,}/.test(digitMatch[0])) {
      // Check if it looks like a 4-digit model code like "ISO 9001"
      if (!/\biso\s*9001\b/i.test(text) || rawNum !== 9001) {
        return digitMatch[2] ? `${rawNum} ${digitMatch[2].toLowerCase()}` : `${rawNum} pieces`;
      }
    }
  }

  const normalizedWords = text
    .toLowerCase()
    .replace(/\ba\s+hundred\b/g, 'hundred')
    .replace(/\btwo\s+hundred\b/g, 'twohundred')
    .replace(/\bthree\s+hundred\b/g, 'threehundred')
    .replace(/\bfive\s+hundred\b/g, 'fivehundred')
    .replace(/\ba\s+thousand\b/g, 'thousand')
    .replace(/\btwenty[\s-]+five\b/g, 'twentyfive');

  for (const [word, val] of Object.entries(WORD_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`, 'i').test(normalizedWords)) {
      return `${val} pieces`;
    }
  }

  return null;
}

function updateMemoryFromTurn(
  prev: ConversationMemory,
  customerText: string
): { memory: ConversationMemory; quantityChanged: boolean; previousQuantity: string | null } {
  const next: ConversationMemory = {
    ...prev,
    turnCount: prev.turnCount + 1,
    askedTopics: [...prev.askedTopics],
    usedVariationIndices: { ...prev.usedVariationIndices },
  };

  for (const prod of PRODUCT_DEFINITIONS) {
    if (prod.regex.test(customerText)) {
      const isGenericProd = prod.en === 'sports jerseys' || prod.en === 'custom sportswear';
      if (!isGenericProd || !prev.product) {
        next.product = prod.en;
        next.productUrdu = prod.ur;
      }
      break;
    }
  }

  const foundQty = extractWordOrDigitQuantity(customerText);
  let quantityChanged = false;
  const previousQuantity = prev.quantity;
  if (foundQty) {
    if (prev.quantity && prev.quantity !== foundQty) {
      quantityChanged = true;
    }
    next.quantity = foundQty;
  }

  const colorMatch = customerText.match(COLOR_REGEX);
  if (colorMatch) {
    next.color = colorMatch[1].toLowerCase();
  }

  if (/\b(club|team|league|school|college|academy|squad|tournament|players?)\b/i.test(customerText)) {
    next.orderType = 'team';
  } else if (/\b(wholesale|resell|retail|distributor|store|shop)\b/i.test(customerText)) {
    next.orderType = 'wholesale';
  } else if (/\b(company|business|corporate|brand|startup|merch|merchandise|staff|event)\b/i.test(customerText)) {
    // Distinguish "company logo" on a team order vs "for a business order"
    if (/\b(for\s+(?:my|our|a)\s+(?:company|business|brand|store|event|staff)|business\s+order)\b/i.test(customerText)) {
      next.orderType = 'business';
    }
  }

  if (
    /\b(already have|have a|got the|ready|vector|ai file|pdf|png|svg|eps|here is my logo)\b/i.test(
      customerText
    ) &&
    /\b(logo|design|artwork|file|vector|pdf|png|svg)\b/i.test(customerText)
  ) {
    next.logoStatus = 'has_file';
  } else if (
    /\b(need\s+(?:a\s+)?design|help\s+(?:with\s+)?(?:the\s+)?design|no\s+logo|don['’]?t\s+have\s+(?:a\s+)?logo|create\s+(?:a\s+)?logo)\b/i.test(
      customerText
    )
  ) {
    next.logoStatus = 'needs_design';
  } else if (/\b(logo|crest|badge|patch|private label|brand name|embroid|print|sublimat)\b/i.test(customerText)) {
    if (!next.logoStatus) {
      next.logoStatus = 'requested';
    }
  }

  if (/\bsublimat/i.test(customerText)) next.decorationMethod = 'sublimation';
  else if (/\bembroid/i.test(customerText)) next.decorationMethod = 'embroidery';
  else if (/\bscreen\s*print/i.test(customerText)) next.decorationMethod = 'screen printing';
  else if (/\bpuff\s*print/i.test(customerText)) next.decorationMethod = 'puff print';
  else if (/\bdtf\b/i.test(customerText)) next.decorationMethod = 'DTF printing';
  else if (/\bdtg\b/i.test(customerText)) next.decorationMethod = 'DTG printing';

  if (/\b(cotton|polyester|fleece|french terry|pique|mesh|gsm)\b/i.test(customerText)) {
    const fMatch = customerText.match(/\b(\d{2,3}\s*gsm|cotton|polyester|fleece|french terry|pique|mesh)\b/i);
    if (fMatch) next.fabricPreference = fMatch[1];
  }

  const textWithoutEmail = customerText.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    ' '
  );
  for (const country of COUNTRY_DEFINITIONS) {
    if (country.regex.test(textWithoutEmail)) {
      next.destinationCountry = country.en;
      next.destinationUrdu = country.ur;
      break;
    }
  }

  const emailMatch = customerText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = customerText.match(/(?:\+?\d[\d\s\-()]{6,}\d)/);
  if (emailMatch || phoneMatch) {
    next.customerContact = [emailMatch?.[0], phoneMatch?.[0]?.trim()].filter(Boolean).join(' / ');
  }
  const nameMatch = customerText.match(/(?:my name is|i am|this is)\s+([A-Z]?[a-z]+(?:\s+[A-Z]?[a-z]+)?)/i);
  if (nameMatch) {
    next.customerName = nameMatch[1].trim();
  }

  return { memory: next, quantityChanged, previousQuantity };
}

const GREETING_ONLY_VARIATIONS: Array<{ en: string; ur: string }> = [
  {
    en: "Hi there! Welcome to W Lord Market. What kind of sportswear or custom apparel can I help you with today?",
    ur: 'السلام علیکم! W Lord Market میں خوش آمدید۔ آج میں آپ کو کس طرح کے اسپورٹس ویئر یا کسٹم ملبوسات میں مدد کر سکتی ہوں؟',
  },
  {
    en: "Hello! Thanks for reaching out to W Lord Market in Sialkot. What product are you looking for?",
    ur: 'ہیلو! سیالکوٹ سے W Lord Market سے رابطہ کرنے کا شکریہ۔ آپ کو کون سی پروڈکٹ درکار ہے؟',
  },
  {
    en: "Hi! Great to connect with you today. Which custom clothing or team uniform items are you planning to order?",
    ur: 'ہیلو! آج آپ سے بات کر کے خوشی ہوئی۔ آپ کون سے کسٹم ملبوسات یا ٹیم یونیفارم بنوانے کا سوچ رہے ہیں؟',
  },
  {
    en: "Hello and welcome! I'm here to help with custom sportswear, hoodies, jerseys, and apparel from W Lord Market. What can we make for you?",
    ur: 'خوش آمدید! میں W Lord Market کی جانب سے کسٹم اسپورٹس ویئر، ہوڈیز اور جرسیز کے لیے آپ کی مدد کے لیے حاضر ہوں۔ آپ کو کیا بنوانا ہے؟',
  },
  {
    en: "Hey there, thanks for calling W Lord Market! Tell me a little about the apparel or team kits you're looking for.",
    ur: 'ہیلو، W Lord Market سے رابطہ کرنے کا شکریہ! براہِ کرم بتائیں کہ آپ کو کون سے ملبوسات یا ٹیم کٹس درکار ہیں۔',
  },
  {
    en: "Good to speak with you! What sportswear or custom clothing items can I help you source today?",
    ur: 'آپ سے بات کر کے اچھا لگا! آج آپ کو کون سے اسپورٹس ویئر یا کسٹم ملبوسات کی ضرورت ہے؟',
  },
  {
    en: "Hi! You've reached W Lord Market. Are you looking for team uniforms, streetwear, or wholesale apparel today?",
    ur: 'ہیلو! آپ نے W Lord Market سے رابطہ کیا ہے۔ کیا آپ ٹیم یونیفارمز، اسٹریٹ ویئر یا ہول سیل ملبوسات تلاش کر رہے ہیں؟',
  },
  {
    en: "Hello! How can I help you with your custom sportswear or clothing order today?",
    ur: 'ہیلو! آج میں آپ کے کسٹم اسپورٹس ویئر یا ملبوسات کے آرڈر میں کس طرح مدد کر سکتی ہوں؟',
  },
  {
    en: "Hi there! I'd love to help with your apparel needs. What product are you interested in?",
    ur: 'ہیلو! میں آپ کے ملبوسات کی ضروریات میں مدد کرنا چاہوں گی۔ آپ کس پروڈکٹ میں دلچسپی رکھتے ہیں؟',
  },
  {
    en: "Welcome to W Lord Market! Let me know which garments or team kits you're looking for, and we'll get started.",
    ur: 'W Lord Market میں خوش آمدید! بتائیں کہ آپ کو کون سے ملبوسات یا ٹیم کٹس چاہئیں تاکہ ہم آغاز کر سکیں۔',
  },
];

const PRODUCT_ACK_VARIATIONS = [
  (desc: string) => `We can definitely help with ${desc}.`,
  (desc: string) => `Got it — we manufacture ${desc} right here in Sialkot.`,
  (desc: string) => `Of course, ${desc} are right in our wheelhouse.`,
  (desc: string) => `That sounds great — we'd be happy to produce ${desc} for you.`,
  (desc: string) => `Yes, we make custom ${desc} to your specs.`,
  (desc: string) => `Perfect, we can take care of ${desc}.`,
  (desc: string) => `Absolutely — we regularly manufacture ${desc}.`,
  (desc: string) => `Sounds good, we can put together ${desc} for your order.`,
  (desc: string) => `We'd love to help you get ${desc} made.`,
  (desc: string) => `No problem at all — we can handle ${desc}.`,
];

const TEAM_OR_BUSINESS_FOLLOWUPS = [
  'Are these for a team or a business order?',
  'Is this order for a sports club or a business brand?',
  'Will these be for a local team or a company order?',
  'Are you ordering these for a club team or for your business?',
  'Just so I guide you best, are these for a team or a company?',
  'Are these going to be for a sports team or a brand line?',
  'Is this for a team uniform order or a commercial brand?',
  'Are you putting together a club kit or a business order?',
  'Could you tell me if these are for a team or a business?',
  'Is this for a sports squad or a business promotion?',
];

const LOGO_STATUS_FOLLOWUPS = [
  'Do you already have a logo file, or would you like our team to help with the design?',
  'Do you have your logo artwork ready, or should our designers help prepare it?',
  'Have you got a logo file ready to send, or do you need design help?',
  'Is your logo artwork already finalized, or would you like design assistance?',
  'Do you already have a print-ready logo, or would you like our team to help with the layout?',
  'Will you be sending your own logo file, or should we help with the artwork?',
  'Do you have the logo ready on your end, or need us to assist with the mockup?',
  'Is your artwork ready to go, or would you like help preparing the design?',
  'Do you already have a vector or high-res logo file, or need help designing it?',
  'Do you have the logo file ready, or should our team help put the design together?',
];

const DESTINATION_FOLLOWUPS = [
  'Which country should we ship the order to?',
  'Where will these be shipped?',
  'Which destination country are you located in?',
  'What country are we delivering to?',
  'Could you let me know your destination country for shipping?',
  'Where are you based so I can note shipping for your quote?',
  'Which country would you like us to deliver these to?',
  'What is your shipping destination country?',
  'Where should we plan to ship your order?',
  'Which country are you ordering from?',
];

const QUANTITY_FOLLOWUPS = [
  'Roughly how many pieces are you planning to order?',
  'About what quantity do you have in mind?',
  'How many sets or pieces are you looking to get made?',
  'What approximate order quantity are you thinking of?',
  'Roughly how many units would you like to start with?',
  'Do you have an estimated quantity in mind?',
  'About how many pieces will you need?',
  'How many total pieces are you hoping to order?',
  'What quantity are you looking at for this batch?',
  'Could you share roughly how many pieces you need?',
];

const QUOTE_HANDOFF_VARIATIONS = [
  'Because pricing depends on fabric, artwork, and quantity, I will confirm an exact verified quote with our owner.',
  'Final pricing varies by fabric weight, logo work, and total count, so our owner will verify the exact rate for you.',
  'I will pass these exact details to our owner so we can give you an accurate, confirmed quotation.',
  'Since custom specs affect the rate, our owner will review your requirements and confirm the exact price.',
  'Rather than guessing a rate, I am noting everything so our owner can send a verified quote.',
  'Our owner confirms exact unit pricing once fabric and artwork specs are checked.',
  'I will have our business owner confirm the verified pricing based on your exact setup.',
  'Exact pricing depends on your final specs and quantity, and our owner will confirm that cleanly.',
  'Let me note these details for our owner so you receive an accurate, confirmed quote.',
  'Our owner will finalize the exact price quote once we have your basic order specs.',
];

const MOQ_HANDOFF_VARIATIONS = [
  'Minimum order quantities depend on the garment and customization method, and I will verify the exact MOQ with our owner for this item.',
  'MOQ varies based on whether the order uses sublimation, printing, or embroidery, so our owner will confirm the exact minimum for you.',
  'Exact minimum quantities depend on your chosen fabric and branding style—I can check the exact number with our owner right away.',
  'Rather than giving a rough minimum, let me confirm the exact MOQ for your style with our owner.',
  'Minimums depend on the customization setup, so our owner will confirm what applies to your order.',
  'Different printing and fabric choices carry different minimums, and our owner will verify yours.',
  'Our owner sets confirmed MOQ based on your exact item and logo work.',
  'Minimum order quantity depends on garment type and decoration, which our owner will confirm directly.',
  'I will check the exact MOQ for your specific product with our owner so there are no surprises.',
  'MOQ depends on the item and custom work involved—we will get you the confirmed minimum from our owner.',
];

const PAYONEER_VARIATIONS = [
  'Our intended international payment method is Payoneer, and our owner will share approved Payoneer instructions directly once your quote is finalized.',
  'We use Payoneer for international orders; our owner provides the official Payoneer instructions after confirming your order summary.',
  'International payments are handled through Payoneer—once your pricing and shipping are confirmed, our owner sends the verified details.',
  'Yes, Payoneer is our intended international payment method, and the owner sends approved payment instructions after quote confirmation.',
  'For overseas buyers, we use Payoneer, with verified payment details shared directly by our owner upon order confirmation.',
  'We accept international payments via Payoneer once our owner confirms your final quote and shipping.',
  'Payoneer is our standard international payment option, provided directly by our owner when your order is ready.',
  'Once everything is confirmed with our owner, they will send over the official Payoneer payment instructions.',
  'Yes, Payoneer is supported for international orders, with instructions issued directly by our owner.',
  'We handle international billing through Payoneer once your quote and order summary are confirmed.',
];

const UNSUPPORTED_VARIATIONS = [
  'We specialize in custom sportswear, team uniforms, and apparel from Sialkot rather than that item, though I can note your request for our owner to double-check.',
  'That particular item is outside our core clothing and sportswear line, but I will note it for our team to confirm if we can assist.',
  'Our factory focuses on custom jerseys, hoodies, jackets, tracksuits, and T-shirts—I can check with our owner about your request just to be sure.',
  'We mainly produce custom apparel and sports uniforms, so I will confirm with our owner rather than guessing on that item.',
  'That is not part of our standard sportswear catalog, though I am happy to have our owner verify if anything can be arranged.',
  'We manufacture custom clothing and teamwear here in Sialkot; let me note that item for our owner to verify.',
  'Our specialty is sportswear and custom garments, so I will pass that question to our owner for a confirmed answer.',
  'I want to be honest—we focus on apparel and uniforms, so I will check with our owner before making any promises.',
  'That falls outside our main apparel manufacturing line, but I have noted it for our owner to review.',
  'We primarily manufacture team uniforms and custom clothing; let me confirm with our team whether that item is possible.',
];

const CLARIFICATION_VARIATIONS = [
  'Could you share which garment style you are looking for, or what quantity and country you have in mind?',
  'To guide you accurately, could you let me know which product you need or roughly how many pieces?',
  'I want to make sure I answer the right thing—are you asking about a specific garment, pricing, or shipping?',
  'Could you tell me a bit more about the product or custom details you need?',
  'Which apparel item are you planning to order, and do you have a quantity or destination country in mind?',
  'Just to be certain I help properly, which product or order detail would you like to confirm?',
  'Could you clarify which clothing item, customization, or shipping detail you are checking on?',
  'Let me know which sportswear or apparel product you are interested in so I can point you in the right direction.',
  'Are you looking for custom team kits, hoodies, T-shirts, or shipping and order info?',
  'Could you share a little more detail on the garment or quantity you need?',
];

function splitClausesForMultiIntent(input: string): string[] {
  const clean = input.trim();
  if (!clean) return [];
  const rawParts = clean
    .split(/(?:[?;!]+|\s*,\s*(?:and\s+|also\s+)?|\s+\band\s+(?:also\s+)?|\s+\balso\s+|\s+\bplus\s+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);
  return rawParts.length > 0 ? rawParts : [clean];
}

function buildProductDescriptor(memory: ConversationMemory): string | null {
  if (!memory.product && !memory.quantity && !memory.color) return null;
  const parts: string[] = [];
  if (memory.quantity) parts.push(memory.quantity);
  if (memory.color) parts.push(memory.color);
  if (memory.product) parts.push(memory.product);
  else parts.push('custom apparel');
  return parts.join(' ');
}

function isSimpleGreetingOnly(text: string): boolean {
  const norm = text.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  return /^(hi|hello|hey|good morning|good afternoon|good evening|salam|assalam o alaikum|hi there|hello there|how are you|anyone there)$/.test(
    norm
  );
}

function isBotIdentityQuestion(text: string): boolean {
  return /\b((are you|am i (talking|speaking) (to|with)) (a |an )?(real )?(ai|bot|robot|human|person)|who am i (speaking|talking) (with|to)|what is your name|are you automated)\b/i.test(
    text
  );
}

function resolveContextualReferences(
  cleanText: string,
  prevMemory: ConversationMemory
): { resolvedText: string; usedContextProduct: boolean } {
  if (!prevMemory.product) {
    return { resolvedText: cleanText, usedContextProduct: false };
  }
  // If current turn already names a garment explicitly, leave untouched
  const alreadyNamesProduct = PRODUCT_DEFINITIONS.some((p) => p.regex.test(cleanText));
  if (alreadyNamesProduct) {
    return { resolvedText: cleanText, usedContextProduct: false };
  }
  const hasPronounRef = /\b(it|that one|that item|this item|those|them|these|this design|the same|same design)\b/i.test(
    cleanText
  );
  if (!hasPronounRef) {
    return { resolvedText: cleanText, usedContextProduct: false };
  }
  const resolved = cleanText
    .replace(/\b(that one|that item|this item|this design|the same|same design|those|them)\b/gi, prevMemory.product)
    .replace(/\b(for|about|on|ship|make|price|cost|is|of)\s+it\b/gi, `$1 ${prevMemory.product}`);

  return { resolvedText: resolved, usedContextProduct: true };
}

export function composeContextualSalesReply(
  customerText: string,
  prevMemory: ConversationMemory,
  library: SalesLibraryEntry[] = STARTER_SALES_LIBRARY
): ContextualReplyResult {
  const clean = customerText.trim();
  const { resolvedText, usedContextProduct } = resolveContextualReferences(clean, prevMemory);
  const { memory, quantityChanged } = updateMemoryFromTurn(prevMemory, clean);

  // Run fast full-turn + multi-clause matching across the library (using resolved pronoun context when applicable)
  const primaryMatch = matchCustomerInput(resolvedText, library);
  const clauses = splitClausesForMultiIntent(resolvedText);
  const clauseMatches: MatchResult[] = [];
  const seenIds = new Set<string>();
  if (primaryMatch.entryId) seenIds.add(primaryMatch.entryId);

  if (clauses.length > 1) {
    for (const clause of clauses) {
      const m = matchCustomerInput(clause, library);
      if (m.matched && m.entryId && !seenIds.has(m.entryId)) {
        seenIds.add(m.entryId);
        clauseMatches.push(m);
      }
    }
  }

  const allCategories = new Set<SalesLibraryCategory | 'fallback'>([
    primaryMatch.category,
    ...clauseMatches.map((m) => m.category),
  ]);

  // 1. Direct identity question (only mention AI when directly asked)
  if (isBotIdentityQuestion(clean)) {
    const english =
      "I'm the W LORD AI sales representative for W Lord Market in Sialkot, Pakistan. I use an automated voice here, and I can help you with product options, custom logos, shipping, and passing confirmed quote details to our owner. What are you looking to manufacture?";
    const urdu =
      'میں سیالکوٹ، پاکستان میں W Lord Market کی W LORD AI سیلز نمائندہ ہوں۔ میں پروڈکٹس، کسٹم لوگو، شپنگ اور اونر کو کوٹیشن کی تفصیلات پہنچانے میں آپ کی مدد کر سکتی ہوں۔';
    return {
      responseEnglish: english,
      responseUrdu: urdu,
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: { ...memory, greeted: true },
    };
  }

  // 2. Unsupported non-apparel item
  if (UNSUPPORTED_ITEM_REGEX.test(clean)) {
    const v = pickNonRepeatingVariant(memory, 'unsupported', UNSUPPORTED_VARIATIONS);
    memory.usedVariationIndices = v.updatedIndices;
    const urdu =
      'ہم سیالکوٹ میں بنیادی طور پر کسٹم اسپورٹس ویئر اور ملبوسات تیار کرتے ہیں، یہ آئٹم ہماری مرکزی کیٹلاگ میں نہیں ہے تاہم میں اونر سے تصدیق کے لیے نوٹ کر لیتی ہوں۔';
    return {
      responseEnglish: v.text,
      responseUrdu: urdu,
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  // 3. Greeting-only turn (do not repeat long company intro if already greeted)
  if (isSimpleGreetingOnly(clean)) {
    if (!memory.greeted) {
      const idx = memory.turnCount % GREETING_ONLY_VARIATIONS.length;
      const g = GREETING_ONLY_VARIATIONS[idx];
      memory.greeted = true;
      return {
        responseEnglish: g.en,
        responseUrdu: g.ur,
        customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
        matchResult: primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        updatedMemory: memory,
      };
    }
    return {
      responseEnglish: "I'm right here listening—what product or order details can I help you with?",
      responseUrdu: 'جی میں سن رہی ہوں—بتائیں کس پروڈکٹ یا آرڈر کی تفصیل میں مدد کروں؟',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  // Mark greeted once substantive business conversation begins
  memory.greeted = true;

  // Detect transactional & emotional/support intents present in this turn
  const asksPrice =
    /\b(price|cost|rate|quote|quotation|how much|charge for|cost of|price range|discount|usd|dollar)\b/i.test(clean) ||
    allCategories.has('pricing_quotations_negotiation') ||
    allCategories.has('pricing_quotation');
  const asksMoq =
    /\b(moq|minimum|smallest batch|min qty|at least how many)\b/i.test(clean) ||
    allCategories.has('moq_wholesale_inquiries') ||
    allCategories.has('moq_wholesale');
  const asksShipping =
    /\b(ship|shipping|deliver|delivery|tracking|customs|freight|courier|dhl|fedex|ups)\b/i.test(clean) ||
    Boolean(memory.destinationCountry && /\b(to|in|ship|deliver)\b/i.test(clean)) ||
    allCategories.has('shipping_tracking_customs') ||
    allCategories.has('shipping_delivery');
  const asksPayment =
    /\b(pay|payoneer|payment|invoice|wire|bank|card|paypal|deposit)\b/i.test(clean) ||
    allCategories.has('payment_payoneer_billing') ||
    allCategories.has('payment_payoneer');
  const asksSample = /\b(sample|prototype|mockup)\b/i.test(clean);
  const asksTechnicalOrCustom =
    /\b(sublimat|embroid|screen\s*print|puff\s*print|dtf|dtg|fabric|gsm|cotton|polyester|fleece|french\s*terry|size|chart|pantone|label|tag|startup|lead\s*time|turnaround|how\s+long|crest|patch|twill|chenille|3d|process|workflow|cut\s+and\s+sew|pilling|shrink|fade|bleed|inspection)\b/i.test(
      clean
    );
  const asksChannelOrIntro =
    /\b(whatsapp|instagram|tiktok|facebook|social\s*media|reels|salman\s*sports|arslan\s*sports|salman\s*fkt|w\s*lord\s*market|scam|scammed|trust|guarantee\s+delivery)\b/i.test(
      clean
    );
  const asksCertification = /\b(iso|bsci|oeko|certif)\b/i.test(clean);
  const isAngryOrFrustrated =
    /\b(ridiculous|unacceptable|stop wasting|frustrated|furious|upset|angry|annoyed|terrible service|horrible|fed up|sick of)\b/i.test(
      clean
    ) || allCategories.has('angry_customers');
  const hasDelayedResponseComplaint =
    /\b(nobody replied|anyone replied|waiting since|been waiting|waiting hours?|waiting days?|taking so long|haven['’]?t heard back|did you miss my|no reply|no response|still waiting)\b/i.test(
      clean
    ) || allCategories.has('delayed_responses');
  const asksOrderChange =
    /\b(change (?:my|the|our) (?:order|size|quantity|color|logo)|modify (?:my|our) order|update my shipment|update my address|add \d+ more|add .* extra|switch .* on my order|revise (?:my|our) size|edit my existing order)\b/i.test(
      clean
    ) || allCategories.has('order_changes');
  const isConfusedBuyer =
    /\b(confused|keep it simple|don['’]?t understand|do not understand|first time buying|beginner|too many options|not sure where to start|guide me step by step|lost with)\b/i.test(
      clean
    ) || allCategories.has('customer_confusion');
  const hasComplaint =
    /\b(damage|defect|missing|shortage|wrong|return|refund|exchange|remake|faulty|delay|overdue|late|broken|crack|peel|crooked|smudge|torn)\b/i.test(
      clean
    );
  const asksOrderUpdate =
    /\b(where is my order|order update|order status|already placed an order|left sialkot|tracking number been sent)\b/i.test(
      clean
    );

  const sentences: string[] = [];
  const urduParts: string[] = [];

  if (isAngryOrFrustrated) {
    return {
      responseEnglish:
        'I completely understand your frustration, and I am genuinely sorry for this experience. Please share your name, contact info, and order issue so I can escalate it straight to our business owner right now.',
      responseUrdu:
        'میں آپ کی ناراضگی کو پوری طرح سمجھتی ہوں اور اس تکلیف پر معذرت خواہ ہوں۔ براہِ کرم اپنا نام، رابطہ اور مسئلے کی تفصیل بتائیں تاکہ میں ابھی اونر تک پہنچا کر فوری حل کرواؤں۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (hasDelayedResponseComplaint) {
    return {
      responseEnglish:
        'I sincerely apologize for keeping you waiting on a reply. Please share your name, WhatsApp or email, and what you asked about so I can flag it for immediate priority follow-up by our owner.',
      responseUrdu:
        'جواب میں تاخیر کے لیے دل سے معذرت خواہ ہیں۔ براہِ کرم اپنا نام، واٹس ایپ یا ای میل اور سوال بتائیں تاکہ اونر فوری ترجیحی جواب دے سکیں۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (asksOrderChange) {
    return {
      responseEnglish:
        'No problem—please share the exact change to your quantity, sizes, color, logo, or address along with your contact info. I will pass it urgently to our owner and production team to check your cutting stage.',
      responseUrdu:
        'کوئی مسئلہ نہیں—براہِ کرم مقدار، سائزز، رنگ، لوگو یا پتے کی تبدیلی اور اپنا رابطہ بتائیں۔ میں فوری طور پر اونر اور پروڈکشن ٹیم کو کٹنگ اسٹیج چیک کرنے کے لیے بھیج دوں گی۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (isConfusedBuyer && !asksPrice && !asksMoq && !asksShipping) {
    return {
      responseEnglish:
        'No worries at all—let us keep it super simple! Just tell me which garment you want, roughly how many pieces, and your destination country, and our team will guide you on sizing, logos, and verified owner pricing step by step.',
      responseUrdu:
        'بالکل پریشان نہ ہوں—ہم اسے بہت آسان رکھتے ہیں! بس یہ بتائیں کہ کون سی پروڈکٹ، اندازاً کتنی مقدار اور کس ملک میں بھیجنا ہے، باقی سائز، لوگو اور قیمت میں ہم قدم بہ قدم مدد کریں گے۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  // Special direct handling for certification, complaints, order updates, or closing
  if (asksCertification) {
    return {
      responseEnglish:
        'We operate from Sialkot, Pakistan as W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT. For specific certifications or factory audit documents, I will note your request so our owner can share verified details directly.',
      responseUrdu:
        'ہم سیالکوٹ، پاکستان سے W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے طور پر کام کرتے ہیں۔ کسی بھی مخصوص سرٹیفیکیشن یا دستاویز کے لیے میں اونر تک آپ کی درخواست پہنچا دوں گی۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (hasComplaint) {
    return {
      responseEnglish:
        "I'm really sorry to hear there's an issue. Please share your order details, contact info, and what happened, and I will pass it straight to our owner and team so we can review and resolve it quickly.",
      responseUrdu:
        'اس مسئلے کے بارے میں سن کر افسوس ہوا۔ براہِ کرم اپنے آرڈر کی تفصیل، رابطہ نمبر اور مسئلہ بتائیں تاکہ میں فوری طور پر اونر اور ٹیم تک پہنچا کر حل کروا سکوں۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (asksOrderUpdate) {
    return {
      responseEnglish:
        'I do not have live factory floor tracking here, so I will not guess your status. Please share your name, email or WhatsApp number, and order reference so our owner can send an accurate update right away.',
      responseUrdu:
        'میرے پاس یہاں لائیو آرڈر ٹریکنگ تک رسائی نہیں، اس لیے براہِ کرم اپنا نام، ای میل یا واٹس ایپ اور آرڈر ریفرنس شیئر کریں تاکہ ہمارے اونر فوری طور پر درست اپ ڈیٹ فراہم کریں۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (/\b(bye|goodbye|talk soon|thanks for the help|thank you so much)\b/i.test(clean) && clauses.length === 1) {
    return {
      responseEnglish:
        'Thank you for reaching out to W Lord Market. Anytime you are ready with your order details, feel free to contact us—have a wonderful day!',
      responseUrdu:
        'W Lord Market سے رابطہ کرنے کا شکریہ۔ جب بھی آپ آرڈر کی تفصیلات کے ساتھ تیار ہوں دوبارہ رابطہ کریں—آپ کا دن اچھا گزرے!',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  if (memory.customerContact && /\S+@\S+\.\S+|\+?\d[\d\s-]{6,}/.test(clean)) {
    const desc = buildProductDescriptor(memory);
    const summaryBit = desc ? ` for your ${desc}` : '';
    return {
      responseEnglish: `Thank you, I've noted your contact details${summaryBit}. Our owner will review everything, confirm final pricing and shipping, and send over approved Payoneer payment instructions directly.`,
      responseUrdu:
        'شکریہ، میں نے آپ کی رابطہ کی تفصیلات محفوظ کر لی ہیں۔ ہمارے اونر حتمی قیمت، شپنگ اور Payoneer کی تصدیق شدہ ہدایات خود آپ کو فراہم کریں گے۔',
      customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
      matchResult: primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      updatedMemory: memory,
    };
  }

  // Handle quantity update gracefully
  if (quantityChanged && memory.quantity) {
    const itemName = memory.product || 'custom order';
    sentences.push(`Got it, I've updated your quantity to ${memory.quantity} for the ${itemName}.`);
    urduParts.push(`جی بالکل، میں نے ${memory.productUrdu || 'آرڈر'} کی مقدار تبدیل کر کے ${memory.quantity} کر دی ہے۔`);
  } else if (
    memory.orderType &&
    /\b(club|team|business|company|brand|wholesale|retail|store)\b/i.test(clean) &&
    !asksPrice &&
    !asksShipping &&
    !asksMoq &&
    !asksTechnicalOrCustom &&
    !asksChannelOrIntro
  ) {
    const label =
      memory.orderType === 'team'
        ? 'a team order'
        : memory.orderType === 'wholesale'
        ? 'a wholesale order'
        : 'a business order';
    const desc = buildProductDescriptor(memory);
    sentences.push(desc ? `Got it — ${label} for ${desc}.` : `Got it, noted for ${label}.`);
    urduParts.push(`سمجھ گئی، ${memory.productUrdu || 'آرڈر'} کی تفصیل نوٹ کر لی گئی ہے۔`);
  } else if (memory.logoStatus && /\b(vector|file|ready|need design|help with design|already have)\b/i.test(clean) && !asksPrice && !asksShipping && !asksTechnicalOrCustom && !asksChannelOrIntro) {
    sentences.push(
      memory.logoStatus === 'has_file'
        ? 'Perfect, having your logo file ready makes setup much faster.'
        : 'No problem at all, our design team can help prepare the layout for you.'
    );
    urduParts.push(
      memory.logoStatus === 'has_file'
        ? 'بہت اچھا، لوگو فائل تیار ہونے سے کام تیزی سے مکمل ہوگا۔'
        : 'کوئی مسئلہ نہیں، ہماری ڈیزائن ٹیم ڈیزائن تیار کرنے میں مدد کر سکتی ہے۔'
    );
  } else if (
    (memory.product || memory.quantity || memory.color) &&
    !asksPrice &&
    !asksMoq &&
    !asksShipping &&
    !asksPayment &&
    !asksSample &&
    !asksTechnicalOrCustom &&
    !asksChannelOrIntro
  ) {
    const desc = buildProductDescriptor(memory) || 'your custom apparel';
    const v = pickNonRepeatingVariant(memory, 'product_ack', PRODUCT_ACK_VARIATIONS.map((fn) => fn(desc)));
    memory.usedVariationIndices = v.updatedIndices;
    sentences.push(v.text);
    urduParts.push(`جی ہاں، ہم ${memory.productUrdu || 'کسٹم ملبوسات'} تیار کر سکتے ہیں۔`);
  }

  // Answer specific transactional questions asked in this turn (referencing remembered/active product when helpful)
  if (
    sentences.length === 0 &&
    memory.product &&
    !quantityChanged &&
    (usedContextProduct || asksPrice || asksMoq) &&
    (asksPrice || asksMoq || asksShipping || asksTechnicalOrCustom)
  ) {
    const topicLabel =
      (asksPrice || asksMoq) && memory.quantity && memory.quantity.includes(memory.product.split(' ')[0])
        ? memory.quantity
        : memory.product;
    sentences.push(`For ${topicLabel},`);
  }

  if (asksMoq) {
    const v = pickNonRepeatingVariant(memory, 'moq', MOQ_HANDOFF_VARIATIONS);
    memory.usedVariationIndices = v.updatedIndices;
    sentences.push(v.text);
    urduParts.push('کم از کم آرڈر (MOQ) پروڈکٹ اور کسٹمائزیشن پر منحصر ہے، اونر درست تعداد کی تصدیق کریں گے۔');
  }

  if (asksPrice) {
    const v = pickNonRepeatingVariant(memory, 'price', QUOTE_HANDOFF_VARIATIONS);
    memory.usedVariationIndices = v.updatedIndices;
    sentences.push(v.text);
    urduParts.push('قیمت فیبرک، لوگو اور مقدار پر منحصر ہے، اونر تصدیق شدہ کوٹیشن دیں گے۔');
  }

  if (asksShipping) {
    const dest = memory.destinationCountry ? ` to ${memory.destinationCountry}` : ' to the USA, UK, Europe, and worldwide';
    sentences.push(
      `We ship${dest}, and our owner will confirm the exact shipping cost and delivery timeline once your order specs are ready.`
    );
    urduParts.push(`ہم ${memory.destinationUrdu || 'دنیا بھر میں'} شپنگ کرتے ہیں، اور اونر شپنگ چارجز و وقت کی تصدیق کریں گے۔`);
  }

  if (asksPayment) {
    const v = pickNonRepeatingVariant(memory, 'payoneer', PAYONEER_VARIATIONS);
    memory.usedVariationIndices = v.updatedIndices;
    sentences.push(v.text);
    urduParts.push('بین الاقوامی ادائیگی کے لیے Payoneer استعمال کیا جاتا ہے جس کی ہدایات اونر خود فراہم کرتے ہیں۔');
  }

  if (asksSample) {
    sentences.push(
      'Pre-production samples and photos can be arranged depending on your item—our owner will confirm sample terms with you.'
    );
    urduParts.push('پروڈکٹ کے مطابق سیمپل اور تصاویر کا انتظام کیا جا سکتا ہے، جس کی شرائط اونر کنفرم کریں گے۔');
  }

  // Retrieve additional verified library facts for customization, fabric, process, WhatsApp, or social inquiries
  if ((asksTechnicalOrCustom || asksChannelOrIntro) && sentences.length < 2) {
    if (primaryMatch.matched && primaryMatch.confidence >= 72) {
      const replyFirst = primaryMatch.responseEnglish
        .replace(/\?[^?]*$/, '.')
        .split(/(?<=[.!?])\s+/)
        .slice(0, 2)
        .join(' ')
        .trim();
      if (replyFirst && !sentences.some((s) => s.includes(replyFirst.slice(0, 24)))) {
        sentences.push(replyFirst);
        urduParts.push(primaryMatch.responseUrdu.split('۔').slice(0, 2).join('۔').trim() + '۔');
      }
    } else {
      const extraFacts = retrieveRelevantLibraryFacts(clean, library, 2);
      for (const fact of extraFacts) {
        if (!seenIds.has(fact.entry.id)) seenIds.add(fact.entry.id);
        const firstSentence = fact.entry.approvedResponseEnglish
          .replace(/\?[^?]*$/, '.')
          .split(/(?<=[.!?])\s+/)[0]
          ?.trim();
        if (firstSentence && !sentences.some((s) => s.includes(firstSentence.slice(0, 24)))) {
          sentences.push(firstSentence);
          urduParts.push(fact.entry.responseUrdu.split('۔')[0]?.trim() + '۔');
          break;
        }
      }
    }
  }

  // If no explicit sentences matched yet, consult library match or ask one clean clarification
  if (sentences.length === 0) {
    if (primaryMatch.matched && primaryMatch.confidence >= 80) {
      const replyText = primaryMatch.responseEnglish.trim();
      const alreadyEndsWithQuestion = /\?\s*$/.test(replyText);
      if (alreadyEndsWithQuestion) {
        return {
          responseEnglish: replyText,
          responseUrdu: primaryMatch.responseUrdu,
          customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
          matchResult: primaryMatch,
          matchedEntryIds: Array.from(seenIds),
          updatedMemory: memory,
        };
      }
      sentences.push(replyText);
      urduParts.push(primaryMatch.responseUrdu);
    } else if (primaryMatch.matchTier === 'clarify' && primaryMatch.confidence >= 60) {
      return {
        responseEnglish: primaryMatch.responseEnglish,
        responseUrdu: primaryMatch.responseUrdu,
        customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
        matchResult: primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        updatedMemory: memory,
      };
    } else {
      const v = pickNonRepeatingVariant(memory, 'clarify', CLARIFICATION_VARIATIONS);
      memory.usedVariationIndices = v.updatedIndices;
      return {
        responseEnglish: v.text,
        responseUrdu:
          'براہِ کرم اپنی مطلوبہ پروڈکٹ، مقدار یا ملک کی مختصر وضاحت بتائیں تاکہ میں درست رہنمائی کر سکوں۔',
        customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
        matchResult: primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        updatedMemory: memory,
      };
    }
  }

  // Choose at most ONE helpful follow-up question that has NOT been answered or already asked
  let followUp = '';
  let followUpUrdu = '';

  if (!memory.product && !memory.askedTopics.includes('quantity')) {
    followUp = 'Which specific garment or team kit are you looking for?';
    followUpUrdu = 'آپ کو کون سی مخصوص پروڈکٹ یا ٹیم کٹ درکار ہے؟';
  } else if (!memory.quantity && !memory.askedTopics.includes('quantity')) {
    const v = pickNonRepeatingVariant(memory, 'ask_qty', QUANTITY_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('quantity');
    followUp = v.text;
    followUpUrdu = 'آپ کو اندازاً کتنی مقدار درکار ہے؟';
  } else if (!memory.orderType && !memory.askedTopics.includes('orderType')) {
    const v = pickNonRepeatingVariant(memory, 'ask_order_type', TEAM_OR_BUSINESS_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('orderType');
    followUp = v.text;
    followUpUrdu = 'کیا یہ آرڈر کسی ٹیم کے لیے ہے یا بزنس کے لیے؟';
  } else if (
    (memory.logoStatus === 'requested' || memory.logoStatus === null) &&
    !memory.askedTopics.includes('logoStatus')
  ) {
    const v = pickNonRepeatingVariant(memory, 'ask_logo', LOGO_STATUS_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('logoStatus');
    followUp = v.text;
    followUpUrdu = 'کیا آپ کے پاس لوگو کی فائل تیار ہے یا ہماری ٹیم ڈیزائن میں مدد کرے؟';
  } else if (!memory.destinationCountry && !memory.askedTopics.includes('destinationCountry')) {
    const v = pickNonRepeatingVariant(memory, 'ask_dest', DESTINATION_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('destinationCountry');
    followUp = v.text;
    followUpUrdu = 'آرڈر کس ملک میں بھیجنا ہے؟';
  } else if (!memory.customerContact && !memory.askedTopics.includes('contact')) {
    memory.askedTopics.push('contact');
    followUp =
      'Whenever you are ready for the owner to send a verified quote, you can share your name and email or WhatsApp contact.';
    followUpUrdu = 'جب آپ کوٹیشن کے لیے تیار ہوں تو اپنا نام اور ای میل یا واٹس ایپ نمبر شیئر کر دیں۔';
  }

  // Combine answered facts cleanly (up to 2-3 concise spoken sentences) + at most one natural follow-up
  const normalizedSentences = sentences
    .join(' ')
    .replace(/,\s+(?!I\b|I['’]|MOQ\b|Payoneer\b)([A-Z])/g, (_, ch: string) => `, ${ch.toLowerCase()}`)
    .trim();
  const splitClean = normalizedSentences
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 3);
  const coreEnglish = splitClean.join(' ');
  const includeFollowUp = Boolean(followUp && splitClean.length <= 2);
  const finalEnglish = includeFollowUp ? `${coreEnglish} ${followUp}`.trim() : coreEnglish;
  const finalUrdu = [...urduParts.slice(0, 3), includeFollowUp ? followUpUrdu : '']
    .filter(Boolean)
    .join(' ');

  return {
    responseEnglish: finalEnglish,
    responseUrdu: finalUrdu || primaryMatch.responseUrdu,
    customerUrduTranslation: buildCustomerUrduTranslation(clean, primaryMatch),
    matchResult: primaryMatch,
    matchedEntryIds: Array.from(seenIds),
    updatedMemory: memory,
  };
}
