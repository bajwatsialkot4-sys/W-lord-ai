import { STARTER_SALES_LIBRARY } from '../data/salesLibrary.ts';
import type { PersonalEngineMode, PersonalLanguageMode, SalesLibraryEntry } from '../types.ts';
import { retrieveRelevantLibraryFacts } from '../utils/matchingEngine.ts';

export type DetectedOwnerLanguage = 'urdu_script' | 'roman_urdu' | 'english';

export interface PersonalMemory {
  turnCount: number;
  lastTopic:
    | 'greeting'
    | 'translation'
    | 'customer_reply'
    | 'product_description'
    | 'business_workflow'
    | 'tech_aistudio'
    | 'general'
    | null;
  lastProduct: string | null;
  lastCountry: string | null;
  lastQuantity: string | null;
  lastDraftEnglish: string;
  lastResponseText: string;
  lastDetectedLanguage: DetectedOwnerLanguage;
}

export interface PersonalReplyResult {
  replyText: string;
  detectedLanguage: DetectedOwnerLanguage;
  engineMode: PersonalEngineMode;
  suggestedFollowUp: string;
  updatedMemory: PersonalMemory;
}

export function createInitialPersonalMemory(): PersonalMemory {
  return {
    turnCount: 0,
    lastTopic: null,
    lastProduct: null,
    lastCountry: null,
    lastQuantity: null,
    lastDraftEnglish: '',
    lastResponseText: '',
    lastDetectedLanguage: 'english',
  };
}

const ROMAN_URDU_MARKERS =
  /\b(mujhe|mujh|aap|ap|kya|kia|hai|hain|ho|hun|hoon|karo|karen|karna|likho|likh|batao|bataen|samjhao|banwana|banani|chahiye|chahta|kaise|kesay|kyun|kion|matlab|jawab|urdu|tarjuma|hum|hamara|hamari|mera|meri|mere|woh|yeh|ye|kaam|paisay|raqam|waqt|shukriya|salam|assalam|bhai|yaar|behtar|chota|bara|bhej|bhejna|bechna|khareed|qeemat|keemat|maqsad|madad|mein|main|ko|ka|ki|ke|se|par|pe|aur|ya|lekin|magar|agar|abhi|phir|pehle|baad|bilkul|zaroor|theek|acha|achha|bhi|sirf|wala|wali|wale)\b/i;

export function detectOwnerLanguage(
  text: string,
  preference: PersonalLanguageMode = 'auto'
): DetectedOwnerLanguage {
  if (preference === 'ur') {
    return /[\u0600-\u06FF]/.test(text) ? 'urdu_script' : 'roman_urdu';
  }
  if (preference === 'en') return 'english';
  if (/[\u0600-\u06FF]/.test(text)) return 'urdu_script';
  if (ROMAN_URDU_MARKERS.test(text)) return 'roman_urdu';
  return 'english';
}

const PRODUCT_CATALOG_SPECS: Array<{
  key: string;
  regex: RegExp;
  enName: string;
  urName: string;
  descEn: string;
}> = [
  {
    key: 'hoodies',
    regex: /\b(hoodies?|hoody|ہوڈی|ہوڈیز)\b/i,
    enName: 'Custom Hoodies',
    urName: 'کسٹم ہوڈیز',
    descEn:
      'Custom Cut-and-Sew Hoodies crafted in Sialkot, Pakistan by W LORD MARKET. Available in pullover or zip-up styles with brushed fleece or French terry fabrics, heavy rib cuffs, and custom branding including 3D embroidery, chenille patches, screen printing, puff print, and woven private-label neck tags. Ideal for clothing brands, gyms, schools, and teamwear.',
  },
  {
    key: 'tshirts',
    regex: /\b(t-?shirts?|tees?|ٹی شرٹ|ٹی شرٹس)\b/i,
    enName: 'Custom T-Shirts',
    urName: 'کسٹم ٹی شرٹس',
    descEn:
      'Custom T-Shirts manufactured in Sialkot for streetwear brands, promotional campaigns, and athletic training. Offered in combed cotton, cotton-spandex, or breathable polyester blends across regular, boxy, or oversized fits—ready for screen printing, DTF/DTG transfers, puff print, and custom private labeling.',
  },
  {
    key: 'polos',
    regex: /\b(polo\s*shirts?|polos?|پولو)\b/i,
    enName: 'Custom Polo Shirts',
    urName: 'کسٹم پولو شرٹس',
    descEn:
      'Custom Collared Polo Shirts tailored in pique cotton or moisture-wicking athletic polyester. Built with reinforced plackets, structured collars, left-chest embroidery or subtle logo printing, and custom neck tags for clubs, corporate teams, and retail brands.',
  },
  {
    key: 'football',
    regex: /\b(football|soccer|فٹ بال|جرسی|jerseys?)\b/i,
    enName: 'Custom Football Kits & Jerseys',
    urName: 'کسٹم فٹ بال کٹس اور جرسیز',
    descEn:
      'Custom Football & Team Jerseys engineered with breathable, moisture-wicking athletic polyester and full cut-and-sew dye sublimation. Supports all-over patterns, sponsor logos, woven club badges, and individualized player names and numbers—designed not to peel or fade through heavy match play.',
  },
  {
    key: 'basketball',
    regex: /\b(basketball|باسکٹ بال)\b/i,
    enName: 'Custom Basketball Uniforms',
    urName: 'کسٹم باسکٹ بال یونیفارمز',
    descEn:
      'Custom Basketball Jerseys & Shorts crafted with lightweight breathable mesh or interlock polyester. Fully customizable with dye sublimation, tackle-twill lettering, side-panel piping, and individual roster numbers for leagues, schools, and academies.',
  },
  {
    key: 'tracksuits',
    regex: /\b(tracksuits?|sweatsuits?|ٹریک سوٹ)\b/i,
    enName: 'Custom Tracksuits',
    urName: 'کسٹم ٹریک سوٹس',
    descEn:
      'Custom Team & Streetwear Tracksuits featuring coordinated jacket-and-pant sets built for warmth, mobility, and clean club presentation. Customizable with zipper hardware, contrast paneling, embroidered crests, and matching team colors.',
  },
  {
    key: 'leather_jackets',
    regex: /\b(leather\s*jackets?|biker\s*jackets?|لیدر جیکٹ)\b/i,
    enName: 'Custom Leather Jackets',
    urName: 'کسٹم لیدر جیکٹس',
    descEn:
      'Custom Leather Jackets produced by skilled Sialkot craftsmen—covering biker, motorbike racing, and varsity leather-sleeve styles. Tailored to your sizing, lining, zipper hardware, embossing, patches, and private-label tags.',
  },
  {
    key: 'jackets',
    regex: /\b(jackets?|varsity|windbreaker|جیکٹ)\b/i,
    enName: 'Custom Jackets',
    urName: 'کسٹم جیکٹس',
    descEn:
      'Custom Varsity, Windbreaker, & Warm-Up Jackets built for sports teams, schools, and outerwear labels. Customizable with snap buttons or heavy zippers, chenille patches, direct embroidery, and private-label finishing.',
  },
];

function extractOwnerSlots(text: string, prev: PersonalMemory) {
  let product = prev.lastProduct;
  for (const spec of PRODUCT_CATALOG_SPECS) {
    if (spec.regex.test(text)) {
      product = spec.enName;
      break;
    }
  }
  const qtyMatch = text.match(/\b(\d{1,5})\s*(pieces?|pcs|sets?|units?|hoodies?|jerseys?|shirts?)?\b/i);
  const quantity = qtyMatch ? qtyMatch[0].trim() : prev.lastQuantity;
  const countryMatch = text.match(
    /\b(usa|america|uk|britain|england|canada|europe|germany|france|australia|uae|dubai|saudi|pakistan)\b/i
  );
  const country = countryMatch ? countryMatch[1].toUpperCase() : prev.lastCountry;
  return { product, quantity, country };
}

function translateUrduPhraseToBusinessEnglish(rawInput: string): {
  sourceSnippet: string;
  english: string;
} {
  // Strip explicit instruction wrapper like "translate into english:" or "english mein likho:"
  const cleaned = rawInput
    .replace(
      /^(?:please\s+)?(?:translate(?:\s+this)?(?:\s+into|\s+to)?\s+english|english\s+mein\s+(?:likho|convert\s+karo|translate\s+karo|batao)|urdu\s+to\s+english|اس\s+کا\s+انگریزی\s+ترجمہ(?:\s+کرو)?)\s*[:\-–]?\s*/i,
      ''
    )
    .trim();

  const target = cleaned || rawInput.trim();
  const segments: string[] = [];

  if (/\b(salam|assalam|hello|hi|اسلام|السلام)\b/i.test(target)) {
    segments.push('Hello, thank you for contacting W LORD MARKET in Sialkot, Pakistan.');
  }
  if (/\b(price|rate|qeemat|keemat|cost|quote|قیمت|ریٹ)\b/i.test(target)) {
    segments.push(
      'Final pricing depends on your chosen fabric, customization method, and order quantity—once you confirm those details, I will share an exact quotation.'
    );
  }
  if (/\b(moq|minimum|kam az kam|کم از کم)\b/i.test(target)) {
    segments.push(
      'Our minimum order quantity varies depending on the garment style and printing or embroidery setup.'
    );
  }
  if (/\b(logo|design|artwork|فائل|لوگو|ڈیزائن)\b/i.test(target)) {
    segments.push(
      'Please send your logo file (AI, PDF, SVG, or high-resolution PNG) along with your preferred placement so our design team can prepare a mockup.'
    );
  }
  if (/\b(sample|سیمپل|نمونہ)\b/i.test(target)) {
    segments.push(
      'We can arrange a pre-production sample and share production photos for your approval before starting bulk manufacturing.'
    );
  }
  if (/\b(ship|delivery|deliver|dhl|fedex|dispatch|bhej|ملک|شپنگ|ڈلیوری|بھیج)\b/i.test(target)) {
    segments.push(
      'We ship worldwide from Sialkot via tracked international courier (such as DHL/FedEx). Please confirm your destination country and postal code so we can check courier charges and delivery time.'
    );
  }
  if (/\b(payoneer|payment|paisay|raqam|advance|deposit|ادائیگی|پے)\b/i.test(target)) {
    segments.push(
      'For international orders we use Payoneer; I will share the official payment instructions once your order summary and quotation are finalized.'
    );
  }
  if (/\b(time|waqt|days|week|din|hafta|jaldi|late|delay|تاخیر|معذرت|وقت|دن)\b/i.test(target)) {
    segments.push(
      'Thank you for your patience. We are reviewing your order details right now and will send you a clear timeline and update shortly.'
    );
  }
  if (/\b(quality|stitch|fabric|کوالٹی|سلائی|فیبرک)\b/i.test(target)) {
    segments.push(
      'Every order goes through stitching, print/embroidery, and final quality inspection at our Sialkot workshop before packing and dispatch.'
    );
  }

  if (segments.length === 0) {
    segments.push(
      'Thank you for your message! Please share the product style, approximate quantity, custom logo details, and your destination country so we can confirm the exact quote and next steps for you.'
    );
  }

  return {
    sourceSnippet: target,
    english: segments.join(' '),
  };
}

function draftCustomerReply(
  rawInput: string,
  slots: { product: string | null; quantity: string | null; country: string | null }
): { englishDraft: string; explanationUr: string; explanationRoman: string } {
  const prod = slots.product ? slots.product.replace(/^Custom\s+/i, '').toLowerCase() : 'custom apparel';
  const qtyBit = slots.quantity ? ` for ${slots.quantity}` : '';
  const countryBit = slots.country ? ` to ${slots.country}` : '';

  if (/\b(delay|late|sorry|apolog|waiting|تاخیر|معذرت)\b/i.test(rawInput)) {
    return {
      englishDraft: `Hello! Thank you so much for your patience, and I sincerely apologize for the delay in getting back to you. I am checking your ${prod}${qtyBit} details personally right now and will share a verified update shortly.`,
      explanationUr: 'یہ تاخیر پر شائستہ معذرت اور فوری اپ ڈیٹ دینے کا پروفیشنل جواب ہے۔',
      explanationRoman: 'Yeh delay par polite apology aur fori update dene ka professional reply hai.',
    };
  }

  if (/\b(payoneer|payment|invoice|ادائیگی)\b/i.test(rawInput)) {
    return {
      englishDraft: `Thank you for confirming your order${qtyBit} for ${prod}${countryBit}. Once you confirm the final size breakdown and shipping address, I will send our verified Payoneer payment instructions directly so we can move into production.`,
      explanationUr: 'یہ Payoneer ادائیگی کی تصدیق اور اگلے مرحلے کا پیشہ ورانہ پیغام ہے۔',
      explanationRoman: 'Yeh Payoneer payment confirmation aur agle step ka professional message hai.',
    };
  }

  if (/\b(sample|mockup|سیمپل)\b/i.test(rawInput)) {
    return {
      englishDraft: `We would be glad to prepare a pre-production sample of your ${prod} before bulk manufacturing. Please send your logo artwork, preferred fabric feel, and delivery address${countryBit} so I can confirm exact sample cost and lead time.`,
      explanationUr: 'یہ سیمپل کی درخواست کا واضح اور پروفیشنل جواب ہے۔',
      explanationRoman: 'Yeh sample request ka clear aur professional reply hai.',
    };
  }

  if (/\b(ship|deliver|dhl|tracking|کوریئر|شپنگ)\b/i.test(rawInput)) {
    return {
      englishDraft: `Yes, we ship ${prod}${qtyBit} directly from Sialkot${countryBit || ' worldwide'} with tracked air courier service. Once you confirm your exact quantity, sizes, and postal code, I will confirm the shipping cost and estimated delivery window.`,
      explanationUr: 'یہ عالمی شپنگ اور ٹریکنگ کے حوالے سے پروفیشنل جواب ہے۔',
      explanationRoman: 'Yeh worldwide shipping aur tracking ke liye professional reply hai.',
    };
  }

  return {
    englishDraft: `Hello! Thank you for reaching out to W LORD MARKET in Sialkot. We would love to manufacture your ${prod}${qtyBit}${countryBit}. To share an accurate quote and production timeline, please send your logo file (if any), preferred fabric/colors, size breakdown, and destination country.`,
    explanationUr: 'یہ نئے یا موجودہ گاہک سے قیمت اور آرڈر کی تفصیل لینے کا مکمل پروفیشنل جواب ہے۔',
    explanationRoman: 'Yeh customer se quote aur order details lene ka complete professional English reply hai.',
  };
}

export function composePersonalLocalReply(
  inputText: string,
  prevMemory: PersonalMemory,
  options?: {
    languageMode?: PersonalLanguageMode;
    library?: SalesLibraryEntry[];
  }
): PersonalReplyResult {
  const clean = inputText.trim();
  const lang = detectOwnerLanguage(clean, options?.languageMode || 'auto');
  const slots = extractOwnerSlots(clean, prevMemory);
  const nextMem: PersonalMemory = {
    ...prevMemory,
    turnCount: prevMemory.turnCount + 1,
    lastProduct: slots.product,
    lastQuantity: slots.quantity,
    lastCountry: slots.country,
    lastDetectedLanguage: lang,
  };

  const finish = (
    replyText: string,
    topic: PersonalMemory['lastTopic'],
    suggestedFollowUp: string,
    draftEnglish = prevMemory.lastDraftEnglish
  ): PersonalReplyResult => {
    nextMem.lastTopic = topic;
    nextMem.lastDraftEnglish = draftEnglish;
    nextMem.lastResponseText = replyText;
    return {
      replyText,
      detectedLanguage: lang,
      engineMode: 'local_bilingual',
      suggestedFollowUp,
      updatedMemory: nextMem,
    };
  };

  // 1. Follow-up refinement of previous draft ("shorter", "add payoneer", "make it formal")
  if (
    prevMemory.lastDraftEnglish &&
    /\b(shorter|short|chota|chhota|brief|add\s+payoneer|payoneer\s+(?:line|bhi)|formal|polite|make\s+it|isay|isko)\b/i.test(
      clean
    )
  ) {
    let refined = prevMemory.lastDraftEnglish;
    if (/\b(shorter|short|chota|chhota|brief)\b/i.test(clean)) {
      const firstTwo = refined.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').trim();
      refined = firstTwo || refined;
    }
    if (/\bpayoneer\b/i.test(clean) && !/payoneer/i.test(refined)) {
      refined = `${refined} We accept international payment via Payoneer once final specs are approved.`;
    }
    const text =
      lang === 'urdu_script'
        ? `جی ضرور! یہ بہتر بنایا ہوا انگریزی پیغام تیار ہے:\n\n"${refined}"\n\nکیا اس میں کوئی اور تبدیلی کرنی ہے؟`
        : lang === 'roman_urdu'
        ? `Bilkul! Yeh updated English message tayyar hai:\n\n"${refined}"\n\nKya is mein koi aur line add ya change karni hai?`
        : `Here is the updated English draft:\n\n"${refined}"\n\nWould you like any further edits?`;
    return finish(text, prevMemory.lastTopic || 'customer_reply', 'Refine draft further', refined);
  }

  // 2. Greeting
  if (
    /^(?:hi|hello|hey|salam|assalam\s*o\s*alaikum|aslam\s*o\s*alaikum|good\s*(?:morning|afternoon|evening)|kaise\s+ho|کیسے\s+ہیں|سلام|السلام\s+علیکم)[.!?؟]*$/i.test(
      clean
    )
  ) {
    const reply =
      lang === 'urdu_script'
        ? 'وعلیکم السلام! میں آپ کی ذاتی W LORD AI اسسٹنٹ ہوں۔ آپ مجھ سے اردو یا انگریزی میں کسٹمر کے جواب لکھوانے، اردو کو انگریزی میں ترجمہ کرنے، پروڈکٹ ڈسکرپشن بنانے، یا Google AI Studio اور بزنس ورک فلو کے بارے میں مدد لے سکتے ہیں۔ آج آپ کس چیز پر کام کرنا چاہتے ہیں؟'
        : lang === 'roman_urdu'
        ? 'Walaikum Assalam! Main aap ki personal W LORD AI assistant hoon. Aap mujh se Urdu ya English mein customer replies likhwayein, Urdu ko natural business English mein translate karein, product descriptions banwayein, ya AI Studio / website / business workflow samjhein. Aaj kis kaam mein madad karoon?'
        : "Hello! I'm your private W LORD Personal AI assistant. I can help you in Urdu or English—drafting customer replies, translating Urdu into natural business English, writing product descriptions, or explaining Google AI Studio and your W LORD workflow. What would you like to work on today?";
    return finish(reply, 'greeting', 'Ask a question or draft a customer message');
  }

  // 3. Urdu -> Natural Business English translation
  if (
    /\b(translate|tarjuma|english\s+mein|into\s+english|to\s+english|انگریزی\s+ترجمہ|انگریزی\s+میں)\b/i.test(
      clean
    )
  ) {
    const tr = translateUrduPhraseToBusinessEnglish(clean);
    const reply =
      lang === 'urdu_script'
        ? `یہ رہا قدرتی بزنس انگریزی میں ترجمہ:\n\n"${tr.english}"\n\nاگر آپ چاہیں تو میں اسے مزید مختصر یا کسٹمر کے نام/مقدار کے مطابق ڈھال سکتی ہوں۔`
        : lang === 'roman_urdu'
        ? `Yeh raha natural business English translation:\n\n"${tr.english}"\n\nAgar aap chahein to main isay aur short ya customer ke naam/product ke mutabiq adjust kar sakti hoon.`
        : `Here is the natural business English translation:\n\n"${tr.english}"\n\nLet me know if you want it shorter or tailored to a specific product.`;
    return finish(reply, 'translation', 'Shorten or adjust translation', tr.english);
  }

  // 4. Draft customer reply
  if (
    /\b(draft|reply|respond|client\s+ko|customer\s+ko|message\s+likh|jawab\s+likh|کسٹمر\s+کو|جواب\s+لکھ|whatsapp\s+reply)\b/i.test(
      clean
    )
  ) {
    const drafted = draftCustomerReply(clean, slots);
    const reply =
      lang === 'urdu_script'
        ? `${drafted.explanationUr}\n\nانگریزی جواب (کاپی کریں):\n"${drafted.englishDraft}"\n\nکیا آپ اس میں قیمت، سیمپل یا Payoneer کی لائن شامل کروانا چاہتے ہیں؟`
        : lang === 'roman_urdu'
        ? `${drafted.explanationRoman}\n\nEnglish Reply (Copy-ready):\n"${drafted.englishDraft}"\n\nKya is mein koi aur detail (jaise delivery country ya Payoneer) add karni hai?`
        : `Here is a professional, buyer-ready reply for W LORD MARKET:\n\n"${drafted.englishDraft}"\n\nWould you like me to make it shorter or add shipping/Payoneer notes?`;
    return finish(reply, 'customer_reply', 'Make it shorter or customize details', drafted.englishDraft);
  }

  // 5. Product description writer
  if (
    /\b(product\s+description|description\s+likh|catalog|website\s+ke\s+liye|write\s+(?:a\s+)?description|تفصیل\s+لکھ|ڈسکرپشن)\b/i.test(
      clean
    )
  ) {
    const matchedProd =
      PRODUCT_CATALOG_SPECS.find((p) => p.regex.test(clean)) || PRODUCT_CATALOG_SPECS[0];
    const reply =
      lang === 'urdu_script'
        ? `${matchedProd.urName} کے لیے تیار انگریزی پروڈکٹ ڈسکرپشن:\n\n"${matchedProd.descEn}"\n\nکیا آپ کسی اور پروڈکٹ (جیسے ٹریک سوٹ، فٹ بال کٹ یا لیدر جیکٹ) کی ڈسکرپشن چاہتے ہیں؟`
        : lang === 'roman_urdu'
        ? `${matchedProd.enName} ke liye ready-to-use English description:\n\n"${matchedProd.descEn}"\n\nKya kisi aur product (jaise hoodies, football jerseys, ya tracksuits) ki description banani hai?`
        : `Here is a clean, buyer-ready product description for **${matchedProd.enName}**:\n\n"${matchedProd.descEn}"\n\nWould you like descriptions for another item or a shorter bullet version?`;
    return finish(
      reply,
      'product_description',
      'Generate another product description',
      matchedProd.descEn
    );
  }

  // 6. Google AI Studio / Technical / App architecture help
  if (
    /\b(ai\s*studio|gemini|api\s*key|netlify|firebase|firestore|voice|microphone|mic|offline|pwa|server|websocket|deploy|github|live\s+api|گوگل|مائیک|فائربیس|نیٹلی فائی)\b/i.test(
      clean
    )
  ) {
    const reply =
      lang === 'urdu_script'
        ? 'گوگل AI Studio اور آپ کی W LORD AI ایپ کا سادہ نظام اس طرح کام کرتا ہے:\n1) کسٹمر کی لائیو آواز براؤزر کی Speech Recognition کے ذریعے ٹیکسٹ بنتی ہے اور 50,000 انٹریز والی لوکل لائبریری سے فوراً جواب آتا ہے (صفر API خرچ)۔\n2) Netlify پر صرف اسٹیٹک فائلز (dist) چلتی ہیں، اس لیے بغیر Node سرور کے Live Gemini WebSocket نہیں چلتا۔\n3) کسٹمر کی تمام چیٹس IndexedDB میں آف لائن محفوظ ہوتی ہیں اور انٹرنیٹ آتے ہی Firebase میں چلی جاتی ہیں؛ آپ کی ذاتی AI ہسٹری الگ پرائیویٹ کلیکشن میں صرف آپ کے ایڈمن اکاؤنٹ کے لیے محفوظ رہتی ہے۔\n\nآپ کس حصے (آواز، فائربیس، Netlify یا Gemini Live) کے بارے میں مزید تفصیل جاننا چاہتے ہیں؟'
        : lang === 'roman_urdu'
        ? 'Google AI Studio aur aap ki W LORD AI app ka system simple alfaz mein aise kaam karta hai:\n1) Customer AI: Browser ki Web Speech API + 50,000 local knowledge base use karta hai, jis ka koi API bill nahi aata.\n2) Netlify vs Server: Netlify sirf static website (dist/) host karta hai; agar future mein Gemini Live audio server chalana ho to server-side Node host + GEMINI_API_KEY zaroori hoga.\n3) Data Security & Offline: Customer chats offline IndexedDB mein save ho kar Admin History mein Urdu ke sath aati hain, aur aap ki My Personal AI chats bilkul alag private admin-only storage mein rehti hain.\n\nKis point par detail chahiye—Netlify, Firebase rules, Gemini key, ya voice settings?'
        : 'Here is a simple technical overview of how your **W LORD AI** setup works:\n• **Customer Voice AI & 50k KB:** Runs locally in the browser using Web Speech API + your 50,000-entry offline IndexedDB/PWA library at $0 API cost.\n• **Netlify Static Hosting vs Server:** Netlify serves your static `dist/` SPA (no Node backend/WebSocket server), so real-time Gemini Live audio requires a hosted Node backend + server `GEMINI_API_KEY`.\n• **Privacy & Offline Sync:** Customer chats go to Admin History (with Urdu summaries), while My Personal AI uses an isolated admin-only Firestore collection (`personalConversations`) + private IndexedDB cache.\n\nWhich part would you like me to explain next?';
    return finish(reply, 'tech_aistudio', 'Ask about Netlify, Firebase, or Gemini costs');
  }

  // 7. W LORD MARKET Workflow / Export / Conversation Prep
  if (
    /\b(workflow|process|order\s+step|payoneer|moq|sialkot|w\s*lord|salman|arslan|prepare|conversation|تیاری|طریقہ|آرڈر)\b/i.test(
      clean
    )
  ) {
    const reply =
      lang === 'urdu_script'
        ? 'W LORD MARKET کے بین الاقوامی آرڈر کا بہترین طریقہ کار:\n1) پروڈکٹ، مقدار، فیبرک/GSM اور کلر کنفرم کریں۔\n2) لوگو فائل (AI/PDF/PNG) لے کر موک اپ یا سیمپل منظور کروائیں۔\n3) کسٹمر کا ملک اور پوسٹل کوڈ لے کر اونر کی طرف سے قیمت اور کوریئر چارجز کنفرم کریں۔\n4) حتمی سمری کی منظوری کے بعد Payoneer کی تصدیق شدہ ہدایات بھیجیں اور پروڈکشن شروع کریں۔\n\nاگر کسی خاص کسٹمر کے لیے بات چیت تیار کرنی ہے تو اس کی ضرورت لکھیں، میں جواب تیار کر دوں گی۔'
        : lang === 'roman_urdu'
        ? 'W LORD MARKET international order workflow ka behtareen tareeqa:\n1) Buyer se product, quantity, fabric feel, aur colors confirm karein.\n2) Logo file (AI/PDF/PNG) le kar mockup ya sample approve karwayein.\n3) Destination country aur postal code le kar verified price + courier rate share karein.\n4) Summary confirm hone par verified Payoneer details bhejein aur production + QC shuru karein.\n\nAgar kisi customer ki deal tayyar karni hai to detail batayein!'
        : 'Recommended **W LORD MARKET** export order workflow:\n1. Confirm garment type, approximate quantity, colors, and fabric weight.\n2. Collect logo artwork (AI/PDF/SVG/high-res PNG) and confirm decoration method (sublimation, embroidery, screen/puff print).\n3. Confirm destination country + postal code to calculate shipping alongside verified pricing.\n4. Share final summary & official Payoneer instructions before cutting, stitching, QC, and tracked dispatch.\n\nShare a buyer scenario if you want me to help prepare for the call!';
    return finish(reply, 'business_workflow', 'Prepare a reply for a specific buyer');
  }

  // 8. Check W LORD 50k / Starter KB facts in case owner asked a business fact in English/Urdu
  const facts = retrieveRelevantLibraryFacts(clean, options?.library || STARTER_SALES_LIBRARY, 2);
  if (facts.length > 0 && facts[0].confidence >= 45) {
    const top = facts[0].entry;
    const reply =
      lang === 'urdu_script'
        ? `W LORD MARKET کے ریکارڈ کے مطابق:\n\nاردو خلاصہ: ${top.responseUrdu}\n\nانگریزی ورژن:\n"${top.approvedResponseEnglish}"`
        : lang === 'roman_urdu'
        ? `W LORD MARKET ki verified maloomat ke mutabiq:\n\nEnglish Answer: "${top.approvedResponseEnglish}"\n\nUrdu Summary: ${top.responseUrdu}`
        : `Based on W LORD MARKET's verified knowledge base:\n\n${top.approvedResponseEnglish}`;
    return finish(reply, 'business_workflow', 'Ask a follow-up question', top.approvedResponseEnglish);
  }

  // 9. Honest local-mode boundary disclosure for open-world questions offline / without server Gemini key
  const fallback =
    lang === 'urdu_script'
      ? 'میں اس وقت آف لائن / لوکل بِلنگول موڈ میں کام کر رہی ہوں (بغیر کسی پیڈ API کے)۔ اس موڈ میں میں کسٹمر کے انگریزی جواب لکھنے، اردو کو بزنس انگریزی میں ترجمہ کرنے، پروڈکٹ ڈسکرپشن بنانے، W LORD MARKET کے آرڈر ورک فلو اور AI Studio/ایپ کی وضاحت میں مکمل مدد کر سکتی ہوں۔ وسیع انٹرنیٹ یا جنرل AI سوالات کے لیے سرور پر آن لائن Gemini API کلید درکار ہوتی ہے۔\n\nآپ ان میں سے کس کام میں مدد لینا چاہتے ہیں؟'
      : lang === 'roman_urdu'
      ? 'Main is waqt Local Offline Bilingual Mode mein kaam kar rahi hoon (bina kisi paid API cost ke). Is mode mein main aap ko customer English replies likh kar dene, Urdu ko business English mein translate karne, product descriptions banane, W LORD MARKET workflow, aur AI Studio/website samjhane mein poori madad kar sakti hoon. Open-world general LLM sawalat ke liye online server par Gemini key chahiye hoti hai.\n\nAap mujhe customer ka sawal ya apni Urdu line likh kar dein, main abhi tayyar kar deti hoon!'
      : "I am currently running in **Local Offline Bilingual Mode** (zero API cost). I can immediately help you draft customer replies, translate Urdu into natural business English, write W LORD MARKET product descriptions, prepare buyer conversations, and explain Google AI Studio or your app's architecture. For open-ended general internet/AI reasoning outside local rules, an online server with `GEMINI_API_KEY` is required.\n\nWhat W LORD MARKET task or translation can I help you with right now?";

  return finish(fallback, 'general', 'Try asking for a translation, reply draft, or product description');
}
