export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'ai_speaking'
  | 'error'
  | 'ended';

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
  | 'hoodies_jackets'
  | 'jackets_winter_outerwear'
  | 'basketball_team_kits'
  | 'colors_sizes_fabrics'
  | 'availability_general'
  | 'tracksuits_sportswear'
  | 'football_jerseys_kits'
  | 'custom_designs_logos'
  | 'manufacturing_printing_embroidery'
  | 'bulk_order_quantities'
  | 'shorts_joggers_pants'
  | 'samples_design_approvals'
  | 'pricing_quotations_negotiation'
  | 'moq_wholesale_inquiries'
  | 'international_buyers_regions'
  | 'shipping_tracking_customs'
  | 'payment_payoneer_billing'
  | 'order_confirmation_details'
  | 'complaints_returns_support'
  | 'followup_closing_sales'
  | 'informal_short_typos'
  | 'trust_factory_verification'
  | 'fabric_stitching_sizing_edge'
  | 'brand_startup_discovery'
  | 'ecommerce_events_misc'
  | 'customization'
  | 'fabric_sizing'
  | 'pricing_quotation'
  | 'moq_wholesale'
  | 'samples'
  | 'stock_availability'
  | 'shipping_delivery'
  | 'payment_payoneer'
  | 'order_collection'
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
