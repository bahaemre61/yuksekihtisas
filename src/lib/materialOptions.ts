/**
 * Malzeme talebi formundaki cins ve birim seçeneklerinin TEK kaynağı.
 * Web formu bu sabitleri doğrudan kullanır; mobil uygulama GET /api/material-requests/options ile okur.
 * "Diğer" seçilirse kullanıcının yazdığı serbest metin gönderilir.
 */
export const MATERIAL_TYPES = [
  'Kırtasiye',
  'Teknoloji / Donanım',
  'Sarf Malzemesi',
  'Temizlik',
  'Demirbaş',
  'Ofis Malzemesi',
  'Diğer',
] as const;

export const MATERIAL_UNITS = ['Adet', 'Paket', 'Kutu', 'Koli', 'Top', 'Metre', 'Litre', 'Kg', 'Diğer'] as const;
