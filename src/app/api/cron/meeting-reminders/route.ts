import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import connectToDatabase from '@/src/lib/db';
import Meeting, { MeetingStatus } from '@/src/lib/models/MeetingSchema';
import { notifyUsersMobile } from '@/src/lib/expoPush';

const REMINDER_MINUTES = 15;

function hasValidCronSecret(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  const provided = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${expected}`);
  return provided.length === want.length && timingSafeEqual(provided, want);
}

/**
 * Toplantı hatırlatması: başlamasına en çok 15 dk kalan toplantıların düzenleyenine mobil push gönderir.
 * Sunucu cron'u her dakika "Authorization: Bearer <CRON_SECRET>" ile çağırmalıdır.
 * Her toplantı için yalnız bir kez gönderilir (reminderSentAt, atomik işaretlenir).
 */
async function handle(req: NextRequest) {
  if (!hasValidCronSecret(req)) {
    return NextResponse.json({ success: false, error: 'Yetkisiz' }, { status: 401 });
  }
  await connectToDatabase();

  const now = new Date();
  const until = new Date(now.getTime() + REMINDER_MINUTES * 60 * 1000);
  let sent = 0;

  const due = await Meeting.find({
    status: MeetingStatus.OPEN,
    reminderSentAt: { $exists: false },
    date: { $gt: now, $lte: until },
  })
    .select('_id')
    .limit(200)
    .lean();

  for (const { _id } of due as { _id: unknown }[]) {
    // Aynı toplantı iki kez işlenmesin (birden fazla cron çağrısı)
    const m = await Meeting.findOneAndUpdate(
      { _id, reminderSentAt: { $exists: false } },
      { $set: { reminderSentAt: new Date() } },
      { new: true }
    ).lean();
    if (!m) continue;
    const meeting = m as unknown as { _id: { toString(): string }; title: string; location: string; date: Date; organizer: unknown };

    const mins = Math.max(1, Math.round((new Date(meeting.date).getTime() - Date.now()) / 60000));
    await notifyUsersMobile([String(meeting.organizer)], 'meetings', {
      title: 'Toplantı hatırlatması',
      body: `"${meeting.title}" toplantısı yaklaşık ${mins} dk sonra başlıyor (${meeting.location}).`.slice(0, 180),
      data: { screen: 'portalMeeting', id: meeting._id.toString() },
    });
    sent++;
  }

  return NextResponse.json({ success: true, sent });
}

export const GET = handle;
export const POST = handle;
