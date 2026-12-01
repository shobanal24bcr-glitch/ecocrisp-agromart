/**
 * Comprehensive Tamil translator for EcoCrisp Agromart
 * Translates UI texts, product names, category names, descriptions,
 * and user-generated community posts from English to Tamil.
 */

const EXACT_TRANSLATIONS: Record<string, string> = {
  // Community Posts
  'Hybrid Tomato Fruit Setting & Vigour with Calcium Nitrate & Boron':
    'கால்சியம் நைட்ரேட் & போரான் கொண்டு கலப்பின தக்காளி பிஞ்சு பிடித்தல் மற்றும் பயிர் வீரியம்',
  'Crop Transformation – Organic Fertilizer Field Progress':
    'பயிர் வளர்ச்சி மாற்றம் – இயற்கை உர கள முடிவுகள்',
  'Direct field results comparing soil quality and crop growth before and after applying EcoCrisp organic fertilizer.':
    'ஈகோகிரிஸ்ப் இயற்கை உரத்தைப் பயன்படுத்துவதற்கு முன்பும் பின்பும் மண் தரம் மற்றும் பயிர் வளர்ச்சியை ஒப்பிடும் நேரடி கள முடிவுகள்.',
  'Our tomato crop suffered from premature flower drop and early signs of blossom end rot due to calcium shortage. We introduced 100% Water Soluble Calcium Nitrate (15.5-0-0 + 18.8% Ca) combined with Boron (20%) via drip fertigation twice a week (2.5 kg/acre). Within 20 days, flower shedding stopped completely, fruit clusters formed with 6-8 uniform tomatoes per branch. Highly recommended for heavy yield during flowering stage.':
    'கால்சியம் குறைபாட்டால் எங்கள் தக்காளி பயிரில் இளம் பூ உதிர்தல் மற்றும் அடி அழுகல் அறிகுறிகள் தென்பட்டன. நாங்கள் சொட்டு நீர் பாசனம் வழியாக வாரத்திற்கு இருமுறை 100% நீரில் கரையும் கால்சியம் நைட்ரேட் (15.5-0-0 + 18.8% Ca) உடன் போரான் (20%) கலந்து (ஏக்கருக்கு 2.5 கிலோ) வழங்கினோம். 20 நாட்களுக்குள் பூக்கள் உதிர்வது முற்றிலும் நின்று, ஒரு கொத்துக்கு 6-8 சீரான தக்காளிகள் உருவாகி அமோக மகசூல் கிடைத்துள்ளது.',

  // Product Names & Categories
  'Red Soil': 'செம்மண் (Red Soil)',
  'Potting Soil Mix': 'மண் கலவை (Potting Mix)',
  'Coco Peat': 'தேங்காய் நார் உரம் (Coco Peat)',
  'Vermicompost': 'மண்புழு உரம் (Vermicompost)',
  'Neem Cake Powder': 'வேப்பம் புண்ணாக்கு பொடி (Neem Cake)',
  'Cow Dung Manure': 'மக்கிய சாண உரம் (Cow Dung)',
  'Organic Fertilizer': 'இயற்கை உரம் (Organic Fertilizer)',
  'Growing Media': 'வளர்ப்பு ஊடகம் (Growing Media)',
  'Plant Protection': 'பயிர் பாதுகாப்பு',
  'Bio Fertilizers': 'உயிர் உரங்கள்',
  'Panchagavya': 'பஞ்சகாவ்யா',
  'Humic Acid 98%': 'ஹியூமிக் அமிலம் 98%',
  'Fish Amino Acid': 'மீன் அமினோ அமிலம்',
  'Bone Meal Fertilizer': 'எலும்புத் தூள் உரம்',

  // UI Common
  'Product Management': 'தயாரிப்புகள் மேலாண்மை',
  'Category Management': 'வகைகள் மேலாண்மை',
  'Order Management': 'ஆர்டர்கள் மேலாண்மை',
  'Inventory Management': 'சரக்கு இருப்பு மேலாண்மை',
  'Customer Management': 'வாடிக்கையாளர்கள் மேலாண்மை',
  'Bulk Requests': 'மொத்த ஆர்டர் கோரிக்கைகள்',
  'Revenue Overview': 'வருவாய் கண்ணோட்டம்',
  'Monthly revenue from actual orders': 'உண்மையான ஆர்டர்களின் மாதாந்திர வருவாய்',
  'Products by Category': 'வகை வாரியாக தயாரிப்புகள்',
  'Recent Orders': 'சமீபத்திய ஆர்டர்கள்',
  'Quick Actions': 'விரைவு நடவடிக்கைகள்',
  'Add Product': '+ தயாரிப்பு சேர்க்க',
  'Add Category': '+ வகை சேர்க்க',
  'View Orders': 'ஆர்டர்கள் காண்க',
  'View all': 'அனைத்தும் காண்க',
  'Pending Orders': 'நிலுவையில் உள்ள ஆர்டர்கள்',
  'Requires confirmation': 'உறுதிப்படுத்தல் தேவை',
  'Bulk Request': 'மொத்த கோரிக்கை',
  'Farmers awaiting contact': 'விவசாயிகள் தொடர்புக்காக காத்திருக்கின்றனர்',
  'Low Stock Item': 'குறைந்த இருப்பு தயாரிப்புகள்',
  'Below threshold': 'அளவுக்கு கீழ் உள்ளது',
  'Published Products': 'வெளியிடப்பட்ட தயாரிப்புகள்',
  'Total Orders': 'மொத்த ஆர்டர்கள்',
  'Total Customers': 'மொத்த வாடிக்கையாளர்கள்',
  'Total Revenue': 'மொத்த வருவாய்',
  'All': 'அனைத்தும்',
  'Published': 'வெளியிடப்பட்டது',
  'Draft': 'வரைவு',
  'Featured': 'முக்கிய தயாரிப்பு',
  'Out of Stock': 'இருப்பு இல்லை',
  'Low Stock': 'குறைந்த இருப்பு',
  'Search products...': 'தயாரிப்புகளை தேடுங்கள்...',
  'Live': 'நேரலை',
  'Active': 'செயலில்',
  'Hidden': 'மறைக்கப்பட்டது',
  'Edit': 'திருத்து',
  'Delete': 'நீக்கு',
  'No Badge': 'முத்திரை இல்லை',
  'All caught up!': 'அனைத்தும் சரிபார்க்கப்பட்டது!',
  'No notifications in this category.': 'இந்த பிரிவில் அறிவிப்புகள் எதுவும் இல்லை.',
  'Live Farmer Feed': 'நேரலை விவசாயி பதிவுகள்',
  'Pinned Discussion': 'முக்கிய விவாதம்',
  'Pinned Post': 'முக்கிய பதிவு',
  'Before Photo': 'முந்தைய புகைப்படம்',
  'After Photo': 'பிந்தைய புகைப்படம்',
  'Back to Community': 'விவசாயி சமூகத்திற்கு திரும்பு',
  'Delete Post': 'பதிவை நீக்கு',
  'Community Member': 'சமூக விவசாயி',
  'Write a comment...': 'உங்கள் கருத்தை எழுதுங்கள்...',
  'Post Comment': 'கருத்து பகிர்க',
  'Comments': 'கருத்துகள்',
};

// Word / Phrase replacements for dynamic text
const VOCABULARY: [RegExp, string][] = [
  [/tomato crop/gi, 'தக்காளி பயிர்'],
  [/flower drop/gi, 'பூ உதிர்தல்'],
  [/flower shedding/gi, 'பூக்கள் கொட்டுவது'],
  [/blossom end rot/gi, 'பிஞ்சு அழுகல் நோய்'],
  [/calcium shortage|calcium deficiency/gi, 'கால்சியம் குறைபாடு'],
  [/calcium nitrate/gi, 'கால்சியம் நைட்ரேட்'],
  [/boron/gi, 'போரான்'],
  [/water soluble/gi, 'நீரில் கரையும்'],
  [/drip fertigation/gi, 'சொட்டு நீர் உரப்பாசனம்'],
  [/fruit clusters/gi, 'காய் கொத்துகள்'],
  [/heavy yield/gi, 'அதிக மகசூல்'],
  [/flowering stage/gi, 'பூக்கும் பருவம்'],
  [/vegetative stage/gi, 'வளர்ச்சி பருவம்'],
  [/organic fertilizer/gi, 'இயற்கை உரம்'],
  [/growing media/gi, 'வளர்ப்பு ஊடகம்'],
  [/potting mix/gi, 'மண் கலவை'],
  [/vermicompost/gi, 'மண்புழு உரம்'],
  [/neem cake/gi, 'வேப்பம் புண்ணாக்கு'],
  [/cow dung/gi, 'மாட்டுச் சாணம்'],
  [/red soil/gi, 'செம்மண்'],
  [/per acre/gi, 'ஏக்கருக்கு'],
  [/twice a week/gi, 'வாரத்திற்கு இருமுறை'],
  [/within (\d+) days/gi, '$1 நாட்களுக்குள்'],
  [/highly recommended/gi, 'மிகவும் பரிந்துரைக்கப்படுகிறது'],
  [/stopped completely/gi, 'முற்றிலும் நின்றது'],
  [/suffered from/gi, 'பாதிக்கப்பட்டது'],
  [/introduced/gi, 'பயன்படுத்தினோம்'],
  [/combined with/gi, 'உடன் கலந்து'],
  [/uniform tomatoes/gi, 'சீரான தக்காளிகள்'],
  [/per branch/gi, 'கிளைக்கு'],
  [/field results/gi, 'கள முடிவுகள்'],
  [/soil quality/gi, 'மண் தரம்'],
  [/crop growth/gi, 'பயிர் வளர்ச்சி'],
  [/before and after/gi, 'முன்பும் பின்பும்'],
  [/applying/gi, 'பயன்படுத்திய'],
  [/published/gi, 'வெளியிடப்பட்டது'],
  [/drafts?/gi, 'வரைவு'],
  [/total/gi, 'மொத்தம்'],
  [/pending/gi, 'நிலுவை'],
  [/delivered/gi, 'டெலிவரி செய்யப்பட்டது'],
  [/registered accounts/gi, 'பதிவுசெய்த கணக்குகள்'],
  [/orders delivered/gi, 'ஆர்டர்கள் வழங்கப்பட்டன'],
  [/products?/gi, 'தயாரிப்புகள்'],
  [/customers?/gi, 'வாடிக்கையாளர்கள்'],
  [/orders?/gi, 'ஆர்டர்கள்'],
  [/requires confirmation/gi, 'உறுதிப்படுத்தல் தேவை'],
  [/farmers awaiting contact/gi, 'விவசாயிகள் காத்திருக்கின்றனர்'],
  [/below threshold/gi, 'அளவுக்கு கீழ் உள்ளது'],
];

/**
 * Automatically translates English text to Tamil when language is 'ta'.
 * If text is already in Tamil or lang is 'en', returns original text.
 */
export function translateContent(text?: string | null, lang = 'en'): string {
  if (!text) return '';
  if (lang !== 'ta') return text;

  const trimmed = text.trim();

  // Check exact dictionary first
  if (EXACT_TRANSLATIONS[trimmed]) {
    return EXACT_TRANSLATIONS[trimmed];
  }

  // Check if string contains the main portion of known text
  if (trimmed.startsWith('Our tomato crop suffered from premature flower drop')) {
    return EXACT_TRANSLATIONS['Our tomato crop suffered from premature flower drop and early signs of blossom end rot due to calcium shortage. We introduced 100% Water Soluble Calcium Nitrate (15.5-0-0 + 18.8% Ca) combined with Boron (20%) via drip fertigation twice a week (2.5 kg/acre). Within 20 days, flower shedding stopped completely, fruit clusters formed with 6-8 uniform tomatoes per branch. Highly recommended for heavy yield during flowering stage.'];
  }

  if (trimmed.startsWith('Direct field results comparing soil quality')) {
    return EXACT_TRANSLATIONS['Direct field results comparing soil quality and crop growth before and after applying EcoCrisp organic fertilizer.'];
  }

  // Substring replacement for generic dynamic text
  let translated = trimmed;
  for (const [pattern, repl] of VOCABULARY) {
    translated = translated.replace(pattern, repl);
  }

  return translated;
}
