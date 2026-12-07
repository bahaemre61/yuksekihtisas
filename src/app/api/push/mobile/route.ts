import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import User from '@/src/lib/models/User';
import { isValidExpoToken } from '@/src/lib/expoPush';

const MAX_TOKENS_PER_USER = 10;

/** Mobil cihazın Expo push token'ını giriş yapmış kullanıcıya kaydeder. */
export async function POST(req: NextRequest) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });

  let body: { expoPushToken?: unknown; platform?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ msg: 'Geçersiz istek.' }, { status: 400 });
  }
  const { expoPushToken, platform } = body;
  if (!isValidExpoToken(expoPushToken) || (platform !== 'ios' && platform !== 'android')) {
    return NextResponse.json({ msg: 'expoPushToken ve platform (ios | android) gerekli.' }, { status: 400 });
  }

  await connectToDatabase();

  // Aynı cihazda başka hesap açıldıysa token önceki sahibinden alınır (yanlış kişiye bildirim gitmesin)
  await User.updateMany({ _id: { $ne: user.id }, 'expoPushTokens.token': expoPushToken }, { $pull: { expoPushTokens: { token: expoPushToken } } });
  // Bu kullanıcıda varsa önce çıkar, sonra güncel haliyle ekle (en yeniler sonda, en çok 10)
  await User.updateOne({ _id: user.id }, { $pull: { expoPushTokens: { token: expoPushToken } } });
  await User.updateOne(
    { _id: user.id },
    { $push: { expoPushTokens: { $each: [{ token: expoPushToken, platform, updatedAt: new Date() }], $slice: -MAX_TOKENS_PER_USER } } }
  );

  return NextResponse.json({ success: true });
}

/** Çıkış yaparken cihazın token'ını siler. Gövde: { expoPushToken } */
export async function DELETE(req: NextRequest) {
  const { user, error } = getAuthenticatedUser(req);
  if (error || !user) return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });

  let token: unknown;
  try {
    token = (await req.json()).expoPushToken;
  } catch {
    token = undefined;
  }
  if (!isValidExpoToken(token)) return NextResponse.json({ msg: 'expoPushToken gerekli.' }, { status: 400 });

  await connectToDatabase();
  await User.updateOne({ _id: user.id }, { $pull: { expoPushTokens: { token } } });
  return NextResponse.json({ success: true });
}
