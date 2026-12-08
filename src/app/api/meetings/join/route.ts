import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import connectToDatabase from "@/src/lib/db";
import Meeting from "@/src/lib/models/MeetingSchema";
import { MeetingStatus } from "@/src/lib/models/MeetingSchema";
import { getAuthenticatedUser } from "@/src/lib/auth";
import { createRateLimiter, getClientIp } from "@/src/lib/rateLimit";

// 6 haneli kod tahmin edilebilir: hatalı denemeler IP ve kullanıcı başına dakikada 10 ile sınırlı
const codeLimiter = createRateLimiter(10, 60 * 1000);

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { qrSecret, joinCode, guestName } = body;

        const { user } = getAuthenticatedUser(request);

        if (!user && !guestName) {
            return NextResponse.json({
                msg: 'Lütfen giriş yapın veya misafir olarak katılmak için adınızı belirtin.',
                requireGuestName: true
            }, { status: 401 });
        }

        const hasCode = joinCode !== undefined && joinCode !== null && joinCode !== '';
        if (!qrSecret && !hasCode) {
            return NextResponse.json({ msg: 'QR kod veya katılım kodu eksik.' }, { status: 400 });
        }

        const limitKeys = hasCode
            ? [`join-ip:${getClientIp(request)}`, ...(user ? [`join-user:${user.id}`] : [])]
            : [];
        if (hasCode) {
            const wait = Math.max(...limitKeys.map((k) => codeLimiter.blockedFor(k)));
            if (wait > 0) {
                return NextResponse.json(
                    { msg: `Çok fazla hatalı deneme. ${wait} sn sonra tekrar deneyin.` },
                    { status: 429, headers: { 'Retry-After': String(wait) } }
                );
            }
        }

        await connectToDatabase();

        let meeting;
        if (hasCode) {
            const code = String(joinCode).trim();
            if (!/^\d{6}$/.test(code)) {
                limitKeys.forEach((k) => codeLimiter.hit(k));
                return NextResponse.json({ msg: 'Katılım kodu 6 haneli rakam olmalıdır.' }, { status: 400 });
            }
            meeting = await Meeting.findOne({ joinCode: code, status: MeetingStatus.OPEN });
            if (!meeting) {
                limitKeys.forEach((k) => codeLimiter.hit(k));
                return NextResponse.json({ msg: 'Geçersiz katılım kodu.' }, { status: 404 });
            }
        } else {
            meeting = await Meeting.findOne({ qrSecret });
            if (!meeting) {
                return NextResponse.json({ msg: 'Geçersiz QR kodu.' }, { status: 404 });
            }
        }

        if(meeting.status !== MeetingStatus.OPEN){
            return NextResponse.json({ msg: 'Bu toplantıya katılım şu anda kapalı.' }, { status: 400 });
        }

        if (user) {
            const isAlreadyAttendee = meeting.attendees.some((attendee: any) =>
                !attendee.isGuest && attendee.user && attendee.user.toString() === user.id
            );

            if(isAlreadyAttendee){
                return NextResponse.json({ success: true, alreadyJoined: true, msg: 'Zaten bu toplantıya katıldınız.', meetingTitle: meeting.title }, { status: 200 });
            }
            meeting.attendees.push({ user: user.id, isGuest: false, checkInTime: new Date() });
        } else {
            // Guest join logic
            meeting.attendees.push({ guestName, isGuest: true, checkInTime: new Date() });
        }

        await meeting.save();

        return NextResponse.json({ success: true, alreadyJoined: false, msg: 'Toplantıya başarıyla katıldınız.', meetingTitle: meeting.title }, { status: 200 });
    }catch(error){
        console.error("Toplantıya katılırken hata oluştu:", error);
        return NextResponse.json({ msg: 'Toplantıya katılma sırasında bir hata oluştu.' }, { status: 500 });
    }
}
