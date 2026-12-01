import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Order } from '../types';
import { formatPrice, formatDate } from './index';

// Seller details for the invoice header. Kept here (not in constants/index.ts)
// since it's invoice-specific, not general app copy — update GSTIN once
// registered.
const SELLER = {
  name: 'Velan Traders',
  address: 'Kangayam, Tiruppur District, Tamil Nadu, India',
  gstin: 'GSTIN: Applied For',
};

export function generateInvoicePdf(order: Order): void {
  if (order.status === 'cancelled') {
    throw new Error('Tax invoice is not available for cancelled orders.');
  }

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 50;

  const orderNumber = order.order_number || (order as any).orderNumber || order.id || 'ORDER';
  const orderDate = order.placed_at || (order as any).createdAt || order.created_at || new Date().toISOString();

  // Header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(22, 101, 52); // green-800
  doc.text('VELAN TRADERS', 40, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  y += 16;
  doc.text(SELLER.address, 40, y);
  y += 12;
  doc.text(SELLER.gstin, 40, y);

  const rawStatus = (order.status || (order as any).orderStatus || 'placed').replace(/_/g, ' ').toUpperCase();
  const trackingId = order.tracking_id || (order as any).trackingId;
  const estimatedDelivery = order.estimated_delivery || (order as any).estimatedDelivery;

  doc.setFontSize(16);
  doc.setTextColor(20, 20, 20);
  doc.text('TAX INVOICE', pageWidth - 40, 50, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(`Invoice #: ${orderNumber}`, pageWidth - 40, 66, { align: 'right' });
  doc.text(`Date: ${orderDate ? formatDate(orderDate) : ''}`, pageWidth - 40, 78, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(22, 101, 52); // green-800
  doc.text(`Delivery Status: ${rawStatus}`, pageWidth - 40, 90, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(90, 90, 90);

  y += 38;
  doc.setDrawColor(220, 220, 220);
  doc.line(40, y, pageWidth - 40, y);
  y += 24;

  // Bill to / delivery / payment
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(20, 20, 20);
  doc.text('Billed & Delivered To', 40, y);
  doc.text('Order & Payment Details', pageWidth / 2 + 10, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(60, 60, 60);

  const deliveryName = order.delivery_name || (order as any).deliveryName || 'Customer';
  const deliveryAddress = order.delivery_address || (order as any).deliveryAddress || '';
  const deliveryVillage = order.delivery_village || (order as any).deliveryVillage || '';
  const deliveryDistrict = order.delivery_district || (order as any).deliveryDistrict || '';
  const deliveryState = order.delivery_state || (order as any).deliveryState || '';
  const deliveryPincode = order.delivery_pincode || (order as any).deliveryPincode || '';
  const deliveryPhone = order.delivery_phone || (order as any).deliveryPhone || '';

  const paymentMethod = (order.payment_method || (order as any).paymentMethod || 'cod').replace(/_/g, ' ').toUpperCase();
  const paymentStatus = (order.payment_status || (order as any).paymentStatus || 'pending').toUpperCase();
  const razorpayPaymentId = order.razorpay_payment_id || (order as any).razorpayPaymentId;
  const paidAt = order.paid_at || (order as any).paidAt;

  const billLines = [
    deliveryName,
    deliveryAddress,
    `${deliveryVillage ? deliveryVillage + ', ' : ''}${deliveryDistrict}`,
    `${deliveryState} - ${deliveryPincode}`,
    `Phone: ${deliveryPhone}`,
  ].filter(Boolean);

  const payLines = [
    `Delivery Status: ${rawStatus}`,
    trackingId ? `Tracking ID: ${trackingId}` : '',
    `Payment Method: ${paymentMethod}`,
    `Payment Status: ${paymentStatus}`,
    razorpayPaymentId ? `Transaction ID: ${razorpayPaymentId}` : 'Transaction ID: —',
    paidAt ? `Paid On: ${formatDate(paidAt)}` : '',
    estimatedDelivery ? `Est. Delivery: ${formatDate(estimatedDelivery)}` : '',
  ].filter(Boolean);

  billLines.forEach((line, i) => doc.text(line, 40, y + i * 13));
  payLines.forEach((line, i) => doc.text(line, pageWidth / 2 + 10, y + i * 13));
  y += Math.max(billLines.length, payLines.length) * 13 + 20;

  // Items table
  const items = order.items ?? (order as any).order_items ?? [];
  autoTable(doc, {
    startY: y,
    head: [['#', 'Product', 'Pack Size', 'Qty', 'Unit Price', 'Amount']],
    body: items.map((item: any, i: number) => {
      const name = item.product_name || item.productName || item.name || 'Agro Product';
      const pack = item.pack_size || item.packSize || '—';
      const qty = item.quantity || 1;
      const unit = Number(item.unit_price || item.unitPrice || 0);
      const totalItem = Number(item.total_price || item.totalPrice || unit * qty);
      return [
        String(i + 1),
        name,
        pack,
        String(qty),
        formatPrice(unit),
        formatPrice(totalItem),
      ];
    }),
    headStyles: { fillColor: [22, 101, 52], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [40, 40, 40] },
    margin: { left: 40, right: 40 },
  });

  // @ts-expect-error — jspdf-autotable augments the doc instance at runtime
  y = doc.lastAutoTable.finalY + 24;

  // Totals
  const subtotal = Number(order.subtotal || (order as any).subTotal || 0);
  const discount = Number(order.discount || 0);
  const deliveryCharge = Number(order.delivery_charge ?? (order as any).deliveryCharge ?? 0);
  const total = Number(order.total || (order as any).grandTotal || (subtotal + deliveryCharge - discount));

  const totalsX = pageWidth - 220;
  const rows: [string, string][] = [
    ['Subtotal', formatPrice(subtotal)],
    ...(discount > 0 ? [['Discount', `- ${formatPrice(discount)}`] as [string, string]] : []),
    ['Delivery Charge', deliveryCharge === 0 ? 'FREE' : formatPrice(deliveryCharge)],
  ];
  doc.setFontSize(9);
  doc.setTextColor(60, 60, 60);
  rows.forEach(([label, value], i) => {
    doc.text(label, totalsX, y + i * 14);
    doc.text(value, pageWidth - 40, y + i * 14, { align: 'right' });
  });
  y += rows.length * 14 + 6;
  doc.setDrawColor(200, 200, 200);
  doc.line(totalsX, y, pageWidth - 40, y);
  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(22, 101, 52);
  doc.text('Total (Incl. of applicable taxes)', totalsX, y);
  doc.text(formatPrice(total), pageWidth - 40, y, { align: 'right' });

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text('This is a computer-generated invoice and does not require a signature.', 40, pageHeight - 40);
  doc.text('Velan Traders · EcoCrisp Agromart, Kangayam', 40, pageHeight - 28);

  doc.save(`Invoice-${orderNumber}.pdf`);
}
