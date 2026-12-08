import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import connectToDatabase from "@/src/lib/db";
import Meeting from "@/src/lib/models/MeetingSchema";
import { MeetingStatus, MEETING_FORMATS } from "@/src/lib/models/MeetingSchema";
import { getAuthenticatedUser } from "@/src/lib/auth";
import crypto from "crypto";

export async function POST(request: NextRequest) {
    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;

    try {
        const {
            title,
            description,
            location,
            date,
            format,
            agenda
        } = await request.json();

        if (format !== undefined && format !== null && !(MEETING_FORMATS as readonly string[]).includes(format)) {
            return NextResponse.json(
                { msg: "Geçersiz toplantı biçimi (inperson, online veya hybrid olmalı)." },
                { status: 400 }
            );
        }
        if (agenda !== undefined && agenda !== null && (typeof agenda !== 'string' || agenda.length > 5000)) {
            return NextResponse.json({ msg: 'Gündem geçersiz veya çok uzun.' }, { status: 400 });
        }

        if (!title || !location || !date) {
            return NextResponse.json(
                { msg: 'Lütfen tüm zorunlu alanları (Başlık, Konum, Tarih) doldurun.' },
                { status: 400 }
            );
        }

        if (new Date(date) < new Date()) {
            return NextResponse.json(
                { msg: 'Toplantı tarihi geçmiş bir zaman olamaz.' },
                { status: 400 }
            );
        }

        await connectToDatabase();

        const qrSecret = crypto.randomUUID();

        // 6 haneli katılım kodu: açık toplantılar arasında tekil
        let joinCode = '';
        for (let i = 0; i < 20; i++) {
            const candidate = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
            const exists = await Meeting.exists({ joinCode: candidate, status: MeetingStatus.OPEN });
            if (!exists) {
                joinCode = candidate;
                break;
            }
        }
        if (!joinCode) {
            return NextResponse.json({ msg: 'Katılım kodu üretilemedi, lütfen tekrar deneyin.' }, { status: 503 });
        }

        const newMeeting = new Meeting({
            title,
            description,
            location,
            date,
            organizer: user.id,
            qrSecret,
            joinCode,
            format: format || 'inperson',
            agenda: agenda || '',
            status: MeetingStatus.OPEN,
            attendees: [],
            isApproved: false
        });

        const savedMeeting = await newMeeting.save();

        return NextResponse.json(savedMeeting, { status: 201 });

    } catch (error: any) {
        console.error("Meeting Create Error:", error);
        return NextResponse.json(
            { msg: 'Sunucu Hatası', error: error.message },
            { status: 500 }
        );
    }
}