/**
 * Message content per language (this is message CONTENT, not UI text, so it lives here and not in the
 * UI locale files). Mirrors backend/lang/{en,hi,mr}/whatsapp.php. Placeholders are {name}-style tokens
 * that the server fills in (see WhatsAppService::body).
 */
export const WA_LANGS = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'mr', label: 'मराठी' },
]

export const PLACEHOLDERS = ['name', 'company', 'from', 'to', 'days', 'rate', 'earned', 'overtime', 'advance', 'other', 'net', 'paid', 'balance', 'advance_left']

/** The built-in draft written out as an editable template (all lines, with placeholders). */
export const DEFAULT_TEMPLATE = {
  en: [
    'Hello {name} 🙏',
    'Your wages summary from *{from}* to *{to}* ({company}):',
    '',
    '• Days worked: {days} × ₹{rate} per day',
    '• Overtime: ₹{overtime}',
    '• Total earned: ₹{earned}',
    '• Advance deducted: −₹{advance}',
    '• Other deductions: −₹{other}',
    '',
    '*Amount in hand: ₹{net}*',
    '',
    'Your remaining advance balance: ₹{advance_left}',
    '',
    'Thank you. — {company}',
  ].join('\n'),
  hi: [
    'नमस्ते {name} 🙏',
    '{company} — *{from}* से *{to}* तक का आपका मज़दूरी हिसाब:',
    '',
    '• काम के दिन: {days} × ₹{rate} प्रति दिन',
    '• ओवरटाइम: ₹{overtime}',
    '• कुल कमाई: ₹{earned}',
    '• अग्रिम कटौती: −₹{advance}',
    '• अन्य कटौती: −₹{other}',
    '',
    '*हाथ में मिलने वाली राशि: ₹{net}*',
    '',
    'आपका बचा हुआ अग्रिम: ₹{advance_left}',
    '',
    'धन्यवाद। — {company}',
  ].join('\n'),
  mr: [
    'नमस्कार {name} 🙏',
    '{company} — *{from}* ते *{to}* पर्यंतचा तुमचा पगार हिशोब:',
    '',
    '• कामाचे दिवस: {days} × ₹{rate} प्रतिदिन',
    '• ओव्हरटाइम: ₹{overtime}',
    '• एकूण कमाई: ₹{earned}',
    '• उचल कपात: −₹{advance}',
    '• इतर कपात: −₹{other}',
    '',
    '*हातात मिळणारी रक्कम: ₹{net}*',
    '',
    'तुमची उरलेली उचल: ₹{advance_left}',
    '',
    'धन्यवाद. — {company}',
  ].join('\n'),
}

/** Sample figures for the live preview. */
export const SAMPLE = {
  en: { name: 'Ramesh Patil', from: '1 Dec 2026', to: '7 Dec 2026' },
  hi: { name: 'रमेश पाटिल', from: '1 दिस. 2026', to: '7 दिस. 2026' },
  mr: { name: 'रमेश पाटील', from: '1 डिसें. 2026', to: '7 डिसें. 2026' },
}
export const SAMPLE_NUMBERS = { days: '6', rate: '750', earned: '4,500', overtime: '0', advance: '500', other: '0', net: '4,000', paid: '0', balance: '4,000', advance_left: '1,000' }

export function fillTemplate(text, lang, company) {
  const map = { ...SAMPLE_NUMBERS, ...SAMPLE[lang], company }
  return Object.entries(map).reduce((s, [k, v]) => s.split(`{${k}}`).join(v), text)
}

/** Suggested body for the WhatsApp Business template (8 numbered variables, as the API expects). */
export const API_TEMPLATE_TEXT = {
  en: 'Hello {{1}}, your wages from {{2}} to {{3}}: {{4}} days worked, total earned {{5}}, advance deducted {{6}}. Amount in hand: {{7}}. Balance to be paid: {{8}}. Thank you.',
  hi: 'नमस्ते {{1}}, {{2}} से {{3}} तक आपकी मज़दूरी: {{4}} दिन काम, कुल कमाई {{5}}, अग्रिम कटौती {{6}}। हाथ में मिलने वाली राशि: {{7}}। देना बाकी: {{8}}। धन्यवाद।',
  mr: 'नमस्कार {{1}}, {{2}} ते {{3}} पर्यंतचा तुमचा पगार: {{4}} दिवस काम, एकूण कमाई {{5}}, उचल कपात {{6}}. हातात मिळणारी रक्कम: {{7}}. द्यायचे बाकी: {{8}}. धन्यवाद.',
}
