import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/src/lib/auth';
import { MATERIAL_TYPES, MATERIAL_UNITS } from '@/src/lib/materialOptions';

/**
 * Malzeme talebi formu için cins ve birim seçenekleri (web ve mobil için tek kaynak).
 * Giriş yapmış herhangi bir kullanıcı okuyabilir.
 */
export async function GET(req: NextRequest) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) {
    return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });
  }
  return NextResponse.json({ types: MATERIAL_TYPES, units: MATERIAL_UNITS });
}
