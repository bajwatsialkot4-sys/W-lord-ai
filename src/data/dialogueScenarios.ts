export interface DialogueScenarioMatch {
  id: string;
  title: string;
  english: string;
  urdu: string;
  followUpTopic?: 'product' | 'quantity' | 'logoStatus' | 'destinationCountry' | 'contact' | null;
}

interface ScenarioRule {
  id: string;
  title: string;
  pattern: RegExp;
  englishVariants: string[];
  urdu: string;
  followUpTopic?: 'product' | 'quantity' | 'logoStatus' | 'destinationCountry' | 'contact' | null;
}

const DIALOGUE_SCENARIOS: ScenarioRule[] = [
  {
    id: 'scen_browsing_collection',
    title: 'Exploratory browsing / popular catalog overview',
    pattern:
      /\b(just\s+(?:looking|browsing|checking|exploring)|what\s+do\s+you\s+(?:guys\s+)?(?:make|sell|offer|specialize)|what['’]?s\s+popular|collection|catalog|what\s+products)\b/i,
    englishVariants: [
      'Take your time exploring! Our most popular lines in Sialkot are custom hoodies, T-shirts, polo shirts, tracksuits, football kits, basketball uniforms, jackets, and caps. Which category fits what you have in mind?',
      'Of course—we specialize in custom hoodies, streetwear tees, tracksuits, soccer and basketball uniforms, jackets, and custom branding right from our Sialkot factory. Does one of those fit your project?',
    ],
    urdu: 'آرام سے دیکھیں! سیالکوٹ میں ہماری سب سے مقبول مصنوعات کسٹم ہوڈیز، ٹی شرٹس، پولو شرٹس، ٹریک سوٹس، فٹ بال کٹس، باسکٹ بال یونیفارمز، جیکٹس اور کیپس ہیں۔ آپ کس کیٹیگری میں دلچسپی رکھتے ہیں؟',
    followUpTopic: 'product',
  },
  {
    id: 'scen_fabric_comparison',
    title: 'Fabric trade-off comparison (French Terry vs Fleece / Cotton vs Poly)',
    pattern:
      /\b(french\s+terry\s+(?:vs|versus|or)\s+(?:brushed\s+)?fleece|fleece\s+(?:vs|versus|or)\s+french\s+terry|cotton\s+(?:vs|versus|or)\s+poly|which\s+fabric|best\s+fabric|gsm\s+(?:do\s+you|should|recommend))\b/i,
    englishVariants: [
      'Good question—French terry is smoother inside and ideal for year-round streetwear or warmer climates, while brushed fleece is softer and warmer for winter hoodies; for active sports kits, breathable polyester handles sweat and sublimation best. Tell me the climate or garment feel you want and our owner will confirm exact GSM options.',
      'Between those two, brushed fleece gives a thicker cozy winter feel, whereas French terry feels crisp and works year-round; for on-field jerseys, lightweight moisture-wicking polyester performs best. Which feel are you leaning toward?',
    ],
    urdu: 'بہت اچھا سوال ہے—فرینچ ٹیری ہر موسم کے لیے بہترین اور ہموار ہوتا ہے، جبکہ برشڈ فلیس سردیوں کے لیے زیادہ گرم اور نرم ہوتا ہے؛ کھیلوں کی جرسیز کے لیے سانس لینے والا پالیسٹر اور سبلیمیشن بہترین رہتا ہے۔ آپ کو کون سا فیبرک زیادہ پسند ہے؟',
    followUpTopic: null,
  },
  {
    id: 'scen_decoration_comparison',
    title: 'Printing vs Embroidery vs Sublimation comparison',
    pattern:
      /\b(embroid\w*\s+(?:vs|versus|or)\s+(?:screen\s*)?print|sublimat\w*\s+(?:vs|versus|or)|which\s+(?:print|decoration|method)\s+is\s+best|best\s+way\s+to\s+put\s+(?:my|our|a)\s+logo|puff\s+print\s+or)\b/i,
    englishVariants: [
      'It depends on your look: embroidery adds textured stitched depth for chest crests and caps, screen or puff print pops boldly on cotton hoodies and tees, and full sublimation fuses edge-to-edge colors cleanly into polyester sports kits without peeling. What kind of artwork do you want to put on your items?',
      'For clean chest logos on hoodies or polos, embroidery looks sharp; for large multi-color graphics on cotton, screen or DTF print works great; and for full-kit sports jerseys with numbers, dye sublimation is best. Do you already have your logo ready?',
    ],
    urdu: 'یہ آپ کے ڈیزائن پر منحصر ہے: سینے کے لوگو اور کیپس پر ایمبرائیڈری شاندار لگتی ہے، کاٹن ہوڈیز اور ٹی شرٹس پر اسکرین یا پف پرنٹ نمایاں ہوتا ہے، اور اسپورٹس کٹس کے لیے سبلیمیشن رنگوں کو مستقل رکھتا ہے۔ کیا آپ کا لوگو تیار ہے؟',
    followUpTopic: 'logoStatus',
  },
  {
    id: 'scen_mixed_sizes',
    title: 'Mixed size breakdown & youth/adult sizing',
    pattern:
      /\b(mix\s+(?:sizes?|s\s*m\s*l)|mixed\s+sizes?|size\s+breakdown|youth\s+and\s+adult|xs\s+to|big\s+and\s+tall|size\s+chart|custom\s+measurements?)\b/i,
    englishVariants: [
      'Yes, you can split one bulk order across mixed adult or youth sizes like XS through XXL, or send your own custom size chart measurements. Once you pick the garment and approximate total count, our owner will verify the breakdown with you.',
      'Definitely—you do not have to order only one size per batch. We grade orders across youth and adult size ranges or follow your custom tech-pack measurements.',
    ],
    urdu: 'جی ہاں، آپ ایک ہی آرڈر میں یوتھ اور ایڈلٹ کے مختلف سائز (جیسے XS سے XXL تک) مکس کروا سکتے ہیں یا اپنا کسٹم سائز چارٹ بھیج سکتے ہیں۔',
    followUpTopic: null,
  },
  {
    id: 'scen_private_label_packaging',
    title: 'Private label tags, woven labels & packaging',
    pattern:
      /\b(private\s+label|neck\s+tags?|woven\s+labels?|hang\s*tags?|poly\s*bags?|custom\s+packaging|branded\s+bags?|own\s+label)\b/i,
    englishVariants: [
      'Yes, we support full private-label branding—custom woven or printed neck labels, hang tags, care labels, and individual polybag packaging—so your garments arrive retail-ready. Would you like to include neck labels with your order?',
      'Of course—we can finish your garments with custom woven neck tags, hang tags, and packed polybags tailored to your brand.',
    ],
    urdu: 'جی ہاں، ہم مکمل پرائیویٹ لیبل برانڈنگ بشمول کسٹم نیک لیبلز، ہینگ ٹیگز اور پولی بیگ پیکجنگ فراہم کرتے ہیں۔',
    followUpTopic: null,
  },
  {
    id: 'scen_rush_deadline',
    title: 'Urgent / rush event deadline',
    pattern:
      /\b(urgent|rush\s+order|tight\s+deadline|tournament\s+starts|next\s+week|in\s+two\s+weeks|in\s+\d+\s+days|need\s+it\s+fast|deadline)\b/i,
    englishVariants: [
      'I hear you on the tight deadline—production and express courier time depend on your exact garment, decoration method, and destination country. Tell me your target date, quantity, and country so our owner can confirm right away whether we can meet your schedule.',
      'Got it—because rush capacity depends on cutting, stitching, and courier transit to your country, share your product, quantity, and deadline date and our owner will confirm honestly if we can hit it.',
    ],
    urdu: 'میں آپ کی جلدی ضرورت کو سمجھتی ہوں—پروڈکشن اور ایکسپریس کوریئر کا وقت پروڈکٹ، ڈیزائن اور ملک پر منحصر ہے۔ براہِ کرم پروڈکٹ، مقدار اور تاریخ بتائیں تاکہ اونر فوری تصدیق کر سکیں۔',
    followUpTopic: 'destinationCountry',
  },
  {
    id: 'scen_small_trial_trust',
    title: 'Small trial order / burned by prior supplier',
    pattern:
      /\b(small\s+(?:trial|test)\s+batch|test\s+order|start\s+small|burned\s+before|bad\s+experience|worried\s+about\s+quality|first\s+time\s+importing)\b/i,
    englishVariants: [
      'It makes complete sense to verify quality first before scaling up. We regularly start new buyers with a sample or focused initial batch plus production photos before dispatch—share your item and destination so our owner can confirm sample or starter MOQ terms.',
      'I completely understand being careful when choosing a new manufacturer. Our owner can discuss starting with a pre-production sample or trial batch first so you feel confident before committing to bigger volume.',
    ],
    urdu: 'بڑے آرڈر سے پہلے کوالٹی چیک کرنا بالکل سمجھ میں آتا ہے۔ آپ سیمپل یا چھوٹے ٹرائل بیچ کے لیے اپنی پروڈکٹ اور ملک بتا دیں تاکہ اونر درست شرائط کنفرم کریں۔',
    followUpTopic: null,
  },
];

export function matchDialogueScenario(
  cleanText: string,
  variationCursor: number
): DialogueScenarioMatch | null {
  for (const rule of DIALOGUE_SCENARIOS) {
    if (rule.pattern.test(cleanText)) {
      const english = rule.englishVariants[variationCursor % rule.englishVariants.length];
      return {
        id: rule.id,
        title: rule.title,
        english,
        urdu: rule.urdu,
        followUpTopic: rule.followUpTopic ?? null,
      };
    }
  }
  return null;
}

export function getCuratedScenarioCount(): number {
  return DIALOGUE_SCENARIOS.length;
}
