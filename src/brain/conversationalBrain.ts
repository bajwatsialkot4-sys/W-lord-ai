import { STARTER_SALES_LIBRARY } from '../data/salesLibrary.ts';
import { matchDialogueScenario } from '../data/dialogueScenarios.ts';
import type { MatchResult, SalesLibraryCategory, SalesLibraryEntry } from '../types.ts';
import { matchCustomerInput, retrieveRelevantLibraryFacts } from '../utils/matchingEngine.ts';
import { buildCustomerUrduTranslation } from '../utils/urduAndSummary.ts';

export type FollowUpTopic =
  | 'smalltalk_mood'
  | 'smalltalk_intent'
  | 'product'
  | 'orderType'
  | 'logoStatus'
  | 'quantity'
  | 'destinationCountry'
  | 'decorationMethod'
  | 'contact';

export interface DiscussedItem {
  product: string;
  productUrdu: string;
  quantity: string | null;
  color: string | null;
}

export interface ConversationMemory {
  turnCount: number;
  greeted: boolean;
  smallTalkStage: 0 | 1 | 2 | 3;
  product: string | null;
  productUrdu: string | null;
  quantity: string | null;
  color: string | null;
  itemsDiscussed: DiscussedItem[];
  orderType: 'team' | 'business' | 'wholesale' | null;
  logoStatus: 'has_file' | 'needs_design' | 'requested' | null;
  decorationMethod: string | null;
  fabricPreference: string | null;
  destinationCountry: string | null;
  destinationUrdu: string | null;
  customerName: string | null;
  customerContact: string | null;
  askedTopics: FollowUpTopic[];
  lastAssistantQuestionTopic: FollowUpTopic | null;
  lastAssistantReplyEnglish: string;
  lastAssistantReplyUrdu: string;
  unansweredQuestions: string[];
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
    smallTalkStage: 0,
    product: null,
    productUrdu: null,
    quantity: null,
    color: null,
    itemsDiscussed: [],
    orderType: null,
    logoStatus: null,
    decorationMethod: null,
    fabricPreference: null,
    destinationCountry: null,
    destinationUrdu: null,
    customerName: null,
    customerContact: null,
    askedTopics: [],
    lastAssistantQuestionTopic: null,
    lastAssistantReplyEnglish: '',
    lastAssistantReplyUrdu: '',
    unansweredQuestions: [],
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
  {
    regex:
      /\b(baseball\s+(?:caps?|hats?)|caps?|hats?|beanies?|socks?|headbands?|wristbands?|sportswear\s+accessories|kit\s+bags?)\b/i,
    en: 'caps & accessories',
    ur: 'کیپس اور ایکسیسریز',
  },
  {
    regex: /\b(football|soccer|footy)\s*(jerseys?|kits?|uniforms?|shirts?)?\b/i,
    en: 'football jerseys',
    ur: 'فٹ بال جرسیز',
  },
  {
    regex: /\bbasketball\s*(jerseys?|kits?|uniforms?|shorts?)?\b/i,
    en: 'basketball uniforms',
    ur: 'باسکٹ بال یونیفارمز',
  },
  {
    regex: /\b(baseball|softball)(?!\s+(?:caps?|hats?))\s*(jerseys?|uniforms?|kits?)?\b/i,
    en: 'baseball uniforms',
    ur: 'بیس بال یونیفارمز',
  },
  { regex: /\bhockey\s*(jerseys?|uniforms?)?\b/i, en: 'hockey jerseys', ur: 'ہاکی جرسیز' },
  {
    regex:
      /\b(?:cowhide\s+|sheep\s+|genuine\s+)?leather\s*(?:biker|racing|varsity|motorcycle|motorbike)?\s*jackets?\b|\bleather\s+(?:outerwear|sleeves?)\b/i,
    en: 'leather jackets',
    ur: 'لیدر جیکٹس',
  },
  {
    regex: /\b(varsity|windbreaker|puffer|warm[- ]?up)\s*jackets?\b|\bjackets?\b/i,
    en: 'jackets',
    ur: 'جیکٹس',
  },
  { regex: /\b(tracksuits?|sweatsuits?|trackies?)\b/i, en: 'tracksuits', ur: 'ٹریک سوٹس' },
  { regex: /\b(hoodies?|hoody|hoddies?|who\s*dies?)\b/i, en: 'hoodies', ur: 'ہوڈیز' },
  { regex: /\b(sweatshirts?|crewnecks?|jumpers?)\b/i, en: 'sweatshirts', ur: 'سویٹ شرٹس' },
  { regex: /\bpolo\s*(shirts?)?\b|\bpolos\b/i, en: 'polo shirts', ur: 'پولو شرٹس' },
  { regex: /\b(t-?shirts?|tshrts?|tea\s*shirts?|tees?)\b/i, en: 'T-shirts', ur: 'ٹی شرٹس' },
  { regex: /\b(joggers?|sweatpants?)\b/i, en: 'joggers', ur: 'جاگرز' },
  { regex: /\bshorts?\b/i, en: 'sports shorts', ur: 'اسپورٹس شارٹس' },
  { regex: /\bjerseys?\b/i, en: 'sports jerseys', ur: 'اسپورٹس جرسیز' },
  {
    regex: /\b(sportswear|activewear|uniforms?)\b/i,
    en: 'custom sportswear',
    ur: 'کسٹم اسپورٹس ویئر',
  },
];

const COUNTRY_DEFINITIONS: Array<{ regex: RegExp; en: string; ur: string }> = [
  {
    regex:
      /\b(usa|u\.s\.a\.?|united states|america|california|texas|florida|new york|chicago|miami|atlanta|los angeles|new jersey)\b/i,
    en: 'the USA',
    ur: 'امریکہ (USA)',
  },
  {
    regex: /\b(uk|u\.k\.?|united kingdom|england|britain|london|manchester|birmingham|leeds|glasgow)\b/i,
    en: 'the UK',
    ur: 'برطانیہ (UK)',
  },
  {
    regex: /\b(canada|toronto|vancouver|ontario|montreal|calgary|alberta)\b/i,
    en: 'Canada',
    ur: 'کینیڈا',
  },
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
    const lastUsed = prevUsed[prevUsed.length - 1];
    chosenIdx = typeof lastUsed === 'number' ? (lastUsed + 1) % options.length : 0;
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
  const digitMatch = text.match(
    /\b(?:make\s+it|change\s+(?:it\s+)?to|update\s+(?:it\s+)?to|instead\s+of\s+\d+[^0-9]{0,12})?(\d{1,5})\s*(pieces?|pcs|units?|sets?|jerseys?|kits?|hoodies?|shirts?|t-?shirts?|tees?|tracksuits?|jackets?|shorts?|pairs?)?\b/i
  );
  if (digitMatch) {
    const rawNum = Number(digitMatch[1]);
    if (rawNum > 0 && rawNum < 100000 && !/\+?\d[\d\s-]{6,}/.test(digitMatch[0])) {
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

function extractProductsMentionedInTurn(text: string): Array<{ en: string; ur: string }> {
  const found: Array<{ en: string; ur: string }> = [];
  const seen = new Set<string>();
  for (const prod of PRODUCT_DEFINITIONS) {
    if (prod.regex.test(text) && !seen.has(prod.en)) {
      seen.add(prod.en);
      found.push({ en: prod.en, ur: prod.ur });
    }
  }
  // If specific jersey sub-type matched (e.g. football jerseys), omit generic 'sports jerseys' duplicate
  if (
    seen.has('sports jerseys') &&
    (seen.has('football jerseys') ||
      seen.has('basketball uniforms') ||
      seen.has('baseball uniforms') ||
      seen.has('hockey jerseys'))
  ) {
    return found.filter((x) => x.en !== 'sports jerseys');
  }
  return found;
}

function extractItemQuantitiesFromClauses(
  customerText: string,
  prevMemory: ConversationMemory
): { items: DiscussedItem[]; addedNewItem: boolean } {
  const clauses = customerText
    .split(/(?:[?;!]+|\s*,\s*(?:and\s+|also\s+)?|\s+\band\s+(?:also\s+)?|\s+\balso\s+|\s+\bplus\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items = prevMemory.itemsDiscussed.map((item) => ({ ...item }));
  let addedNewItem = false;

  // Handle explicit removal like "forget the hoodies" / "remove hoodies"
  const removeMatch = customerText.match(
    /\b(?:forget|remove|drop|skip|cancel)\s+(?:the\s+)?(hoodies?|t-?shirts?|jerseys?|tracksuits?|jackets?|caps?|shorts?|polo\s*shirts?|sweatshirts?)\b/i
  );
  if (removeMatch) {
    const rmProducts = extractProductsMentionedInTurn(removeMatch[1]);
    if (rmProducts.length > 0) {
      const filtered = items.filter((it) => it.product !== rmProducts[0].en);
      return { items: filtered, addedNewItem: false };
    }
  }

  const isExplicitSwitch = /\binstead\b/i.test(customerText);

  for (const clause of clauses) {
    const prods = extractProductsMentionedInTurn(clause);
    const sameQtyRef =
      /\b(same\s+(?:quantity|amount|qty|count|pieces?|units?|sets?|number))\b/i.test(clause) ||
      (isExplicitSwitch && prods.length > 0 && prevMemory.quantity)
        ? prevMemory.quantity
        : null;
    const qty = extractWordOrDigitQuantity(clause) || sameQtyRef;
    const colMatch = clause.match(COLOR_REGEX);
    const col = colMatch ? colMatch[1].toLowerCase() : null;

    if (prods.length > 0) {
      for (const p of prods) {
        const isGeneric = p.en === 'sports jerseys' || p.en === 'custom sportswear';
        if (isGeneric && items.length > 0) {
          // Attach quantity update (e.g., "make it 75 jerseys") to the matching specific jersey item if present
          const matchingSpecific = items.find((x) =>
            p.en === 'sports jerseys' ? /jersey|uniform/i.test(x.product) : true
          );
          if (matchingSpecific) {
            if (qty) matchingSpecific.quantity = qty;
            if (col) matchingSpecific.color = col;
            continue;
          }
        }
        const existing = items.find((x) => x.product === p.en);
        if (existing) {
          if (qty) existing.quantity = qty;
          if (col) existing.color = col;
        } else {
          items.push({
            product: p.en,
            productUrdu: p.ur,
            quantity: qty,
            color: col,
          });
          addedNewItem = true;
        }
      }
    } else if (qty && items.length > 0 && clauses.length === 1) {
      items[0].quantity = qty;
    }
  }

  return { items, addedNewItem };
}

function addUnansweredQuestion(list: string[], item: string) {
  if (!item.trim()) return;
  if (!list.includes(item)) {
    list.push(item);
    if (list.length > 8) list.shift();
  }
}

function updateMemoryFromTurn(
  prev: ConversationMemory,
  customerText: string
): {
  memory: ConversationMemory;
  quantityChanged: boolean;
  previousQuantity: string | null;
  addedSecondaryItem: boolean;
} {
  const { items, addedNewItem } = extractItemQuantitiesFromClauses(customerText, prev);

  const next: ConversationMemory = {
    ...prev,
    turnCount: prev.turnCount + 1,
    itemsDiscussed: items,
    askedTopics: [...prev.askedTopics],
    unansweredQuestions: [...(prev.unansweredQuestions || [])],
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
  if (items.length > 0 && (!next.product || !items.some((x) => x.product === next.product))) {
    next.product = items[0].product;
    next.productUrdu = items[0].productUrdu;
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
  } else if (
    /\b(company|business|corporate|brand|startup|merch|merchandise|staff|event)\b/i.test(customerText)
  ) {
    if (
      /\b(for\s+(?:my|our|a)\s+(?:company|business|brand|store|event|staff)|business\s+order)\b/i.test(
        customerText
      ) ||
      prev.lastAssistantQuestionTopic === 'orderType'
    ) {
      next.orderType = 'business';
    }
  }

  if (
    /\b(already have|have a|got the|ready|vector|ai file|pdf|png|svg|eps|here is my logo)\b/i.test(
      customerText
    ) &&
    (/\b(logo|design|artwork|file|vector|pdf|png|svg)\b/i.test(customerText) ||
      prev.lastAssistantQuestionTopic === 'logoStatus')
  ) {
    next.logoStatus = 'has_file';
  } else if (
    /\b(need\s+(?:a\s+)?design|help\s+(?:with\s+)?(?:the\s+)?design|no\s+logo|don['’]?t\s+have\s+(?:a\s+)?logo|create\s+(?:a\s+)?logo)\b/i.test(
      customerText
    )
  ) {
    next.logoStatus = 'needs_design';
  } else if (
    /\b(logo|crest|badge|patch|private label|brand name|embroid|print|sublimat)\b/i.test(customerText)
  ) {
    if (!next.logoStatus) {
      next.logoStatus = 'requested';
    }
  }

  // Handle brief yes/no answers against the exact topic AI asked on the previous turn
  const isShortAffirmative = /^(yes|yeah|yep|sure|i do|we do|yes please|ready|got it)\b[.!]?$/i.test(
    customerText.trim()
  );
  const isShortNegative = /^(no|nope|not yet|don['’]?t have it|no file|need help)\b[.!]?$/i.test(
    customerText.trim()
  );
  if (prev.lastAssistantQuestionTopic === 'logoStatus') {
    if (isShortAffirmative) next.logoStatus = 'has_file';
    else if (isShortNegative) next.logoStatus = 'needs_design';
  }

  if (/\bsublimat/i.test(customerText)) next.decorationMethod = 'sublimation';
  else if (/\bembroid/i.test(customerText)) next.decorationMethod = 'embroidery';
  else if (/\bscreen\s*print/i.test(customerText)) next.decorationMethod = 'screen printing';
  else if (/\bpuff\s*print/i.test(customerText)) next.decorationMethod = 'puff print';
  else if (/\bdtf\b/i.test(customerText)) next.decorationMethod = 'DTF printing';
  else if (/\bdtg\b/i.test(customerText)) next.decorationMethod = 'DTG printing';

  if (/\b(cotton|polyester|fleece|french terry|pique|mesh|gsm)\b/i.test(customerText)) {
    const fMatch = customerText.match(
      /\b(\d{2,3}\s*gsm|cotton|polyester|fleece|french terry|pique|mesh)\b/i
    );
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
  const nameMatch = customerText.match(
    /(?:my name is|i am|this is)\s+([A-Z]?[a-z]+(?:\s+[A-Z]?[a-z]+)?)/i
  );
  if (nameMatch) {
    next.customerName = nameMatch[1].trim();
  }

  return {
    memory: next,
    quantityChanged,
    previousQuantity,
    addedSecondaryItem: addedNewItem && prev.itemsDiscussed.length > 0,
  };
}

const GREETING_ONLY_VARIATIONS: Array<{ en: string; ur: string }> = [
  {
    en: 'Hello! Welcome to W Lord Market. How are you doing today?',
    ur: 'ہیلو! W Lord Market میں خوش آمدید۔ آج آپ کا دن کیسا جا رہا ہے؟',
  },
  {
    en: 'Hi there! Thanks for calling W Lord Market. How is your day going so far?',
    ur: 'ہیلو! W Lord Market سے رابطہ کرنے کا شکریہ۔ آج آپ کا دن کیسا گزر رہا ہے؟',
  },
  {
    en: 'Hello! Great to connect with you at W Lord Market. How are you doing today?',
    ur: 'ہیلو! W Lord Market پر آپ سے بات کر کے خوشی ہوئی۔ آج آپ کیسے ہیں؟',
  },
  {
    en: "Hey there! Welcome to W Lord Market in Sialkot. Hope you're having a good day—how are you doing?",
    ur: 'ہیلو! سیالکوٹ سے W Lord Market میں خوش آمدید۔ امید ہے آپ کا دن اچھا گزر رہا ہوگا—آپ کیسے ہیں؟',
  },
];

const SMALLTALK_INTENT_VARIATIONS: Array<{ en: string; ur: string }> = [
  {
    en: "That's great! Hope your day is going well. Are you looking for something specific today, or just exploring our collection?",
    ur: 'بہت خوب! امید ہے آپ کا دن اچھا گزر رہا ہوگا۔ کیا آپ آج کوئی خاص پروڈکٹ تلاش کر رہے ہیں یا بس ہماری کلیکشن دیکھ رہے ہیں؟',
  },
  {
    en: 'Glad to hear that! Are you looking for a specific garment or team order, or just browsing to see what we make?',
    ur: 'یہ سن کر اچھا لگا! کیا آپ کوئی خاص گارمنٹ یا ٹیم آرڈر بنوانا چاہتے ہیں یا بس ہماری پروڈکٹس کے بارے میں معلومات لے رہے ہیں؟',
  },
];

const PRODUCT_ACK_VARIATIONS = [
  (desc: string) => `We can definitely help with ${desc}.`,
  (desc: string) => `Got it—we manufacture ${desc} right here in Sialkot.`,
  (desc: string) => `Of course, ${desc} are right in our wheelhouse.`,
  (desc: string) => `That sounds great—we would be happy to produce ${desc} for you.`,
  (desc: string) => `Yes, we make custom ${desc} to your specs.`,
  (desc: string) => `Perfect, we can take care of ${desc}.`,
  (desc: string) => `Absolutely—we regularly manufacture ${desc}.`,
  (desc: string) => `Sounds good, we can put together ${desc} for your order.`,
];

const TEAM_OR_BUSINESS_FOLLOWUPS = [
  'Are these for a team or a business order?',
  'Is this order for a sports club or a business brand?',
  'Will these be for a local team or a company order?',
  'Are you ordering these for a club team or for your business?',
  'Just so I guide you best, are these for a team or a company?',
];

const LOGO_STATUS_FOLLOWUPS = [
  'Do you already have a logo file, or would you like our team to help with the design?',
  'Do you have your logo artwork ready, or should our designers help prepare it?',
  'Have you got a logo file ready to send, or do you need design help?',
  'Is your artwork ready to go, or would you like help preparing the design?',
];

const DESTINATION_FOLLOWUPS = [
  'Which country should we ship the order to?',
  'Where will these be shipped?',
  'Which destination country are you located in?',
  'What country are we delivering to?',
];

const QUANTITY_FOLLOWUPS = [
  'Roughly how many pieces are you planning to order?',
  'About what quantity do you have in mind?',
  'How many sets or pieces are you looking to get made?',
  'Roughly how many units would you like to start with?',
];

const QUOTE_HANDOFF_VARIATIONS = [
  'Because pricing depends on fabric, artwork, and quantity, I will confirm an exact verified quote with our owner.',
  'Final pricing varies by fabric weight, logo work, and total count, so our owner will verify the exact rate for you.',
  'I will pass these exact details to our owner so we can give you an accurate, confirmed quotation.',
  'Rather than guessing a rate, I am noting everything so our owner can send a verified quote.',
  'Let me note these details for our owner so you receive an accurate, confirmed quote.',
];

const MOQ_HANDOFF_VARIATIONS = [
  'Minimum order quantities depend on the garment and customization method, and I will verify the exact MOQ with our owner for this item.',
  'MOQ varies based on whether the order uses sublimation, printing, or embroidery, so our owner will confirm the exact minimum for you.',
  'Rather than giving a rough minimum, let me confirm the exact MOQ for your style with our owner.',
  'Our owner confirms the exact minimum order quantity once your garment and branding style are checked.',
];

const PAYONEER_VARIATIONS = [
  'Our intended international payment method is Payoneer, and our owner shares approved Payoneer instructions directly once your quote is finalized.',
  'We use Payoneer for international orders; our owner provides the official Payoneer instructions after confirming your order summary.',
  'Yes, Payoneer is our standard international payment method, with verified details sent by our owner once your quote is ready.',
];

const UNSUPPORTED_VARIATIONS = [
  'We specialize in custom sportswear, team uniforms, and apparel from Sialkot rather than that item, though I can note your request for our owner to double-check.',
  'That item falls outside our main clothing and sportswear line, so I will note it for our owner to confirm rather than guessing.',
  'Our factory focuses on custom jerseys, hoodies, jackets, tracksuits, and T-shirts—I can ask our owner if that request is possible.',
];

const CLARIFICATION_VARIATIONS = [
  'Could you share which garment style you are looking for, or what quantity and country you have in mind?',
  'To guide you accurately, could you let me know which product you need or roughly how many pieces?',
  'Could you clarify which clothing item, customization, or shipping detail you are checking on?',
  'Are you looking for custom team kits, hoodies, T-shirts, or shipping and order info?',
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

function formatQtyWithProduct(quantity: string | null, color: string | null, product: string | null): string {
  const parts: string[] = [];
  if (quantity) {
    // Turn "75 pieces" + "football jerseys" into natural spoken "75 football jerseys"
    if (product && /^\d+\s+pieces$/i.test(quantity)) {
      parts.push(quantity.replace(/\s+pieces$/i, ''));
    } else {
      parts.push(quantity);
    }
  }
  if (color) parts.push(color);
  if (product) parts.push(product);
  else parts.push('custom apparel');
  return parts.join(' ');
}

function buildProductDescriptor(memory: ConversationMemory): string | null {
  if (memory.itemsDiscussed.length >= 2) {
    const formatted = memory.itemsDiscussed
      .slice(0, 3)
      .map((it) => formatQtyWithProduct(it.quantity, it.color, it.product))
      .join(' and ');
    if (formatted) return formatted;
  }
  if (!memory.product && !memory.quantity && !memory.color) return null;
  return formatQtyWithProduct(memory.quantity, memory.color, memory.product);
}

function isSimpleGreetingOnly(text: string): boolean {
  const norm = text.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  return /^(hi|hello|hey|good morning|good afternoon|good evening|salam|assalam o alaikum|hi there|hello there|hey there|how are you|how are you doing|hows it going|anyone there)$/.test(
    norm
  );
}

function isCasualMoodReplyOnly(text: string): boolean {
  const norm = text.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  if (!norm || norm.split(' ').length > 10) return false;
  if (PRODUCT_DEFINITIONS.some((p) => p.regex.test(text))) return false;
  if (/\b(price|cost|moq|ship|deliver|payoneer|sample|order|quote|logo|fabric|size)\b/i.test(text)) {
    return false;
  }
  return /\b(good|great|fine|well|doing good|doing well|doing great|not bad|pretty good|alhamdulillah|amazing|wonderful|i am ok|im ok|how about you|and you|yourself|thanks|thank you)\b/i.test(
    norm
  );
}

function isHoldOrWaitCommand(text: string): boolean {
  const norm = text.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  return /^(?:(?:wait|hold on|hang on|pause|give me|just)(?:\s+(?:please|a|one|a few|two)\s*(?:sec|second|seconds|moment|minute|minutes))?|(?:one|just a)\s+(?:sec|second|moment|minute))(?:\s+please)?$/.test(
    norm
  );
}

function isRepeatCommand(text: string): boolean {
  const norm = text.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  return /^(?:(?:please\s+)?(?:repeat|repeat that|can you repeat that|could you repeat that|say that again|can you say that again|what did you say|pardon|excuse me|sorry what was that|one more time)(?:\s+please)?)$/.test(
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
  const alreadyNamesProduct = PRODUCT_DEFINITIONS.some((p) => p.regex.test(cleanText));
  if (alreadyNamesProduct) {
    return { resolvedText: cleanText, usedContextProduct: false };
  }
  const hasPronounRef =
    /\b(it|that one|that item|this item|those|them|these|this design|the same|same design)\b/i.test(
      cleanText
    );
  if (!hasPronounRef) {
    return { resolvedText: cleanText, usedContextProduct: false };
  }
  const resolved = cleanText
    .replace(
      /\b(that one|that item|this item|this design|the same|same design|those|them)\b/gi,
      prevMemory.product
    )
    .replace(/\b(for|about|on|ship|make|price|cost|is|of)\s+it\b/gi, `$1 ${prevMemory.product}`);

  return { resolvedText: resolved, usedContextProduct: true };
}

function chooseNextFollowUp(memory: ConversationMemory): {
  topic: FollowUpTopic | null;
  en: string;
  ur: string;
} {
  if (!memory.product && !memory.askedTopics.includes('product')) {
    memory.askedTopics.push('product');
    return {
      topic: 'product',
      en: 'Which specific garment or team kit are you looking for?',
      ur: 'آپ کو کون سی مخصوص پروڈکٹ یا ٹیم کٹ درکار ہے؟',
    };
  }
  if (!memory.quantity && !memory.askedTopics.includes('quantity')) {
    const v = pickNonRepeatingVariant(memory, 'ask_qty', QUANTITY_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('quantity');
    return {
      topic: 'quantity',
      en: v.text,
      ur: 'آپ کو اندازاً کتنی مقدار درکار ہے؟',
    };
  }
  if (!memory.orderType && !memory.askedTopics.includes('orderType')) {
    const v = pickNonRepeatingVariant(memory, 'ask_order_type', TEAM_OR_BUSINESS_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('orderType');
    return {
      topic: 'orderType',
      en: v.text,
      ur: 'کیا یہ آرڈر کسی ٹیم کے لیے ہے یا بزنس کے لیے؟',
    };
  }
  if (
    (memory.logoStatus === 'requested' || memory.logoStatus === null) &&
    !memory.askedTopics.includes('logoStatus')
  ) {
    const v = pickNonRepeatingVariant(memory, 'ask_logo', LOGO_STATUS_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('logoStatus');
    return {
      topic: 'logoStatus',
      en: v.text,
      ur: 'کیا آپ کے پاس لوگو کی فائل تیار ہے یا ہماری ٹیم ڈیزائن میں مدد کرے؟',
    };
  }
  if (!memory.destinationCountry && !memory.askedTopics.includes('destinationCountry')) {
    const v = pickNonRepeatingVariant(memory, 'ask_dest', DESTINATION_FOLLOWUPS);
    memory.usedVariationIndices = v.updatedIndices;
    memory.askedTopics.push('destinationCountry');
    return {
      topic: 'destinationCountry',
      en: v.text,
      ur: 'آرڈر کس ملک میں بھیجنا ہے؟',
    };
  }
  if (!memory.customerContact && !memory.askedTopics.includes('contact')) {
    memory.askedTopics.push('contact');
    return {
      topic: 'contact',
      en: 'Whenever you are ready for the owner to send a verified quote, you can share your name and email or WhatsApp contact.',
      ur: 'جب آپ کوٹیشن کے لیے تیار ہوں تو اپنا نام اور ای میل یا واٹس ایپ نمبر شیئر کر دیں۔',
    };
  }
  return { topic: null, en: '', ur: '' };
}

function finalizeReply(params: {
  english: string;
  urdu: string;
  cleanCustomer: string;
  primaryMatch: MatchResult;
  matchedEntryIds: string[];
  memory: ConversationMemory;
  askedTopic: FollowUpTopic | null;
}): ContextualReplyResult {
  const { english, urdu, cleanCustomer, primaryMatch, matchedEntryIds, memory, askedTopic } = params;
  memory.lastAssistantQuestionTopic = askedTopic;
  memory.lastAssistantReplyEnglish = english;
  memory.lastAssistantReplyUrdu = urdu;
  return {
    responseEnglish: english,
    responseUrdu: urdu,
    customerUrduTranslation: buildCustomerUrduTranslation(cleanCustomer, primaryMatch),
    matchResult: primaryMatch,
    matchedEntryIds,
    updatedMemory: memory,
  };
}

export function composeContextualSalesReply(
  customerText: string,
  prevMemory: ConversationMemory,
  library: SalesLibraryEntry[] = STARTER_SALES_LIBRARY
): ContextualReplyResult {
  const clean = customerText.trim();
  const { resolvedText, usedContextProduct } = resolveContextualReferences(clean, prevMemory);
  const { memory, quantityChanged, addedSecondaryItem } = updateMemoryFromTurn(prevMemory, clean);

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

  // 0. Conversational voice pacing commands: Hold/Wait or Repeat previous reply
  if (isHoldOrWaitCommand(clean)) {
    return finalizeReply({
      english: 'Of course, take your time—I am listening whenever you are ready.',
      urdu: 'جی بالکل، آرام سے بات کریں—جب آپ تیار ہوں میں سن رہی ہوں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory: { ...memory, turnCount: prevMemory.turnCount + 1 },
      askedTopic: prevMemory.lastAssistantQuestionTopic,
    });
  }

  if (isRepeatCommand(clean) && prevMemory.lastAssistantReplyEnglish) {
    const repeatedEn = prevMemory.lastAssistantReplyEnglish.startsWith('Sure—')
      ? prevMemory.lastAssistantReplyEnglish
      : `Sure—${prevMemory.lastAssistantReplyEnglish.charAt(0).toLowerCase()}${prevMemory.lastAssistantReplyEnglish.slice(1)}`;
    return finalizeReply({
      english: repeatedEn,
      urdu: prevMemory.lastAssistantReplyUrdu || 'جی بالکل، میں نے یہی تفصیل بتائی تھی۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: prevMemory.lastAssistantQuestionTopic,
    });
  }

  // 1. Direct identity question (honest disclosure when asked)
  if (isBotIdentityQuestion(clean)) {
    return finalizeReply({
      english:
        "I'm the W LORD AI sales representative for W Lord Market in Sialkot, Pakistan. I use an automated voice here, and I can help with product options, custom logos, shipping, and passing confirmed quote details to our owner. What are you looking to manufacture?",
      urdu: 'میں سیالکوٹ، پاکستان میں W Lord Market کی W LORD AI سیلز نمائندہ ہوں۔ میں پروڈکٹس، کسٹم لوگو، شپنگ اور اونر کو کوٹیشن کی تفصیلات پہنچانے میں آپ کی مدد کر سکتی ہوں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory: { ...memory, greeted: true },
      askedTopic: 'product',
    });
  }

  // 2. Unsupported non-apparel item
  if (UNSUPPORTED_ITEM_REGEX.test(clean)) {
    const v = pickNonRepeatingVariant(memory, 'unsupported', UNSUPPORTED_VARIATIONS);
    memory.usedVariationIndices = v.updatedIndices;
    return finalizeReply({
      english: v.text,
      urdu: 'ہم سیالکوٹ میں بنیادی طور پر کسٹم اسپورٹس ویئر اور ملبوسات تیار کرتے ہیں، یہ آئٹم ہماری مرکزی کیٹلاگ میں نہیں ہے تاہم میں اونر سے تصدیق کے لیے نوٹ کر لیتی ہوں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: prevMemory.lastAssistantQuestionTopic,
    });
  }

  // 3. Friendly human-style opening (1-3 short casual exchanges, skipped automatically if customer asks business details)
  if (isSimpleGreetingOnly(clean)) {
    if (!memory.greeted) {
      const idx = memory.turnCount % GREETING_ONLY_VARIATIONS.length;
      const g = GREETING_ONLY_VARIATIONS[idx];
      memory.greeted = true;
      memory.smallTalkStage = 1;
      return finalizeReply({
        english: g.en,
        urdu: g.ur,
        cleanCustomer: clean,
        primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        memory,
        askedTopic: 'smalltalk_mood',
      });
    }
    return finalizeReply({
      english: "I'm right here listening—are you looking for something specific today, or just exploring?",
      urdu: 'جی میں سن رہی ہوں—بتائیں کیا آپ آج کوئی خاص پروڈکٹ تلاش کر رہے ہیں یا بس دیکھ رہے ہیں؟',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: prevMemory.lastAssistantQuestionTopic,
    });
  }

  if (
    prevMemory.lastAssistantQuestionTopic === 'smalltalk_mood' &&
    memory.smallTalkStage < 2 &&
    isCasualMoodReplyOnly(clean)
  ) {
    memory.greeted = true;
    memory.smallTalkStage = 2;
    const askedBack = /\b(how about you|and you|how are you|yourself|doing good\??$)\b/i.test(clean);
    const v = SMALLTALK_INTENT_VARIATIONS[memory.turnCount % SMALLTALK_INTENT_VARIATIONS.length];
    const replyEn = askedBack
      ? `I'm doing great, thank you for asking! ${v.en}`
      : v.en;
    const replyUr = askedBack
      ? `الحمدللہ، میں بالکل ٹھیک ہوں، پوچھنے کا شکریہ! ${v.ur}`
      : v.ur;
    return finalizeReply({
      english: replyEn,
      urdu: replyUr,
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'smalltalk_intent',
    });
  }

  memory.greeted = true;
  memory.smallTalkStage = 3;

  // Detect transactional, emotional & support intents present in this turn
  const asksPrice =
    /\b(price|cost|rate|quote|quotation|how much|charge for|cost of|price range|discount|usd|dollar)\b/i.test(
      clean
    ) ||
    allCategories.has('pricing_quotations_negotiation') ||
    allCategories.has('pricing_quotation');
  const asksMoq =
    /\b(moq|minimum|smallest batch|min qty|at least how many)\b/i.test(clean) ||
    allCategories.has('moq_wholesale_inquiries') ||
    allCategories.has('moq_wholesale');
  const asksShipping =
    /\b(ship|shipping|deliver|delivery|tracking|customs|freight|courier|dhl|fedex|ups)\b/i.test(
      clean
    ) ||
    Boolean(memory.destinationCountry && /\b(to|in|ship|deliver|from)\b/i.test(clean)) ||
    allCategories.has('shipping_tracking_customs') ||
    allCategories.has('shipping_delivery');
  const asksTurnaround =
    /\b(how\s+fast|how\s+soon|how\s+long|turnaround|lead\s+time|delivery\s+time|production\s+time|rush|urgent)\b/i.test(
      clean
    );
  const asksPayment =
    /\b(pay|payoneer|payment|invoice|wire|bank|card|paypal|deposit)\b/i.test(clean) ||
    allCategories.has('payment_payoneer_billing') ||
    allCategories.has('payment_payoneer');
  const asksSample = /\b(sample|prototype|mockup)\b/i.test(clean);
  const asksTechnicalOrCustom =
    /\b(sublimat|embroid|screen\s*print|puff\s*print|dtf|dtg|fabric|gsm|cotton|polyester|fleece|french\s*terry|size|chart|pantone|label|tag|startup|process|workflow|cut\s+and\s+sew|pilling|shrink|fade|bleed|inspection|crest|patch|twill|chenille|3d)\b/i.test(
      clean
    );
  const asksChannelOrIntro =
    /\b(whatsapp|instagram|tiktok|facebook|social\s*media|reels|salman\s*sports|arslan\s*sports|salman\s*fkt|w\s*lord\s*market|scam|scammed|trust|guarantee\s+delivery)\b/i.test(
      clean
    );
  const asksCertification = /\b(iso|bsci|oeko|certif)\b/i.test(clean);

  // Track owner-verified open questions so continuity handoff & summaries preserve them cleanly
  const targetProdLabel = buildProductDescriptor(memory) || 'custom order';
  if (asksPrice) addUnansweredQuestion(memory.unansweredQuestions, `Verified quote for ${targetProdLabel}`);
  if (asksMoq) addUnansweredQuestion(memory.unansweredQuestions, `MOQ confirmation for ${targetProdLabel}`);
  if (asksSample) addUnansweredQuestion(memory.unansweredQuestions, `Sample terms for ${targetProdLabel}`);
  if (asksShipping || asksTurnaround) {
    addUnansweredQuestion(
      memory.unansweredQuestions,
      `Shipping rate & timeline${memory.destinationCountry ? ` to ${memory.destinationCountry}` : ''}`
    );
  }
  if (asksCertification) {
    addUnansweredQuestion(memory.unansweredQuestions, 'Official factory certification verification');
  }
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

  // Special immediate empathy/escalation/closing states
  if (isAngryOrFrustrated) {
    return finalizeReply({
      english:
        'I completely understand your frustration, and I am genuinely sorry for this experience. Please share your name, contact info, and order issue so I can escalate it straight to our business owner right now.',
      urdu: 'میں آپ کی ناراضگی کو پوری طرح سمجھتی ہوں اور اس تکلیف پر معذرت خواہ ہوں۔ براہِ کرم اپنا نام، رابطہ اور مسئلے کی تفصیل بتائیں تاکہ میں ابھی اونر تک پہنچا کر فوری حل کرواؤں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'contact',
    });
  }

  if (hasDelayedResponseComplaint) {
    return finalizeReply({
      english:
        'I sincerely apologize for keeping you waiting on a reply. Please share your name, WhatsApp or email, and what you asked about so I can flag it for immediate priority follow-up by our owner.',
      urdu: 'جواب میں تاخیر کے لیے دل سے معذرت خواہ ہیں۔ براہِ کرم اپنا نام، واٹس ایپ یا ای میل اور سوال بتائیں تاکہ اونر فوری ترجیحی جواب دے سکیں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'contact',
    });
  }

  if (asksOrderChange) {
    return finalizeReply({
      english:
        'No problem—please share the exact change to your quantity, sizes, color, logo, or address along with your contact info. I will pass it urgently to our owner and production team to check your cutting stage.',
      urdu: 'کوئی مسئلہ نہیں—براہِ کرم مقدار، سائزز، رنگ، لوگو یا پتے کی تبدیلی اور اپنا رابطہ بتائیں۔ میں فوری طور پر اونر اور پروڈکشن ٹیم کو کٹنگ اسٹیج چیک کرنے کے لیے بھیج دوں گی۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'contact',
    });
  }

  if (isConfusedBuyer && !asksPrice && !asksMoq && !asksShipping) {
    return finalizeReply({
      english:
        'No worries at all—let us keep it super simple! Just tell me which garment you want, roughly how many pieces, and your destination country, and our team will guide you step by step.',
      urdu: 'بالکل پریشان نہ ہوں—ہم اسے بہت آسان رکھتے ہیں! بس یہ بتائیں کہ کون سی پروڈکٹ، اندازاً کتنی مقدار اور کس ملک میں بھیجنا ہے، باقی سائز، لوگو اور قیمت میں ہم قدم بہ قدم مدد کریں گے۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: !memory.product ? 'product' : !memory.quantity ? 'quantity' : 'destinationCountry',
    });
  }

  if (asksCertification) {
    return finalizeReply({
      english:
        'We operate from Sialkot, Pakistan as W Lord Market, Salman Sports SKT, Arslan Sports, and Salman FKT. For specific certifications or factory audit documents, I will note your request so our owner can share verified details directly.',
      urdu: 'ہم سیالکوٹ، پاکستان سے W Lord Market، Salman Sports SKT، Arslan Sports اور Salman FKT کے طور پر کام کرتے ہیں۔ کسی بھی مخصوص سرٹیفیکیشن یا دستاویز کے لیے میں اونر تک آپ کی درخواست پہنچا دوں گی۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: prevMemory.lastAssistantQuestionTopic,
    });
  }

  if (hasComplaint) {
    return finalizeReply({
      english:
        "I'm really sorry to hear there's an issue. Please share your order details, contact info, and what happened, and I will pass it straight to our owner and team so we can review and resolve it quickly.",
      urdu: 'اس مسئلے کے بارے میں سن کر افسوس ہوا۔ براہِ کرم اپنے آرڈر کی تفصیل، رابطہ نمبر اور مسئلہ بتائیں تاکہ میں فوری طور پر اونر اور ٹیم تک پہنچا کر حل کروا سکوں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'contact',
    });
  }

  if (asksOrderUpdate) {
    return finalizeReply({
      english:
        'I do not have live factory floor tracking here, so I will not guess your status. Please share your name, email or WhatsApp number, and order reference so our owner can send an accurate update right away.',
      urdu: 'میرے پاس یہاں لائیو آرڈر ٹریکنگ تک رسائی نہیں، اس لیے براہِ کرم اپنا نام، ای میل یا واٹس ایپ اور آرڈر ریفرنس شیئر کریں تاکہ ہمارے اونر فوری طور پر درست اپ ڈیٹ فراہم کریں۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: 'contact',
    });
  }

  if (/\b(bye|goodbye|talk soon|thanks for the help|thank you so much)\b/i.test(clean) && clauses.length === 1) {
    return finalizeReply({
      english:
        'Thank you for reaching out to W Lord Market. Anytime you are ready with your order details, feel free to contact us—have a wonderful day!',
      urdu: 'W Lord Market سے رابطہ کرنے کا شکریہ۔ جب بھی آپ آرڈر کی تفصیلات کے ساتھ تیار ہوں دوبارہ رابطہ کریں—آپ کا دن اچھا گزرے!',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: null,
    });
  }

  if (memory.customerContact && /\S+@\S+\.\S+|\+?\d[\d\s-]{6,}/.test(clean)) {
    const desc = buildProductDescriptor(memory);
    const summaryBit = desc ? ` for your ${desc}` : '';
    return finalizeReply({
      english: `Thank you, I have noted your contact details${summaryBit}. Our owner will review everything, confirm final pricing and shipping, and send approved Payoneer instructions directly.`,
      urdu: 'شکریہ، میں نے آپ کی رابطہ کی تفصیلات محفوظ کر لی ہیں۔ ہمارے اونر حتمی قیمت، شپنگ اور Payoneer کی تصدیق شدہ ہدایات خود آپ کو فراہم کریں گے۔',
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: null,
    });
  }

  const sentences: string[] = [];
  const urduParts: string[] = [];

  // Contextual short-answer handling when customer answered the assistant's previous follow-up question directly
  const prevTopic = prevMemory.lastAssistantQuestionTopic;
  const wordCount = clean.split(/\s+/).filter(Boolean).length;
  const looksShortContextualAnswer =
    prevTopic !== null &&
    wordCount <= 8 &&
    !asksPrice &&
    !asksMoq &&
    !asksPayment &&
    !asksSample;

  if (looksShortContextualAnswer) {
    if (prevTopic === 'destinationCountry' && memory.destinationCountry) {
      sentences.push(
        `Got it—we ship to ${memory.destinationCountry}, and our owner will confirm the courier cost and timeline once your specs are finalized.`
      );
      urduParts.push(
        `سمجھ گئی—ہم ${memory.destinationUrdu || memory.destinationCountry} میں شپنگ کرتے ہیں، اور اونر حتمی تفصیلات کے بعد شپنگ لاگت کی تصدیق کریں گے۔`
      );
    } else if (prevTopic === 'quantity' && memory.quantity) {
      const targetProd = buildProductDescriptor(memory) || memory.quantity;
      sentences.push(`Great, I have noted ${targetProd}.`);
      urduParts.push(`بہت اچھا، میں نے ${memory.quantity} کی تفصیل نوٹ کر لی ہے۔`);
    } else if (prevTopic === 'decorationMethod' && memory.decorationMethod) {
      sentences.push(`Got it—${memory.decorationMethod} works great for custom orders.`);
      urduParts.push(`جی بالکل، کسٹم آرڈر کے لیے ${memory.decorationMethod} بہترین ہے۔`);
    }
  }

  // Handle quantity update or newly added item cleanly
  if (sentences.length === 0) {
    if ((quantityChanged || addedSecondaryItem) && memory.quantity) {
      const desc = buildProductDescriptor(memory) || `${memory.quantity} ${memory.product || 'custom order'}`;
      sentences.push(`Got it, I have updated your order list to ${desc}.`);
      urduParts.push(`جی بالکل، میں نے آپ کے آرڈر کی فہرست (${desc}) اپ ڈیٹ کر دی ہے۔`);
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
      sentences.push(desc ? `Got it—${label} for ${desc}.` : `Got it, noted for ${label}.`);
      urduParts.push(`سمجھ گئی، ${memory.productUrdu || 'آرڈر'} کی تفصیل نوٹ کر لی گئی ہے۔`);
    } else if (
      prevMemory.lastAssistantQuestionTopic === 'logoStatus' &&
      memory.logoStatus &&
      !asksPrice &&
      !asksShipping &&
      !asksTechnicalOrCustom &&
      !asksChannelOrIntro
    ) {
      sentences.push(
        memory.logoStatus === 'has_file'
          ? 'Awesome—having your logo file ready speeds up setup.'
          : 'No problem at all—our design team can help prepare your logo layout.'
      );
      urduParts.push(
        memory.logoStatus === 'has_file'
          ? 'بہت اچھا، لوگو فائل تیار ہونے سے کام تیزی سے مکمل ہوگا۔'
          : 'کوئی مسئلہ نہیں، ہماری ڈیزائن ٹیم لوگو ڈیزائن تیار کرنے میں مدد کر سکتی ہے۔'
      );
    } else if (
      memory.logoStatus &&
      /\b(vector|file|ready|need design|help with design|already have)\b/i.test(clean) &&
      !asksPrice &&
      !asksShipping &&
      !asksTechnicalOrCustom &&
      !asksChannelOrIntro
    ) {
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
      const v = pickNonRepeatingVariant(
        memory,
        'product_ack',
        PRODUCT_ACK_VARIATIONS.map((fn) => fn(desc))
      );
      memory.usedVariationIndices = v.updatedIndices;
      sentences.push(v.text);
      urduParts.push(`جی ہاں، ہم ${memory.productUrdu || 'کسٹم ملبوسات'} تیار کر سکتے ہیں۔`);
    }
  }

  // Answer specific transactional questions asked in this turn
  if (
    sentences.length === 0 &&
    memory.product &&
    !quantityChanged &&
    (usedContextProduct || asksPrice || asksMoq) &&
    (asksPrice || asksMoq || asksShipping || asksTechnicalOrCustom)
  ) {
    const topicLabel =
      memory.itemsDiscussed.length >= 2
        ? buildProductDescriptor(memory) || memory.product
        : (asksPrice || asksMoq) && memory.quantity && memory.quantity.includes(memory.product.split(' ')[0])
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

  if ((asksShipping || asksTurnaround) && !looksShortContextualAnswer) {
    const dest = memory.destinationCountry
      ? ` to ${memory.destinationCountry}`
      : ' to the USA, UK, Europe, and worldwide';
    if (memory.product && !sentences.some((s) => s.toLowerCase().includes(memory.product!.toLowerCase()))) {
      sentences.push(`Yes, we manufacture custom ${memory.product} in Sialkot and ship${dest}.`);
      urduParts.push(`جی ہاں، ہم سیالکوٹ میں کسٹم ${memory.productUrdu || 'ملبوسات'} تیار کرتے ہیں اور ${memory.destinationUrdu || 'دنیا بھر میں'} شپنگ کرتے ہیں۔`);
    }
    sentences.push(
      asksTurnaround
        ? `Production and courier delivery time${memory.destinationCountry ? ` to ${memory.destinationCountry}` : ''} depend on fabric, customization, and order size, so our owner will confirm an exact delivery window once your specs are checked.`
        : `We ship${dest}, and our owner will confirm the exact shipping cost and delivery timeline once your order specs are ready.`
    );
    urduParts.push(
      `ہم ${memory.destinationUrdu || 'دنیا بھر میں'} شپنگ کرتے ہیں، اور اونر حتمی تفصیلات کے مطابق شپنگ لاگت اور وقت کی تصدیق کریں گے۔`
    );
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

  const scenarioMatch = matchDialogueScenario(clean, memory.turnCount);
  if (scenarioMatch && sentences.length === 0 && !asksPrice && !asksMoq && !asksPayment) {
    return finalizeReply({
      english: scenarioMatch.english,
      urdu: scenarioMatch.urdu,
      cleanCustomer: clean,
      primaryMatch,
      matchedEntryIds: Array.from(seenIds),
      memory,
      askedTopic: scenarioMatch.followUpTopic ?? prevMemory.lastAssistantQuestionTopic,
    });
  }

  if (sentences.length === 0) {
    if (primaryMatch.matched && primaryMatch.confidence >= 80) {
      const replyText = primaryMatch.responseEnglish.trim();
      const alreadyEndsWithQuestion = /\?\s*$/.test(replyText);
      if (alreadyEndsWithQuestion) {
        return finalizeReply({
          english: replyText,
          urdu: primaryMatch.responseUrdu,
          cleanCustomer: clean,
          primaryMatch,
          matchedEntryIds: Array.from(seenIds),
          memory,
          askedTopic: prevMemory.lastAssistantQuestionTopic,
        });
      }
      sentences.push(replyText);
      urduParts.push(primaryMatch.responseUrdu);
    } else if (primaryMatch.matchTier === 'clarify' && primaryMatch.confidence >= 60) {
      return finalizeReply({
        english: primaryMatch.responseEnglish,
        urdu: primaryMatch.responseUrdu,
        cleanCustomer: clean,
        primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        memory,
        askedTopic: prevMemory.lastAssistantQuestionTopic,
      });
    } else {
      const v = pickNonRepeatingVariant(memory, 'clarify', CLARIFICATION_VARIATIONS);
      memory.usedVariationIndices = v.updatedIndices;
      return finalizeReply({
        english: v.text,
        urdu: 'براہِ کرم اپنی مطلوبہ پروڈکٹ، مقدار یا ملک کی مختصر وضاحت بتائیں تاکہ میں درست رہنمائی کر سکوں۔',
        cleanCustomer: clean,
        primaryMatch,
        matchedEntryIds: Array.from(seenIds),
        memory,
        askedTopic: !memory.product ? 'product' : 'quantity',
      });
    }
  }

  const nextFollowUp = chooseNextFollowUp(memory);

  const normalizedSentences = sentences
    .join(' ')
    .replace(/,\s+(?!I\b|I['’]|MOQ\b|Payoneer\b)([A-Z])/g, (_, ch: string) => `, ${ch.toLowerCase()}`)
    .trim();
  const splitClean = normalizedSentences
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .slice(0, 3);
  const coreEnglish = splitClean.join(' ');
  const includeFollowUp = Boolean(nextFollowUp.en && splitClean.length <= 2);
  const finalEnglish = includeFollowUp ? `${coreEnglish} ${nextFollowUp.en}`.trim() : coreEnglish;
  const finalUrdu = [...urduParts.slice(0, 3), includeFollowUp ? nextFollowUp.ur : '']
    .filter(Boolean)
    .join(' ');

  return finalizeReply({
    english: finalEnglish,
    urdu: finalUrdu || primaryMatch.responseUrdu,
    cleanCustomer: clean,
    primaryMatch,
    matchedEntryIds: Array.from(seenIds),
    memory,
    askedTopic: includeFollowUp ? nextFollowUp.topic : prevMemory.lastAssistantQuestionTopic,
  });
}
