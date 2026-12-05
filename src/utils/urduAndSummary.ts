import type { ConversationSummaryData, LiveMessage, MatchResult } from '../types';

const COUNTRY_PATTERNS: Array<{ label: string; urdu: string; regex: RegExp }> = [
  { label: 'USA', urdu: 'امریکہ (USA)', regex: /\b(usa|u\.s\.a|united states|america)\b/i },
  { label: 'UK', urdu: 'برطانیہ (UK)', regex: /\b(uk|u\.k|united kingdom|britain|england)\b/i },
  { label: 'Europe', urdu: 'یورپ', regex: /\b(europe|eu)\b/i },
  { label: 'Germany', urdu: 'جرمنی', regex: /\bgermany\b/i },
  { label: 'France', urdu: 'فرانس', regex: /\bfrance\b/i },
  { label: 'Italy', urdu: 'اٹلی', regex: /\bitaly\b/i },
  { label: 'Spain', urdu: 'اسپین', regex: /\bspain\b/i },
  { label: 'Netherlands', urdu: 'نیدرلینڈز', regex: /\bnetherlands|holland\b/i },
  { label: 'Canada', urdu: 'کینیڈا', regex: /\bcanada\b/i },
  { label: 'Australia', urdu: 'آسٹریلیا', regex: /\baustralia\b/i },
  { label: 'UAE', urdu: 'متحدہ عرب امارات (UAE)', regex: /\b(uae|dubai|abu dhabi)\b/i },
  { label: 'Saudi Arabia', urdu: 'سعودی عرب', regex: /\b(saudi|ksa|riyadh)\b/i },
  { label: 'Pakistan', urdu: 'پاکستان', regex: /\bpakistan\b/i },
];

const PRODUCT_PATTERNS: Array<{ label: string; urdu: string; regex: RegExp }> = [
  { label: 'Football / Soccer Uniforms', urdu: 'فٹ بال / ساکر یونیفارمز', regex: /\b(?:football|soccer|footy)\s*(?:uniforms?|kits?|jerseys?)?\b/i },
  { label: 'Basketball Uniforms', urdu: 'باسکٹ بال یونیفارمز', regex: /\bbasketball\b/i },
  { label: 'Sports Jerseys', urdu: 'اسپورٹس جرسیز', regex: /\bjerseys?\b/i },
  { label: 'Tracksuits', urdu: 'ٹریک سوٹس', regex: /\b(?:tracksuits?|trackies?)\b/i },
  { label: 'Hoodies', urdu: 'ہوڈیز', regex: /\b(?:hoodies?|hoody|hoddies?)\b/i },
  { label: 'Sweatshirts', urdu: 'سویٹ شرٹس', regex: /\b(?:sweatshirts?|crewnecks?|jumpers?)\b/i },
  { label: 'T-Shirts', urdu: 'ٹی شرٹس', regex: /\b(?:t-?shirts?|tea\s*shirts?)\b/i },
  { label: 'Polo Shirts', urdu: 'پولو شرٹس', regex: /\b(?:polos?|polo shirts?)\b/i },
  { label: 'Leather Jackets', urdu: 'لیدر جیکٹس', regex: /\b(?:cowhide\s+|sheep\s+|genuine\s+)?leather\s*(?:biker|racing|varsity|motorcycle|motorbike)?\s*jackets?\b/i },
  { label: 'Jackets', urdu: 'جیکٹس', regex: /\bjackets?\b/i },
  { label: 'Joggers', urdu: 'جاگرز', regex: /\b(?:joggers?|sweatpants?)\b/i },
  { label: 'Sports Shorts', urdu: 'اسپورٹس شارٹس', regex: /\bshorts?\b/i },
  { label: 'Caps & Accessories', urdu: 'کیپس اور ایکسیسریز', regex: /\b(?:baseball\s+(?:caps?|hats?)|caps?|hats?|beanies?|socks?|accessories)\b/i },
  { label: 'Custom Sportswear', urdu: 'کسٹم اسپورٹس ویئر', regex: /\b(?:sportswear|uniforms?|apparel)\b/i },
];

export function extractDetectedDetails(text: string): {
  quantities: string[];
  countries: Array<{ label: string; urdu: string }>;
  products: Array<{ label: string; urdu: string }>;
  email: string;
  phone: string;
  name: string;
} {
  const quantities = Array.from(
    text.matchAll(/\b(\d{1,6})\s*(pieces?|pcs|sets?|units?|jerseys?|hoodies?|uniforms?|tracksuits?|shirts?)?\b/gi)
  )
    .map((m) => m[0].trim())
    .filter((q) => !/^\d{7,}$/.test(q)); // Exclude phone numbers

  const textWithoutEmail = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, ' ');
  const countries = COUNTRY_PATTERNS.filter((c) => c.regex.test(textWithoutEmail)).map(({ label, urdu }) => ({
    label,
    urdu,
  }));

  const products = PRODUCT_PATTERNS.filter((p) => p.regex.test(text)).map(({ label, urdu }) => ({
    label,
    urdu,
  }));

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d[\d\s\-()]{6,}\d)/);
  const nameMatch = text.match(/(?:my name is|i am|this is)\s+([A-Z]?[a-z]+(?:\s+[A-Z]?[a-z]+)?)/i);

  return {
    quantities: Array.from(new Set(quantities)).slice(0, 3),
    countries,
    products,
    email: emailMatch ? emailMatch[0] : '',
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    name: nameMatch ? nameMatch[1].trim() : '',
  };
}

/**
 * Generates an accurate local Urdu translation/summary for customer English input
 * without using any paid AI API.
 */
export function buildCustomerUrduTranslation(
  englishText: string,
  matchResult: MatchResult
): string {
  const details = extractDetectedDetails(englishText);
  const extras: string[] = [];

  if (details.products.length > 0) {
    extras.push(`پروڈکٹ: ${details.products.map((p) => p.urdu).join('، ')}`);
  }
  if (details.quantities.length > 0) {
    extras.push(`مقدار: ${details.quantities.join('، ')}`);
  }
  if (details.countries.length > 0) {
    extras.push(`ملک: ${details.countries.map((c) => c.urdu).join('، ')}`);
  }
  if (details.email) {
    extras.push(`ای میل: ${details.email}`);
  }
  if (details.phone) {
    extras.push(`فون/واٹس ایپ: ${details.phone}`);
  }

  const baseUrdu = matchResult.customerUrduTranslation
    ? matchResult.customerUrduTranslation
    : `گاہک کا انگریزی پیغام: "${englishText}"`;

  return extras.length > 0 ? `${baseUrdu} (${extras.join(' · ')})` : baseUrdu;
}

/**
 * Extracts structured customer and order summary fields purely via local rules
 * so Firebase conversation history always gets clean metadata with zero paid APIs.
 */
export function extractRuleBasedSummary(messages: LiveMessage[]): ConversationSummaryData {
  const customerTexts = messages
    .filter((m) => m.speaker === 'customer')
    .map((m) => m.englishText);
  const combinedCustomer = customerTexts.join(' \n ');

  const details = extractDetectedDetails(combinedCustomer);

  const customTags: string[] = [];
  if (/\blogo\b/i.test(combinedCustomer)) customTags.push('Custom logo');
  if (/\bsublimation\b/i.test(combinedCustomer)) customTags.push('Sublimation printing');
  if (/\bembroidery\b/i.test(combinedCustomer)) customTags.push('Embroidery');
  if (/\bprivate label\b/i.test(combinedCustomer)) customTags.push('Private label');
  if (/\bsizes?|size chart\b/i.test(combinedCustomer)) customTags.push('Sizing inquiry');
  if (/\bfabric|gsm|cotton|polyester\b/i.test(combinedCustomer)) customTags.push('Fabric specs');
  if (/\bsample\b/i.test(combinedCustomer)) customTags.push('Sample inquiry');
  if (/\bwholesale|bulk|moq\b/i.test(combinedCustomer)) customTags.push('Wholesale / Bulk');

  const requirementsParts: string[] = [];
  if (details.quantities.length > 0) {
    requirementsParts.push(`Quantities mentioned: ${details.quantities.join(', ')}`);
  }
  if (customTags.length > 0) {
    requirementsParts.push(`Customization/Topics: ${customTags.join(', ')}`);
  }

  const contact = [details.email, details.phone].filter(Boolean).join(' / ');
  const productList = details.products.map((p) => p.label).join(', ');
  const countryList = details.countries.map((c) => c.label).join(', ');

  const summaryParts: string[] = [
    `${customerTexts.length} customer message(s) handled via rule-based assistant.`,
  ];
  if (productList) summaryParts.push(`Products: ${productList}.`);
  if (countryList) summaryParts.push(`Country: ${countryList}.`);
  if (details.quantities.length > 0) summaryParts.push(`Quantity: ${details.quantities.join(', ')}.`);
  summaryParts.push('Team review recommended for final pricing, shipping, and Payoneer instructions.');

  return {
    customerName: details.name,
    customerContact: contact,
    destinationCountry: countryList,
    productDiscussed: productList,
    customerRequirements: requirementsParts.join(' · '),
    orderDiscussionSummary: summaryParts.join(' '),
  };
}
