import mongoose, { Schema, Document } from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────
// Singleton document (one row) holding company contact info shown on the
// customer site's footer/contact page. Previously AdminContact.tsx only
// had a client-side form with a "TODO: persist to a Settings collection"
// — this is that collection.
// ─────────────────────────────────────────────────────────────────────────

export interface ISettings extends Document {
  cod_enabled: boolean;
  email_notifications: boolean;
  whatsapp_notifications: boolean;
  free_delivery_above: number;
  delivery_charge: number;
  store_name: string;
  gst_number: string;
  fssai_license: string;
  business_category: string;
  phone: string;
  email: string;
  whatsapp: string;
  hours: string;
  hoursTa: string;
  address: string;
  addressTa: string;
  facebook: string;
  twitter: string;
  instagram: string;
  updatedAt: Date;
}

const settingsSchema = new Schema<ISettings>({
  cod_enabled: { type: Boolean, default: true },
  email_notifications: { type: Boolean, default: true },
  whatsapp_notifications: { type: Boolean, default: true },
  free_delivery_above: { type: Number, default: 2000 },
  delivery_charge: { type: Number, default: 0 },
  store_name: { type: String, default: 'EcoCrisp Agromart' },
  gst_number: { type: String, default: '' },
  fssai_license: { type: String, default: '' },
  business_category: { type: String, default: 'Agricultural Fertilizers' },
  phone: { type: String, default: '+91 99424 98866' },
  email: { type: String, default: 'ecocrisp555@gmail.com' },
  whatsapp: { type: String, default: '+91 99424 98866' },
  hours: { type: String, default: 'Monday – Saturday, 8:00 AM – 6:00 PM IST' },
  hoursTa: { type: String, default: 'திங்கள் – சனி, காலை 8:00 – மாலை 6:00' },
  address: { type: String, default: 'Velan Traders, Flat No. 38B1, Tiruppur Road, Kangayam – 638701, Tamil Nadu' },
  addressTa: { type: String, default: 'வேலன் டிரேடர்ஸ், Flat No. 38B1, திருப்பூர் ரோடு, கங்கயம் – 638701' },
  facebook: { type: String, default: 'https://facebook.com/ecocrisp' },
  twitter: { type: String, default: 'https://twitter.com/ecocrisp' },
  instagram: { type: String, default: 'https://instagram.com/ecocrisp' },
}, { timestamps: true });

export const Settings = mongoose.model<ISettings>('Settings', settingsSchema);

export async function getSettings() {
  let doc = await Settings.findOne();
  if (!doc) {
    doc = await Settings.create({});
  }
  return doc;
}

export default Settings;
