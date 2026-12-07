import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import User from '@/src/lib/models/User';

const KEYS = ['requests', 'approvals', 'meetings'] as const;

const toPrefs = (p?: Partial<Record<(typeof KEYS)[number], boolean>>) => ({
  requests: p?.requests !== false,
  approvals: p?.approvals !== false,
  meetings: p?.meetings !== false,
});

export async function GET(req: NextRequest) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });

  await connectToDatabase();
  const u = await User.findById(user.id).select('notificationPreferences').lean();
  return NextResponse.json(toPrefs((u as { notificationPreferences?: Record<string, boolean> } | null)?.notificationPreferences));
}

/** Kısmi güncelleme: { requests?, approvals?, meetings? } (boolean). Güncel tercihleri döndürür. */
export async function PUT(req: NextRequest) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ msg: 'Geçersiz istek.' }, { status: 400 });
  }

  const $set: Record<string, boolean> = {};
  for (const k of KEYS) {
    if (body[k] === undefined) continue;
    if (typeof body[k] !== 'boolean') return NextResponse.json({ msg: `${k} true/false olmalıdır.` }, { status: 400 });
    $set[`notificationPreferences.${k}`] = body[k] as boolean;
  }
  if (Object.keys($set).length === 0) return NextResponse.json({ msg: 'Güncellenecek alan yok.' }, { status: 400 });

  await connectToDatabase();
  const u = await User.findByIdAndUpdate(user.id, { $set }, { new: true }).select('notificationPreferences').lean();
  return NextResponse.json(toPrefs((u as { notificationPreferences?: Record<string, boolean> } | null)?.notificationPreferences));
}
