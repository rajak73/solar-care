// Messages to the families, in English and Hindi. The installer reads each one before sending it.
import { rupees } from './care.js';

const MONTH = { en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], hi: ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'] };
const plainDay = (d, l) => { const [y, m, x] = d.split('-').map(Number); return `${x} ${MONTH[l][m - 1]} ${y}`; };

export function familyMessage(h, kind, rating, lang = 'en') {
  const hi = lang === 'hi'; const off = rating?.state === 'fault' && rating.history.at(-1)?.units === 0;
  if (kind === 'visit') return hi ? `नमस्ते, यह आपके सोलर इंस्टॉलर का संदेश है। आपके ${h.kw} kW सिस्टम की मुफ्त सर्विस का समय हो गया है। इस हफ्ते कौन सा दिन ठीक रहेगा?` : `Hello, this is your solar installer. A free service visit is due for your ${h.kw} kW system. Which day this week suits you?`;
  if (kind === 'care') return hi ? `नमस्ते, यह आपके सोलर इंस्टॉलर का संदेश है। आपके ${h.kw} kW सिस्टम की पांच साल की मुफ्त सर्विस पूरी हो चुकी है। क्या आप आगे भी सफाई और जांच करवाना चाहेंगे? कीमत हम आपको भेज देंगे।` : `Hello, this is your solar installer. The five years of free service on your ${h.kw} kW system are over. Would you like us to keep cleaning and checking it? I can send you the price.`;
  return hi ? `नमस्ते, यह आपके सोलर इंस्टॉलर का संदेश है। पिछले महीने आपके ${h.kw} kW सिस्टम ने आसपास के ऐसे ही घरों से कम बिजली बनाई। हम इसकी मुफ्त जांच करना चाहते हैं। कृपया पैनल और इन्वर्टर की स्क्रीन की फोटो भेजें, और बताएं कि किस दिन आएं।${off ? ' यह भी बताएं कि इन्वर्टर की लाइट जल रही है या नहीं।' : ''}` : `Hello, this is your solar installer. Your ${h.kw} kW system made less power than similar homes nearby last month. We would like to check it, at no charge. Please send a photo of the panels and of the inverter screen, and tell us which day suits you for a visit.${off ? ' Please also tell us if the inverter light is on.' : ''}`;
}

/** A short report a family can understand: what the system made, what that is worth, and how it compares. */
export function familyReport(h, rating, visit, price, lang = 'en') {
  const last = rating.history.at(-1); if (!last) return ''; const hi = lang === 'hi'; const money = price > 0 ? rupees(last.units * price) : '';
  const share = last.share === null ? '' : last.share >= 0.95 ? (hi ? 'यह आसपास के ऐसे ही घरों के बराबर या उनसे बेहतर है।' : 'That is as good as similar homes nearby, or better.') : hi ? `यह आसपास के ऐसे ही घरों का ${Math.round(last.share * 100)}% है।` : `That is ${Math.round(last.share * 100)}% of what similar homes nearby made.`;
  return hi ? [`${h.name}: सोलर रिपोर्ट`, '', `${plainDay(last.from, 'hi')} से ${plainDay(last.to, 'hi')} तक आपके ${h.kw} kW सिस्टम ने ${last.units} यूनिट बिजली बनाई।${money ? ` ${rupees(price)} प्रति यूनिट के हिसाब से इसकी कीमत लगभग ${money} है।` : ''}`, ...(share ? [share] : []), ...(visit?.due && visit.state !== 'paid' ? ['', `अगली सर्विस ${plainDay(visit.due, 'hi')} तक होनी है।`] : [])].join('\n')
    : [`${h.name}: solar report`, '', `From ${plainDay(last.from, 'en')} to ${plainDay(last.to, 'en')} your ${h.kw} kW system made ${last.units} units.${money ? ` At ${rupees(price)} a unit, that is worth about ${money}.` : ''}`, ...(share ? [share] : []), ...(visit?.due && visit.state !== 'paid' ? ['', `The next service visit is due by ${plainDay(visit.due, 'en')}.`] : [])].join('\n');
}
