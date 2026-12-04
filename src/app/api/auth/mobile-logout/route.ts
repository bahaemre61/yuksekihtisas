import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { revokeRefreshFamily } from '@/src/lib/mobileAuth';

/**
 * Mobil çıkış: cihazın yenileme token'ını (ve zincirini) iptal eder.
 * Gövde: { "refreshToken": "..." }. Token geçersiz olsa bile 200 döner.
 */
export async function POST(request: NextRequest) {
  try {
    const { refreshToken } = await request.json();
    if (typeof refreshToken === 'string' && refreshToken.length >= 20 && refreshToken.length <= 200) {
      await connectToDatabase();
      await revokeRefreshFamily(refreshToken);
    }
  } catch {
    /* çıkış her durumda başarılı sayılır */
  }
  return NextResponse.json({ success: true, msg: 'Çıkış yapıldı' });
}
