/**
 * Parses Indian Bank & UPI App incoming SMS / push notifications to extract:
 * 1. Transaction Type (Credit vs Debit)
 * 2. Amount in INR
 * 3. 12-digit NPCI UPI UTR / RRN
 */
export function parseBankSms(text) {
    if (!text || typeof text !== 'string') {
        return { isCredit: false, amount: null, utr: null, rawText: '' };
    }
    const cleanText = text.trim();
    const lower = cleanText.toLowerCase();
    // 1. Credit Verification — Must be a credit/received notification, not a debit
    const isDebit = /\b(debited|sent|withdrawn|paid|transfer to)\b/i.test(lower);
    const isCredit = /\b(credited|received|deposited|added to|payment of|transfer from|credited with|credited by)\b/i.test(lower) && !isDebit;
    if (!isCredit) {
        return { isCredit: false, amount: null, utr: null, rawText: cleanText };
    }
    // 2. Amount Extraction
    // Examples: "INR 1.00", "Rs 1.00", "Rs. 100", "₹1.00", "credited with 500.00"
    let amount = null;
    const amountRegexes = [
        /(?:inr|rs\.?|₹)\s*([0-9]+(?:\.[0-9]{1,2})?)/i,
        /credited\s*(?:with|by)?\s*(?:inr|rs\.?|₹)?\s*([0-9]+(?:\.[0-9]{1,2})?)/i,
        /received\s*(?:inr|rs\.?|₹)?\s*([0-9]+(?:\.[0-9]{1,2})?)/i,
    ];
    for (const rgx of amountRegexes) {
        const match = cleanText.match(rgx);
        if (match && match[1]) {
            const parsed = parseFloat(match[1]);
            if (!isNaN(parsed) && parsed > 0) {
                amount = parsed;
                break;
            }
        }
    }
    // 3. 12-digit UPI UTR / RRN Extraction
    // Indian UPI standard specifies a 12-digit reference number (RRN).
    let utr = null;
    const utrRegexes = [
        // Matches: UPI/453067759372 or UPI:453067759372 or UPI-453067759372 or UPI 453067759372
        /upi[/:\s-]([0-9]{12})\b/i,
        // Matches: Ref: 453067759372 or Ref no 453067759372 or UTR 453067759372 or RRN 453067759372
        /(?:ref(?:erence)?(?:\s*no\.?)?|rrn|utr|txn(?:\s*id)?)[/:\s#-]*([0-9]{12})\b/i,
        // Fallback: any standalone 12-digit number in the credit SMS
        /\b([0-9]{12})\b/,
    ];
    for (const rgx of utrRegexes) {
        const match = cleanText.match(rgx);
        if (match && match[1]) {
            utr = match[1];
            break;
        }
    }
    // 4. Identify Bank if possible
    let bank = 'UPI Bank';
    if (/icici/i.test(lower))
        bank = 'ICICI Bank';
    else if (/hdfc/i.test(lower))
        bank = 'HDFC Bank';
    else if (/sbi|state bank/i.test(lower))
        bank = 'State Bank of India';
    else if (/axis/i.test(lower))
        bank = 'Axis Bank';
    else if (/kotak/i.test(lower))
        bank = 'Kotak Bank';
    else if (/phonepe/i.test(lower))
        bank = 'PhonePe';
    else if (/gpay|google pay/i.test(lower))
        bank = 'Google Pay';
    else if (/paytm/i.test(lower))
        bank = 'Paytm';
    return {
        isCredit: true,
        amount,
        utr,
        bank,
        rawText: cleanText,
    };
}
