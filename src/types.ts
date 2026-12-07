export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'processing'
  | 'ai_speaking'
  | 'error'
  | 'ended';

export type MicrophoneSensitivityMode = 'quiet' | 'normal' | 'noisy';

export interface LiveMessage {
  id: string;
  orderIndex: number;
  speaker: 'customer' | 'assistant';
  englishText: string;
  urduText: string;
  sourceMode: 'voice' | 'text';
  timestampIso: string;
}

export interface ConversationSummaryData {
  customerName: string;
  customerContact: string;
  destinationCountry: string;
  productDiscussed: string;
  customerRequirements: string;
  orderDiscussionSummary: string;
}

export interface StoredConversation {
  id: string;
  ownerUid: string;
  status: 'live' | 'ended';
  channel: 'live_voice' | 'text_chat' | 'whatsapp_future' | 'messenger_future';
  startedAtMs: number;
  endedAtMs: number | null;
  durationSeconds: number;
  customerName: string;
  customerContact: string;
  destinationCountry: string;
  productDiscussed: string;
  customerRequirements: string;
  orderDiscussionSummary: string;
  messageCount: number;
}

export type SalesLibraryCategory =
  | 'greeting'
  | 'company_info'
  | 'customer_needs'
  | 'products_sportswear'
  | 'tshirts'
  | 'polo_shirts'
  | 'hoodies_jackets'
  | 'sweatshirts'
  | 'jackets_winter_outerwear'
  | 'leather_jackets'
  | 'basketball_team_kits'
  | 'team_uniforms'
  | 'colors_sizes_fabrics'
  | 'fabric_types'
  | 'fabric_quality'
  | 'availability_general'
  | 'tracksuits_sportswear'
  | 'football_jerseys_kits'
  | 'custom_designs_logos'
  | 'logo_printing'
  | 'embroidery'
  | 'sublimation_printing'
  | 'manufacturing_printing_embroidery'
  | 'manufacturing_process'
  | 'product_quantities'
  | 'bulk_order_quantities'
  | 'shorts_joggers_pants'
  | 'samples_design_approvals'
  | 'pricing_quotations_negotiation'
  | 'price_negotiations'
  | 'discounts'
  | 'moq_wholesale_inquiries'
  | 'international_buyers_regions'
  | 'usa_orders'
  | 'uk_orders'
  | 'canadian_orders'
  | 'european_orders'
  | 'shipping_tracking_customs'
  | 'payment_payoneer_billing'
  | 'order_confirmation_details'
  | 'order_updates'
  | 'delivery_complaints'
  | 'product_complaints'
  | 'returns_exchanges'
  | 'complaints_returns_support'
  | 'followup_closing_sales'
  | 'whatsapp_inquiries'
  | 'social_media_inquiries'
  | 'business_introductions'
  | 'informal_short_typos'
  | 'unclear_incomplete'
  | 'difficult_questions'
  | 'trust_factory_verification'
  | 'fabric_stitching_sizing_edge'
  | 'brand_startup_discovery'
  | 'ecommerce_events_misc'
  | 'caps_accessories'
  | 'customization'
  | 'fabric_sizing'
  | 'pricing_quotation'
  | 'moq_wholesale'
  | 'samples'
  | 'stock_availability'
  | 'shipping_delivery'
  | 'payment_payoneer'
  | 'order_collection'
  | 'order_placement'
  | 'order_changes'
  | 'delayed_responses'
  | 'customer_confusion'
  | 'angry_customers'
  | 'accent_asr_variations'
  | 'context_followups'
  | 'human_handoff'
  | 'closing';

export interface SalesLibraryEntry {
  id: string;
  category: SalesLibraryCategory;
  customerEnglish: string;
  alternatives: string[];
  keywords: string[];
  /** Optional words that disqualify a false positive match if present */
  excludeKeywords?: string[];
  /** Optional structured canonical intent identifier */
  canonicalIntent?: string;
  /** Optional speech recognition error variations explicitly mapped to this entry */
  asrVariations?: string[];
  /** Optional business fact IDs backing this entry */
  factIds?: string[];
  /** Optional follow-up question */
  followUpQuestion?: string;
  /** Verified business-safe English response spoken/shown to customer */
  approvedResponseEnglish: string;
  /** Verified Urdu translation of the assistant response for Admin History & Test Mode */
  responseUrdu: string;
  /** Natural Urdu translation of the customer intent for Admin History */
  customerInputUrduHint: string;
  /** Optional minimum confidence threshold (0-1) override for this rule */
  minThreshold?: number;
}

export type MatchConfidenceTier = 'reliable' | 'clarify' | 'fallback';

export interface MatchResult {
  matched: boolean;
  isFallback: boolean;
  matchTier?: MatchConfidenceTier;
  confidence: number; // 0 to 100
  entryId: string | null;
  category: SalesLibraryCategory | 'fallback';
  matchedPhrase: string | null;
  matchedKeywords: string[];
  responseEnglish: string;
  responseUrdu: string;
  customerUrduTranslation: string;
}

export interface LibraryArchitectureMeta {
  targetCapacity: number;
  loadedStarterEntries: number;
  totalAlternativePhrases: number;
  categoriesCount: number;
}

export type PersonalLanguageMode = 'auto' | 'ur' | 'en' | 'bilingual';
export type PersonalEngineMode = 'local_bilingual' | 'gemini_server';

export interface PersonalMessage {
  id: string;
  conversationId: string;
  orderIndex: number;
  role: 'owner' | 'assistant';
  text: string;
  sourceMode: 'voice' | 'text';
  engineMode: PersonalEngineMode;
  timestampIso: string;
}

export interface StoredPersonalConversation {
  id: string;
  ownerUid: string;
  title: string;
  languageMode: PersonalLanguageMode;
  lastEngineUsed: PersonalEngineMode;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}
