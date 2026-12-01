import PDFDocument from 'pdfkit';
import * as XLSX from 'xlsx';
import { Product } from '../models/Product';
import { User } from '../models/User';
import { Order } from '../models/Order';
import * as actions from './adminActionsService';
// ─────────────────────────────────────────────────────────────────────────
// Turns data already computed by adminActionsService into real downloadable
// files (Buffers) — invoices and sales reports as PDF, everything tabular
// as Excel (.xlsx). Routes in routes/adminAssistant.ts stream these back
// with the right content-type/filename.
// ─────────────────────────────────────────────────────────────────────────
const BRAND_GREEN = '#166534';
const BRAND_DARK = '#0d2b12';
function pdfBuffer(build) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', margin: 40 });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        build(doc);
        doc.end();
    });
}
function pdfHeader(doc, title) {
    doc.rect(0, 0, doc.page.width, 70).fill(BRAND_DARK);
    doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text('EcoCrisp Agromart', 40, 22);
    doc.fontSize(10).font('Helvetica').fillColor('#d1fae5').text('Velan Traders, Tiruppur Road, Kangayam – 638701, Tamil Nadu', 40, 46);
    doc.fillColor('#111827').fontSize(15).font('Helvetica-Bold').text(title, 40, 90);
    doc.moveDown();
    doc.fillColor('#111827');
}
// ── Invoice PDF ─────────────────────────────────────────────────────────
export async function generateInvoicePdf(orderNumber) {
    const invoice = await actions.getInvoiceData(orderNumber);
    return pdfBuffer((doc) => {
        pdfHeader(doc, `Invoice — Order ${invoice.orderNumber}`);
        doc.moveDown(2);
        doc.fontSize(10).font('Helvetica');
        doc.text(`Date: ${new Date(invoice.date).toLocaleDateString('en-IN')}`);
        doc.text(`Customer: ${invoice.customer}`);
        doc.text(`Delivery Address: ${invoice.address}`);
        doc.text(`Payment: ${invoice.paymentMethod.toUpperCase()} — ${invoice.paymentStatus}`);
        doc.moveDown();
        // Table header
        const tableTop = doc.y + 8;
        const colX = { name: 40, qty: 300, price: 370, total: 460 };
        doc.font('Helvetica-Bold').fontSize(10);
        doc.text('Item', colX.name, tableTop);
        doc.text('Qty', colX.qty, tableTop);
        doc.text('Unit Price', colX.price, tableTop);
        doc.text('Total', colX.total, tableTop);
        doc.moveTo(40, tableTop + 16).lineTo(555, tableTop + 16).strokeColor('#d1d5db').stroke();
        let y = tableTop + 24;
        doc.font('Helvetica').fontSize(10);
        for (const item of invoice.items) {
            doc.text(item.productName, colX.name, y, { width: 250 });
            doc.text(String(item.quantity), colX.qty, y);
            doc.text(`Rs. ${item.unitPrice}`, colX.price, y);
            doc.text(`Rs. ${item.totalPrice}`, colX.total, y);
            y += 20;
        }
        doc.moveTo(40, y + 4).lineTo(555, y + 4).strokeColor('#d1d5db').stroke();
        y += 16;
        doc.font('Helvetica').text(`Subtotal: Rs. ${invoice.subtotal}`, 370, y);
        y += 16;
        if (invoice.discount) {
            doc.text(`Discount: -Rs. ${invoice.discount}`, 370, y);
            y += 16;
        }
        doc.text(`Delivery: Rs. ${invoice.deliveryCharge}`, 370, y);
        y += 16;
        doc.font('Helvetica-Bold').fontSize(12).fillColor(BRAND_GREEN).text(`Total: Rs. ${invoice.total}`, 370, y);
        doc.fillColor('#9ca3af').fontSize(8).text('This is a system-generated invoice.', 40, doc.page.height - 60);
    });
}
// ── Sales report PDF ────────────────────────────────────────────────────
// ── Sales report PDF ────────────────────────────────────────────────────
export async function generateSalesReportPdf(filter = 'all') {
    const report = await actions.salesReportSummary(filter);
    return pdfBuffer((doc) => {
        pdfHeader(doc, `Sales Report — ${report.period}`);
        doc.moveDown(1.5);
        // Metadata
        doc.fontSize(9).font('Helvetica').fillColor('#6b7280');
        doc.text(`Generated on: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} (IST)`);
        doc.text(`Period Range: ${new Date(report.from).toLocaleDateString('en-IN')} to ${new Date(report.to).toLocaleDateString('en-IN')}`);
        doc.moveDown();
        // Summary Box
        const boxTop = doc.y;
        doc.rect(40, boxTop, 515, 60).fillAndStroke('#f0fdf4', '#bbf7d0');
        doc.fillColor('#166534').fontSize(10).font('Helvetica-Bold');
        doc.text('Key Performance Indicators', 55, boxTop + 10);
        doc.font('Helvetica').fontSize(9).fillColor('#1f2937');
        doc.text(`Total Revenue: Rs. ${report.totalRevenue.toLocaleString('en-IN')}`, 55, boxTop + 28);
        doc.text(`Total Orders: ${report.totalOrders}`, 55, boxTop + 42);
        doc.text(`Items Sold: ${report.itemsSold}`, 230, boxTop + 28);
        doc.text(`Avg Order Value: Rs. ${report.avgOrderValue.toLocaleString('en-IN')}`, 230, boxTop + 42);
        doc.y = boxTop + 75;
        doc.moveDown();
        // Top Selling Products Table
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text('Top Selling Products', 40, doc.y);
        doc.moveDown(0.5);
        const tableTop = doc.y;
        const colX = { name: 40, qty: 340, rev: 440 };
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#374151');
        doc.text('Product Name', colX.name, tableTop);
        doc.text('Qty Sold', colX.qty, tableTop);
        doc.text('Revenue', colX.rev, tableTop);
        doc.moveTo(40, tableTop + 14).lineTo(555, tableTop + 14).strokeColor('#d1d5db').stroke();
        let y = tableTop + 20;
        doc.font('Helvetica').fontSize(9).fillColor('#1f2937');
        if (report.topProducts.length === 0) {
            doc.text('No sales recorded for this period.', colX.name, y);
            y += 20;
        }
        else {
            for (const p of report.topProducts) {
                doc.text(p.name, colX.name, y, { width: 280 });
                doc.text(String(p.qty), colX.qty, y);
                doc.text(`Rs. ${p.revenue.toLocaleString('en-IN')}`, colX.rev, y);
                y += 18;
            }
        }
        doc.moveTo(40, y + 4).lineTo(555, y + 4).strokeColor('#e5e7eb').stroke();
        y += 18;
        // Customer Orders Breakdown Table
        doc.y = y;
        if (doc.y > 640) {
            doc.addPage();
            doc.y = 40;
        }
        doc.fontSize(11).font('Helvetica-Bold').fillColor('#111827').text('Customer Orders & Transaction Details', 40, doc.y);
        doc.moveDown(0.5);
        const custTableTop = doc.y;
        const cCol = { order: 40, customer: 120, items: 250, amount: 440, status: 505 };
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#374151');
        doc.text('Order #', cCol.order, custTableTop);
        doc.text('Customer & Phone', cCol.customer, custTableTop);
        doc.text('Items Ordered', cCol.items, custTableTop);
        doc.text('Amount', cCol.amount, custTableTop);
        doc.text('Status', cCol.status, custTableTop);
        doc.moveTo(40, custTableTop + 14).lineTo(555, custTableTop + 14).strokeColor('#d1d5db').stroke();
        let cy = custTableTop + 18;
        doc.font('Helvetica').fontSize(8).fillColor('#1f2937');
        const custOrders = report.customerOrders || [];
        if (custOrders.length === 0) {
            doc.text('No customer orders found for this period.', cCol.order, cy);
            cy += 18;
        }
        else {
            for (const ord of custOrders) {
                if (cy > 720) {
                    doc.addPage();
                    cy = 40;
                    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#374151');
                    doc.text('Order #', cCol.order, cy);
                    doc.text('Customer & Phone', cCol.customer, cy);
                    doc.text('Items Ordered', cCol.items, cy);
                    doc.text('Amount', cCol.amount, cy);
                    doc.text('Status', cCol.status, cy);
                    doc.moveTo(40, cy + 12).lineTo(555, cy + 12).strokeColor('#d1d5db').stroke();
                    cy += 16;
                    doc.font('Helvetica').fontSize(8).fillColor('#1f2937');
                }
                doc.text(ord.orderNumber, cCol.order, cy, { width: 75 });
                const custInfo = `${ord.customerName}\n${ord.customerPhone !== 'N/A' ? ord.customerPhone : ord.customerEmail}`;
                doc.text(custInfo, cCol.customer, cy, { width: 120 });
                doc.text(ord.itemsSummary, cCol.items, cy, { width: 180 });
                doc.text(`Rs. ${ord.total}\n(${ord.paymentMethod})`, cCol.amount, cy, { width: 60 });
                doc.text(ord.status.toUpperCase(), cCol.status, cy, { width: 50 });
                cy += 24;
            }
        }
        doc.moveTo(40, cy + 2).lineTo(555, cy + 2).strokeColor('#e5e7eb').stroke();
        cy += 16;
        // Breakdown tables: Payment Methods & Order Statuses
        if (cy > 680) {
            doc.addPage();
            cy = 40;
        }
        doc.y = cy;
        const breakdownTop = doc.y;
        // Payment Methods
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text('Payment Methods Summary', 40, breakdownTop);
        let pY = breakdownTop + 16;
        doc.font('Helvetica').fontSize(9).fillColor('#374151');
        const paymentEntries = Object.entries(report.paymentMethods);
        if (paymentEntries.length === 0) {
            doc.text('None', 40, pY);
        }
        else {
            for (const [method, count] of paymentEntries) {
                doc.text(`• ${method.toUpperCase()}: ${count} order(s)`, 40, pY);
                pY += 14;
            }
        }
        // Order Statuses
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text('Order Status Summary', 300, breakdownTop);
        let sY = breakdownTop + 16;
        doc.font('Helvetica').fontSize(9).fillColor('#374151');
        const statusEntries = Object.entries(report.orderStatuses);
        if (statusEntries.length === 0) {
            doc.text('None', 300, sY);
        }
        else {
            for (const [st, count] of statusEntries) {
                doc.text(`• ${st.toUpperCase()}: ${count} order(s)`, 300, sY);
                sY += 14;
            }
        }
        doc.fillColor('#9ca3af').fontSize(8).text('EcoCrisp Agromart · Official Sales & Revenue Report', 40, doc.page.height - 30);
    });
}
// ── Excel exports ───────────────────────────────────────────────────────
function excelBuffer(sheets) {
    const wb = XLSX.utils.book_new();
    for (const s of sheets) {
        const ws = XLSX.utils.json_to_sheet(s.rows);
        XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
    }
    return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}
export async function generateProductsExcel() {
    const products = await Product.find().populate('category', 'name');
    const rows = products.map((p) => ({
        Name: p.name, Category: p.category?.name ?? '', Manufacturer: p.manufacturer,
        'Pack Size': p.packSize, Price: p.price, MRP: p.mrp, Stock: p.stock,
        Published: p.isPublished ? 'Yes' : 'No', Featured: p.isFeatured ? 'Yes' : 'No',
        'Suitable Crops': p.suitableCrops.join(', '), Slug: p.slug,
    }));
    return excelBuffer([{ name: 'Products', rows }]);
}
export async function generateInventoryExcel() {
    const products = await Product.find().sort({ stock: 1 });
    const rows = products.map((p) => ({
        Name: p.name, Stock: p.stock, 'Low Stock Alert': p.lowStockAlert,
        Status: p.stock === 0 ? 'Out of stock' : p.stock < p.lowStockAlert ? 'Low stock' : 'OK',
        Price: p.price, 'Stock Value': p.stock * p.price,
    }));
    return excelBuffer([{ name: 'Inventory', rows }]);
}
export async function generateCustomersExcel() {
    const customers = await User.find({ role: 'customer' });
    const orders = await Order.find({ paymentStatus: 'paid' });
    const spendByUser = new Map();
    for (const o of orders) {
        const key = String(o.user);
        const entry = spendByUser.get(key) ?? { count: 0, total: 0 };
        entry.count += 1;
        entry.total += o.total;
        spendByUser.set(key, entry);
    }
    const rows = customers.map((c) => {
        const stat = spendByUser.get(String(c._id)) ?? { count: 0, total: 0 };
        return { Name: c.name, Email: c.email, Phone: c.phone, Orders: stat.count, 'Total Spent': stat.total };
    }).sort((a, b) => b['Total Spent'] - a['Total Spent']);
    return excelBuffer([{ name: 'Customers', rows }]);
}
