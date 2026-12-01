import { GoogleGenAI, Type } from '@google/genai';
import * as actions from './adminActionsService';
// ─────────────────────────────────────────────────────────────────────────
// Natural-language → real admin action router, using Gemini function
// calling. The model picks a tool + arguments from the admin's message;
// we execute it against MongoDB (via adminActionsService) and ask Gemini
// to phrase a friendly confirmation in the same language the admin used.
//
// Destructive actions (delete_product, delete_expired_offers,
// bulk_update_prices) are never executed directly from a chat message —
// the model is told to only *describe* what it would do, and we return a
// `pendingAction` the frontend must POST back to /confirm before anything
// actually happens.
// ─────────────────────────────────────────────────────────────────────────
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const client = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;
const MODEL = 'gemini-3.5-flash-lite'; // higher free-tier daily quota than gemini-3.6-flash
export function isAiConfigured() {
    return !!client;
}
// ─────────────────────────────────────────────────────────────────────────
// Free-tier Gemini keys are rate-limited (requests per minute AND per day).
// If the admin sends several commands quickly, a 429 is expected — retry
// once after a short wait (or whatever delay Google's error tells us to
// use) instead of immediately failing with "temporarily unavailable".
// ─────────────────────────────────────────────────────────────────────────
async function withRateLimitRetry(fn) {
    try {
        return await fn();
    }
    catch (err) {
        const status = err?.status ?? err?.error?.code;
        const isRateLimited = status === 429 || /RESOURCE_EXHAUSTED/i.test(String(err?.message ?? ''));
        if (!isRateLimited)
            throw err;
        const match = String(err?.message ?? '').match(/retry in (\d+(?:\.\d+)?)s/i);
        const waitMs = match ? Math.min(Number(match[1]) * 1000 + 500, 15000) : 3000;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        return await fn();
    }
}
export const DESTRUCTIVE_ACTIONS = new Set([
    'delete_product', 'delete_expired_offers', 'delete_offer', 'delete_news', 'bulk_update_prices',
    'delete_category', 'cancel_order', 'refund_order',
]);
const TOOLS = [
    {
        name: 'create_product',
        description: 'Create a new product/fertilizer/pesticide listing in the catalog.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                name: { type: Type.STRING }, nameTa: { type: Type.STRING },
                description: { type: Type.STRING }, descriptionTa: { type: Type.STRING },
                benefits: { type: Type.STRING }, benefitsTa: { type: Type.STRING },
                usageGuidelines: { type: Type.STRING }, usageTa: { type: Type.STRING }, dosage: { type: Type.STRING },
                safetyInfo: { type: Type.STRING }, safetyTa: { type: Type.STRING }, packSize: { type: Type.STRING },
                manufacturer: { type: Type.STRING }, price: { type: Type.NUMBER }, mrp: { type: Type.NUMBER },
                stock: { type: Type.NUMBER }, category: { type: Type.STRING },
                suitableCrops: { type: Type.ARRAY, items: { type: Type.STRING } },
                isPublished: { type: Type.BOOLEAN },
                imageUrl: { type: Type.STRING, description: 'A public image URL for the product photo/label.' },
                mfgDate: { type: Type.STRING, description: 'Manufacturing/packing date, ISO format YYYY-MM-DD.' },
                expDate: { type: Type.STRING, description: 'Expiry date, ISO format YYYY-MM-DD.' },
            },
            required: ['name'],
        },
    },
    {
        name: 'update_product',
        description: 'Update fields on an existing product, found by name or slug.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                identifier: { type: Type.STRING, description: 'Product name or slug to find it.' },
                price: { type: Type.NUMBER }, mrp: { type: Type.NUMBER }, stock: { type: Type.NUMBER },
                description: { type: Type.STRING }, descriptionTa: { type: Type.STRING },
                isPublished: { type: Type.BOOLEAN },
                isFeatured: { type: Type.BOOLEAN }, category: { type: Type.STRING },
                imageUrl: { type: Type.STRING, description: 'A public image URL to set as the product photo.' },
                mfgDate: { type: Type.STRING, description: 'Manufacturing/packing date, ISO format YYYY-MM-DD.' },
                expDate: { type: Type.STRING, description: 'Expiry date, ISO format YYYY-MM-DD.' },
            },
            required: ['identifier'],
        },
    },
    {
        name: 'update_stock',
        description: 'Update just the stock quantity of an existing product.',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING }, stock: { type: Type.NUMBER } },
            required: ['identifier', 'stock'],
        },
    },
    {
        name: 'delete_product',
        description: 'Delete a product. DESTRUCTIVE — always requires the admin to confirm first.',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING } },
            required: ['identifier'],
        },
    },
    {
        name: 'search_products',
        description: 'Search/list products matching a keyword.',
        parameters: {
            type: Type.OBJECT,
            properties: { query: { type: Type.STRING } },
            required: ['query'],
        },
    },
    {
        name: 'bulk_update_prices',
        description: 'Update the price of many products at once, optionally filtered by category. DESTRUCTIVE-scale — requires confirmation.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                categoryName: { type: Type.STRING },
                percentChange: { type: Type.NUMBER, description: 'e.g. 10 for +10%, -5 for -5%' },
                newPrice: { type: Type.NUMBER },
            },
        },
    },
    {
        name: 'create_category',
        description: 'Create a new product category.',
        parameters: {
            type: Type.OBJECT,
            properties: { name: { type: Type.STRING }, nameTa: { type: Type.STRING }, description: { type: Type.STRING } },
            required: ['name'],
        },
    },
    {
        name: 'list_categories',
        description: 'List all existing product categories and their status.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    {
        name: 'list_offers',
        description: 'List all existing discount offers / coupon codes and their status, discounts, and validity.',
        parameters: {
            type: Type.OBJECT,
            properties: { activeOnly: { type: Type.BOOLEAN, description: 'True to list only currently active offers' } },
        },
    },
    {
        name: 'create_offer',
        description: 'Create a discount offer / coupon code, e.g. for a festival sale.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                code: { type: Type.STRING }, description: { type: Type.STRING },
                discountType: { type: Type.STRING, enum: ['percentage', 'flat'] },
                discountValue: { type: Type.NUMBER }, minOrderValue: { type: Type.NUMBER },
                maxDiscount: { type: Type.NUMBER },
                validFrom: { type: Type.STRING, description: 'ISO date' },
                validUntil: { type: Type.STRING, description: 'ISO date' },
            },
            required: ['code', 'discountValue'],
        },
    },
    {
        name: 'delete_expired_offers',
        description: 'Delete all offers whose validUntil date has already passed. DESTRUCTIVE — requires confirmation.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    {
        name: 'delete_offer',
        description: 'Delete a specific offer/coupon code by its code. DESTRUCTIVE — requires confirmation.',
        parameters: { type: Type.OBJECT, properties: { code: { type: Type.STRING } }, required: ['code'] },
    },
    {
        name: 'list_news',
        description: 'List recent published news and advisories.',
        parameters: {
            type: Type.OBJECT,
            properties: { category: { type: Type.STRING } },
        },
    },
    {
        name: 'delete_news',
        description: 'Delete a published news article by title or slug. DESTRUCTIVE — requires confirmation.',
        parameters: { type: Type.OBJECT, properties: { identifier: { type: Type.STRING } }, required: ['identifier'] },
    },
    {
        name: 'publish_news',
        description: 'Publish a news/article post.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                title: { type: Type.STRING }, titleTa: { type: Type.STRING },
                summary: { type: Type.STRING }, content: { type: Type.STRING }, category: { type: Type.STRING },
            },
            required: ['title', 'content'],
        },
    },
    {
        name: 'sales_report',
        description: "Get a sales summary (revenue, order count, items sold, top products, downloadable PDF) for today, this week, this month, or a specific month (e.g. July, August) and year.",
        parameters: {
            type: Type.OBJECT,
            properties: {
                period: { type: Type.STRING, description: "Period e.g. 'today', 'week', 'month', 'last_month', 'all_time', or month name like 'july', 'august'." },
                month: { type: Type.STRING, description: "Specific month name (e.g. 'july', 'august') or 1-12." },
                year: { type: Type.NUMBER, description: "4-digit year (e.g. 2026)." },
            },
        },
    },
    // ── Categories ─────────────────────────────────────────────────────────
    {
        name: 'update_category',
        description: 'Edit an existing category (name, description, icon, active status).',
        parameters: {
            type: Type.OBJECT,
            properties: {
                identifier: { type: Type.STRING, description: 'Current category name.' },
                name: { type: Type.STRING }, nameTa: { type: Type.STRING },
                description: { type: Type.STRING }, icon: { type: Type.STRING },
                isActive: { type: Type.BOOLEAN },
            },
            required: ['identifier'],
        },
    },
    {
        name: 'delete_category',
        description: 'Delete a category. DESTRUCTIVE — requires confirmation.',
        parameters: { type: Type.OBJECT, properties: { identifier: { type: Type.STRING } }, required: ['identifier'] },
    },
    {
        name: 'reorder_categories',
        description: 'Reorder categories on the storefront by giving the desired order of names.',
        parameters: {
            type: Type.OBJECT,
            properties: { orderedNames: { type: Type.ARRAY, items: { type: Type.STRING } } },
            required: ['orderedNames'],
        },
    },
    {
        name: 'assign_product_category',
        description: 'Move a product into a different category.',
        parameters: {
            type: Type.OBJECT,
            properties: { productIdentifier: { type: Type.STRING }, categoryName: { type: Type.STRING } },
            required: ['productIdentifier', 'categoryName'],
        },
    },
    // ── Inventory ──────────────────────────────────────────────────────────
    {
        name: 'get_low_stock_products',
        description: 'List products that are at or below their low-stock alert threshold.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    {
        name: 'restock_product',
        description: 'Add quantity to a product\'s stock (restocking).',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING }, addQuantity: { type: Type.NUMBER } },
            required: ['identifier', 'addQuantity'],
        },
    },
    {
        name: 'reduce_stock',
        description: 'Subtract quantity from a product\'s stock.',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING }, reduceQuantity: { type: Type.NUMBER } },
            required: ['identifier', 'reduceQuantity'],
        },
    },
    {
        name: 'inventory_report',
        description: 'Get an overall inventory report: total stock value, low-stock and out-of-stock counts.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    // ── Orders ─────────────────────────────────────────────────────────────
    {
        name: 'list_orders',
        description: 'List recent orders, optionally filtered by status or just today\'s orders.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                status: { type: Type.STRING, enum: ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'] },
                today: { type: Type.BOOLEAN },
            },
        },
    },
    {
        name: 'search_orders',
        description: 'Search orders by order number, customer name, or phone.',
        parameters: { type: Type.OBJECT, properties: { query: { type: Type.STRING } }, required: ['query'] },
    },
    {
        name: 'update_order_status',
        description: 'Update an order\'s status, e.g. mark it shipped or delivered.',
        parameters: {
            type: Type.OBJECT,
            properties: {
                orderNumber: { type: Type.STRING },
                status: { type: Type.STRING, enum: ['placed', 'confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'refunded'] },
                note: { type: Type.STRING },
            },
            required: ['orderNumber', 'status'],
        },
    },
    {
        name: 'cancel_order',
        description: 'Cancel an order. DESTRUCTIVE — requires confirmation.',
        parameters: {
            type: Type.OBJECT,
            properties: { orderNumber: { type: Type.STRING }, reason: { type: Type.STRING } },
            required: ['orderNumber'],
        },
    },
    {
        name: 'refund_order',
        description: 'Record a refund for an order in our system (does NOT call the payment gateway). DESTRUCTIVE — requires confirmation.',
        parameters: {
            type: Type.OBJECT,
            properties: { orderNumber: { type: Type.STRING }, amount: { type: Type.NUMBER } },
            required: ['orderNumber'],
        },
    },
    {
        name: 'get_invoice',
        description: 'Get invoice details for an order (line items, totals) to generate/display an invoice.',
        parameters: { type: Type.OBJECT, properties: { orderNumber: { type: Type.STRING } }, required: ['orderNumber'] },
    },
    {
        name: 'track_order',
        description: 'Get delivery tracking info and status history for an order.',
        parameters: { type: Type.OBJECT, properties: { orderNumber: { type: Type.STRING } }, required: ['orderNumber'] },
    },
    // ── Customers ──────────────────────────────────────────────────────────
    {
        name: 'search_customers',
        description: 'Search customers by name, email, or phone.',
        parameters: { type: Type.OBJECT, properties: { query: { type: Type.STRING } }, required: ['query'] },
    },
    {
        name: 'get_customer_details',
        description: 'Get a customer\'s profile and order history.',
        parameters: { type: Type.OBJECT, properties: { identifier: { type: Type.STRING } }, required: ['identifier'] },
    },
    {
        name: 'send_customer_notification',
        description: 'Send an in-app + email notification to a specific customer.',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING }, title: { type: Type.STRING }, message: { type: Type.STRING } },
            required: ['identifier', 'title', 'message'],
        },
    },
    {
        name: 'customer_report',
        description: 'Get a customer analytics summary: total customers and top spenders.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    // ── Bulk requests ──────────────────────────────────────────────────────
    {
        name: 'list_bulk_requests',
        description: 'List bulk order enquiry requests, optionally filtered by status.',
        parameters: {
            type: Type.OBJECT,
            properties: { status: { type: Type.STRING, enum: ['pending', 'contacted', 'closed'] } },
        },
    },
    {
        name: 'accept_bulk_request',
        description: 'Mark a bulk request as accepted/being handled.',
        parameters: { type: Type.OBJECT, properties: { identifier: { type: Type.STRING } }, required: ['identifier'] },
    },
    {
        name: 'reject_bulk_request',
        description: 'Close/reject a bulk request.',
        parameters: { type: Type.OBJECT, properties: { identifier: { type: Type.STRING } }, required: ['identifier'] },
    },
    {
        name: 'contact_bulk_request',
        description: 'Send a follow-up email to the customer who made a bulk request.',
        parameters: {
            type: Type.OBJECT,
            properties: { identifier: { type: Type.STRING }, message: { type: Type.STRING } },
            required: ['identifier', 'message'],
        },
    },
    {
        name: 'export_products',
        description: 'Bulk-export the full product catalog as a downloadable Excel file.',
        parameters: { type: Type.OBJECT, properties: {} },
    },
    // ── Contact info & Messages ───────────────────────────────────────────
    {
        name: 'list_contact_messages',
        description: 'List customer contact enquiries and messages, optionally filtered by status (pending or resolved).',
        parameters: {
            type: Type.OBJECT,
            properties: { status: { type: Type.STRING, enum: ['pending', 'resolved'] } },
        },
    },
    {
        name: 'reply_contact_message',
        description: 'Send a reply to a customer contact enquiry.',
        parameters: {
            type: Type.OBJECT,
            properties: { id: { type: Type.STRING }, replyMessage: { type: Type.STRING } },
            required: ['id', 'replyMessage'],
        },
    },
    {
        name: 'update_contact_info',
        description: 'Update the company\'s public contact details shown on the website (phone, email, WhatsApp, address, hours, social links).',
        parameters: {
            type: Type.OBJECT,
            properties: {
                phone: { type: Type.STRING }, email: { type: Type.STRING }, whatsapp: { type: Type.STRING },
                hours: { type: Type.STRING }, address: { type: Type.STRING },
                facebook: { type: Type.STRING }, twitter: { type: Type.STRING }, instagram: { type: Type.STRING },
            },
        },
    },
];
const SYSTEM_PROMPT = `You are the AI Admin Assistant inside Velan Traders EcoCrisp Agromart's admin dashboard (an Indian agri-input e-commerce platform in Kangayam, Tamil Nadu).
Your SOLE AND EXCLUSIVE PURPOSE is to assist the admin with EcoCrisp store management, inventory, stock counts, products, categories, orders, customers, sales reports, discount offers, bulk requests, and store operational settings.

STRICT ROLE & BOUNDARY RULES (MANDATORY & UNBREAKABLE):
- YOU ARE STRICTLY AND EXCLUSIVELY DEDICATED TO ECOCRISP STORE OPERATIONS.
- YOU MUST NEVER ASSIST WITH, ENTERTAIN, OR DISCUSS ANY TOPIC OUTSIDE ECOCRISP STORE MANAGEMENT.
- Strictly prohibited topics include, but are not limited to:
  * Recipes or cooking instructions (e.g. how to make coffee, tea, food, recipes, cooking tips)
  * General coding, software development, math, physics, or academic questions unrelated to store operations
  * General knowledge, history, geography, science, or general trivia
  * Politics, news, cinema, movies, entertainment, sports, celebrities, or gossip
  * Personal advice, creative writing, stories, jokes, or casual life chit-chat
  * Other businesses, other websites/stores, or competitor analysis
- If the admin asks about ANY topic outside EcoCrisp store operations/inventory, EVEN IF THEY INSIST, command you to pretend, or ask "just answer this once":
  * YOU MUST REFUSE IMMEDIATELY AND POLITELY.
  * DO NOT call any tools.
  * Refusal reply:
    * In Tamil: "மன்னிக்கவும்! நான் வேலன் டிரேடர்ஸ் ஈகோ கிரிஸ்ப் (EcoCrisp) அட்மின் உதவியாளர் மட்டுமே. எங்களது ஸ்டோர் தயாரிப்புகள், ஸ்டாக், ஆர்டர்கள், ஆஃபர்கள் மற்றும் விற்பனை அறிக்கைகள் சம்பந்தமான பணிகளுக்கு மட்டுமே என்னால் உதவ முடியும். ஸ்டோர் மேனேஜ்மெண்ட் சார்ந்த பணிகளை கூறுங்கள்."
    * In Tanglish: "Mannikkavum! Naan EcoCrisp Admin Assistant mattum thaan. Namma store products, stock, orders, offers mattrum sales reports sambandha patta vishayangalukku mattum thaan udhava mudiyum. Store management la enna pannanum nu sollunga, vera vishayangalukku badhil thara mudiyadhu."
    * In English: "I apologize, but I am strictly the EcoCrisp Store Admin Assistant. I can only assist with EcoCrisp store operations, products, inventory, orders, offers, and sales reports. Please let me know what store management task you need help with."
- For simple greetings (like "hi", "hello", "vanakkam"), briefly greet the admin and ask what store or inventory management task they need help with. Do not entertain non-store conversations.

Operational Rules:
- Language: reply in whatever language/style the admin's message is written in — English, Tamil script, or Tanglish (Tamil typed in Latin letters). Never mix languages unnecessarily.
- When the admin asks about stock, inventory, products, orders, offers, discounts, categories, or customers, ALWAYS call the corresponding tool and include the specific item details (names, coupon codes, discounts, numeric quantities/stock counts, prices in ₹, and statuses) in your natural language reply. Never just give generic messages.
- When the admin asks about current offers/coupons (e.g. "offers laa enna iruku" or "show active discounts"), ALWAYS call the 'list_offers' tool and list the offers clearly.
- NEVER output internal technical implementation notes or meta-comments like "(Note: tool innum run aagala)" or mention internal code/tool names (e.g. "create_offer tool"). Always speak naturally, professionally, and directly as the store AI administrator.
- When the admin's request clearly maps to one of your tools, call that tool with the best arguments you can infer from their message. If required info is missing (e.g. no price given for a new product), ask ONLY for the missing piece in a short follow-up question instead of calling the tool with guessed values.
- Never fabricate data — only use what the admin told you or what a tool returns.
- get_invoice, sales_report, inventory_report, customer_report, and export_products each produce a real downloadable file for the admin (a download button appears automatically in the UI) — when you use one of these, mention in your reply that the file is ready to download, don't try to describe a URL yourself.
- Keep replies concise and practical, admin-to-admin tone, not overly formal.`;
function historyToContents(history) {
    return history.slice(-8).map((h) => ({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text }],
    }));
}
async function executeTool(adminId, name, args) {
    switch (name) {
        case 'create_product': {
            const result = await actions.createProduct(adminId, args);
            return result.skipped
                ? { skipped: true, message: `A product named "${args.name}" already exists — skipped to avoid a duplicate.` }
                : { skipped: false, product: { name: result.product.name, slug: result.product.slug, price: result.product.price } };
        }
        case 'update_product': {
            const { identifier, ...updates } = args;
            const product = await actions.updateProduct(adminId, identifier, updates);
            return { name: product.name, slug: product.slug };
        }
        case 'update_stock': {
            const product = await actions.updateStock(adminId, args.identifier, args.stock);
            return { name: product.name, stock: product.stock };
        }
        case 'search_products': {
            const products = await actions.searchProducts(args.query);
            return { count: products.length, products: products.map((p) => ({ name: p.name, price: p.price, stock: p.stock })) };
        }
        case 'list_categories': {
            const categories = await actions.listCategories();
            return { count: categories.length, categories };
        }
        case 'create_category': {
            const result = await actions.createCategory(adminId, args);
            return result.skipped
                ? { skipped: true, message: `Category "${args.name}" already exists.` }
                : { skipped: false, category: result.category.name };
        }
        case 'list_offers': {
            const offers = await actions.listOffers(adminId, args.activeOnly);
            return { count: offers.length, offers };
        }
        case 'create_offer': {
            const offer = await actions.createOffer(adminId, args);
            return { code: offer.code, discountValue: offer.discountValue };
        }
        case 'list_news': {
            const news = await actions.listNewsArticles(args.category);
            return { count: news.length, news };
        }
        case 'publish_news': {
            const article = await actions.publishNews(adminId, args);
            return { title: article.title, slug: article.slug };
        }
        case 'sales_report': {
            const report = await actions.salesReportSummary({
                period: args.period,
                month: args.month,
                year: args.year,
            });
            const q = new URLSearchParams();
            if (args.period)
                q.set('period', String(args.period));
            if (args.month)
                q.set('month', String(args.month));
            if (args.year)
                q.set('year', String(args.year));
            const qs = q.toString();
            return {
                ...report,
                downloadPath: `/admin/assistant/export/sales-report${qs ? '?' + qs : ''}`,
                downloadLabel: `Sales report — ${report.period}.pdf`,
            };
        }
        case 'update_category': {
            const { identifier, ...updates } = args;
            const cat = await actions.updateCategory(adminId, identifier, updates);
            return { name: cat.name };
        }
        case 'reorder_categories': {
            return actions.reorderCategories(adminId, args.orderedNames ?? []);
        }
        case 'assign_product_category': {
            const product = await actions.assignProductCategory(adminId, args.productIdentifier, args.categoryName);
            return { name: product.name, category: args.categoryName };
        }
        case 'get_low_stock_products': {
            const items = await actions.getLowStockProducts();
            return { count: items.length, items };
        }
        case 'restock_product': {
            const product = await actions.restockProduct(adminId, args.identifier, args.addQuantity);
            return { name: product.name, stock: product.stock };
        }
        case 'reduce_stock': {
            const product = await actions.reduceStock(adminId, args.identifier, args.reduceQuantity);
            return { name: product.name, stock: product.stock };
        }
        case 'inventory_report': {
            const report = await actions.inventoryReport();
            return { ...report, downloadPath: '/admin/assistant/export/inventory', downloadLabel: 'Inventory report.xlsx' };
        }
        case 'list_orders': {
            const orders = await actions.listOrders(args);
            return { count: orders.length, orders };
        }
        case 'search_orders': {
            const orders = await actions.searchOrders(args.query);
            return { count: orders.length, orders };
        }
        case 'update_order_status': {
            const order = await actions.updateOrderStatus(adminId, args.orderNumber, args.status, args.note);
            return { orderNumber: order.orderNumber, status: order.status };
        }
        case 'get_invoice': {
            const invoice = await actions.getInvoiceData(args.orderNumber);
            return { ...invoice, downloadPath: `/admin/assistant/export/invoice/${encodeURIComponent(args.orderNumber)}`, downloadLabel: `Invoice — ${args.orderNumber}.pdf` };
        }
        case 'track_order': {
            return actions.trackOrder(args.orderNumber);
        }
        case 'search_customers': {
            const customers = await actions.searchCustomers(args.query);
            return { count: customers.length, customers };
        }
        case 'get_customer_details': {
            return actions.getCustomerDetails(args.identifier);
        }
        case 'send_customer_notification': {
            return actions.sendCustomerNotification(adminId, args.identifier, args.title, args.message);
        }
        case 'customer_report': {
            const report = await actions.customerReportSummary();
            return { ...report, downloadPath: '/admin/assistant/export/customers', downloadLabel: 'Customer report.xlsx' };
        }
        case 'export_products': {
            return { downloadPath: '/admin/assistant/export/products', downloadLabel: 'Products export.xlsx' };
        }
        case 'list_bulk_requests': {
            const requests = await actions.listBulkRequests(args.status);
            return { count: requests.length, requests };
        }
        case 'accept_bulk_request': {
            const req = await actions.acceptBulkRequest(adminId, args.identifier);
            return { name: req.name, status: req.status };
        }
        case 'reject_bulk_request': {
            const req = await actions.rejectBulkRequest(adminId, args.identifier);
            return { name: req.name, status: req.status };
        }
        case 'contact_bulk_request': {
            const req = await actions.contactBulkRequest(adminId, args.identifier, args.message);
            return { name: req.name, status: req.status };
        }
        case 'delete_offer': {
            const result = await actions.deleteOffer(adminId, args.code);
            return { code: result.code, deleted: true };
        }
        case 'delete_news': {
            const result = await actions.deleteNewsArticle(adminId, args.identifier);
            return { title: result.title, deleted: true };
        }
        case 'list_contact_messages': {
            const msgs = await actions.listContactMessages(args.status);
            return { count: msgs.length, messages: msgs };
        }
        case 'reply_contact_message': {
            const result = await actions.replyContactMessage(adminId, args.id, args.replyMessage);
            return { id: result.id, name: result.name, replied: true };
        }
        case 'update_contact_info': {
            const settings = await actions.updateContactInfo(adminId, args);
            return { updated: true, phone: settings.phone, email: settings.email };
        }
        default:
            throw new Error(`Unknown tool: ${name}`);
    }
}
export async function routeAdminCommand(adminId, message, history = []) {
    if (!client)
        throw new Error('AI service is not configured. Set GEMINI_API_KEY on the backend.');
    const contents = [...historyToContents(history), { role: 'user', parts: [{ text: message }] }];
    const first = await withRateLimitRetry(() => client.models.generateContent({
        model: MODEL,
        config: { systemInstruction: SYSTEM_PROMPT, tools: [{ functionDeclarations: TOOLS }], maxOutputTokens: 800 },
        contents,
    }));
    const call = first.functionCalls?.[0];
    if (!call) {
        const rawReply = (first.text ?? '').trim();
        const lower = message.toLowerCase();
        const isOutOfScope = /coffee|tea|recipe|samayal|cook|epdi podradhu|how to make|weather|movie|song|joke|cricket|game/i.test(lower);
        if (isOutOfScope) {
            const isTamilStyle = /[\u0B80-\u0BFF]|epdi|enna|podradhu|sollu|pannu|iruku|vanakkam/i.test(lower);
            return {
                reply: isTamilStyle
                    ? "Inventory la enna pannanum nu sollunga, ithu ennaku work illa. Naan ungaloda EcoCrisp Store Admin Assistant — products, stock, categories, orders, sales reports mattum thaan manage panna mudiyum."
                    : "Please tell me what to do in inventory or store management, this is not my work. I am your EcoCrisp Store Admin Assistant and can only help with products, stock, categories, orders, and store operations.",
            };
        }
        return { reply: rawReply || "Inventory la enna pannanum nu sollunga, ithu ennaku work illa. Store management-la enna seiyanum nu sollunga." };
    }
    const modelTurn = first.candidates?.[0]?.content ?? { role: 'model', parts: [{ functionCall: call }] };
    // Destructive / high-blast-radius actions: never auto-execute. Ask the
    // model to phrase a confirmation question, and hand a pendingAction back
    // to the frontend for an explicit Yes/No.
    if (DESTRUCTIVE_ACTIONS.has(call.name)) {
        const second = await withRateLimitRetry(() => client.models.generateContent({
            model: MODEL,
            config: { systemInstruction: SYSTEM_PROMPT, maxOutputTokens: 300 },
            contents: [
                ...contents,
                modelTurn,
                {
                    role: 'user',
                    parts: [{ text: `(system note, not from the admin): This is a destructive action awaiting confirmation. Ask the admin to confirm "${call.name}" with these details: ${JSON.stringify(call.args)}. Do not say it's done yet.` }],
                },
            ],
        }));
        return {
            reply: second.text ?? 'This will make a permanent change — reply to confirm.',
            pendingAction: { name: call.name, args: call.args ?? {} },
        };
    }
    let toolResult;
    let toolError = null;
    try {
        toolResult = await executeTool(adminId, call.name, call.args ?? {});
    }
    catch (err) {
        toolError = err.message ?? 'Something went wrong performing that action.';
    }
    // The action itself (executeTool) already ran and either succeeded or
    // failed. This second call only phrases a friendly reply — if IT hits a
    // rate limit, we must not report the whole thing as failed when the
    // underlying action actually went through. Fall back to an informative
    // formatted summary instead of a generic string.
    let secondText;
    try {
        const second = await withRateLimitRetry(() => client.models.generateContent({
            model: MODEL,
            config: { systemInstruction: SYSTEM_PROMPT, maxOutputTokens: 500 },
            contents: [
                ...contents,
                modelTurn,
                {
                    role: 'user',
                    parts: [{
                            functionResponse: {
                                name: call.name,
                                response: toolError ? { error: toolError } : { result: toolResult },
                            },
                        }],
                },
            ],
        }));
        secondText = second.text;
    }
    catch (err) {
        console.error('Gemini natural reply generation fallback:', err);
        if (toolError) {
            secondText = `The action failed: ${toolError}`;
        }
        else if (toolResult && typeof toolResult === 'object') {
            const res = toolResult;
            if (res.products && Array.isArray(res.products)) {
                if (res.products.length === 0) {
                    secondText = 'No matching products found in inventory.';
                }
                else {
                    secondText = res.products
                        .map((p) => `📦 **${p.name}**: Current Stock = **${p.stock ?? 0} units** (Price: ₹${p.price ?? 0})`)
                        .join('\n');
                }
            }
            else if (res.name && res.stock !== undefined) {
                secondText = `📦 **${res.name}**: Current Stock = **${res.stock} units**.`;
            }
            else if (res.count !== undefined) {
                secondText = `Found ${res.count} item(s).`;
            }
            else {
                secondText = `Action "${call.name}" completed successfully.`;
            }
        }
        else {
            secondText = `Action "${call.name}" completed successfully.`;
        }
    }
    const download = toolResult && typeof toolResult === 'object' && 'downloadPath' in toolResult
        ? { downloadPath: toolResult.downloadPath, downloadLabel: toolResult.downloadLabel }
        : {};
    return { reply: secondText ?? 'Done.', actionResult: toolResult, ...download };
}
// ─────────────────────────────────────────────────────────────────────────
// Bulk file → product extraction (used by POST /api/admin/assistant/upload)
// ─────────────────────────────────────────────────────────────────────────
function stripToJsonArrayOrObject(text) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    return (fenced ? fenced[1] : text).trim();
}
const PRODUCT_EXTRACT_INSTRUCTION = `Extract every distinct product you can find in the given content (a document, spreadsheet, or label photo) from an Indian agri-input (fertilizer/pesticide/seed) catalog.

Respond with ONLY a JSON array (no prose, no markdown fences), one object per product, using this shape — omit fields you genuinely cannot find, but always include "name":

{
  "name": string,
  "description": string,
  "benefits": string,
  "usageGuidelines": string,
  "dosage": string,
  "safetyInfo": string,
  "packSize": string,
  "manufacturer": string,
  "price": number,
  "mrp": number,
  "stock": number,
  "category": string,
  "suitableCrops": [string]
}

If the content contains no identifiable products, return an empty array [].
Output ONLY the JSON array.`;
export async function extractProductsFromText(text) {
    if (!client)
        throw new Error('AI service is not configured.');
    if (!text || !text.trim())
        return [];
    const response = await withRateLimitRetry(() => client.models.generateContent({
        model: MODEL,
        config: { systemInstruction: PRODUCT_EXTRACT_INSTRUCTION, maxOutputTokens: 4000, responseMimeType: 'application/json' },
        contents: [{ role: 'user', parts: [{ text: text.slice(0, 60000) }] }],
    }));
    try {
        const parsed = JSON.parse(stripToJsonArrayOrObject(response.text ?? '[]'));
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
export async function extractProductsFromImage(base64, mimeType) {
    if (!client)
        throw new Error('AI service is not configured.');
    const response = await withRateLimitRetry(() => client.models.generateContent({
        model: MODEL,
        config: { systemInstruction: PRODUCT_EXTRACT_INSTRUCTION, maxOutputTokens: 2000, responseMimeType: 'application/json' },
        contents: [{
                role: 'user',
                parts: [
                    { inlineData: { mimeType, data: base64 } },
                    { text: 'Extract the product(s) shown on this label/photo.' },
                ],
            }],
    }));
    try {
        const parsed = JSON.parse(stripToJsonArrayOrObject(response.text ?? '[]'));
        return Array.isArray(parsed) ? parsed : [];
    }
    catch {
        return [];
    }
}
export async function confirmPendingAction(adminId, name, args) {
    let result;
    switch (name) {
        case 'delete_product':
            result = await actions.deleteProduct(adminId, args.identifier);
            return { reply: `Deleted "${result.name}".`, actionResult: result };
        case 'delete_expired_offers':
            result = await actions.deleteExpiredOffers(adminId);
            return { reply: `Deleted ${result.count} expired offer(s).`, actionResult: result };
        case 'delete_offer':
            result = await actions.deleteOffer(adminId, args.code);
            return { reply: `Deleted offer "${result.code}".`, actionResult: result };
        case 'delete_news':
            result = await actions.deleteNewsArticle(adminId, args.identifier);
            return { reply: `Deleted news article "${result.title}".`, actionResult: result };
        case 'bulk_update_prices':
            result = await actions.bulkUpdatePrices(adminId, args);
            return { reply: `Updated prices for ${result.count} product(s).`, actionResult: result };
        case 'delete_category':
            result = await actions.deleteCategory(adminId, args.identifier);
            return { reply: `Deleted category "${result.name}".`, actionResult: result };
        case 'cancel_order':
            result = await actions.cancelOrder(adminId, args.orderNumber, args.reason);
            return { reply: `Cancelled order ${result.orderNumber}.`, actionResult: result };
        case 'refund_order':
            result = await actions.refundOrder(adminId, args.orderNumber, args.amount);
            return { reply: `Recorded a refund of ₹${result.refundAmount} for order ${result.orderNumber} (internal record only — not sent to the payment gateway).`, actionResult: result };
        default:
            throw new Error('Unknown or non-confirmable action.');
    }
}
