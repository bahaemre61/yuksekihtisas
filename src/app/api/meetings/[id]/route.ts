import { NextResponse } from "next/server";
import { NextRequest } from "next/server";
import connectToDatabase from "@/src/lib/db";
import Meeting from "@/src/lib/models/MeetingSchema";
import { MeetingStatus, IMeetingDecision } from "@/src/lib/models/MeetingSchema";
import { getAuthenticatedUser } from "@/src/lib/auth";
import User, { UserRole } from "@/src/lib/models/User";
import Task, { TaskPriority, TaskStatus } from "@/src/lib/models/Task";
import mongoose from "mongoose";
import path from "path";
import { unlink } from "fs/promises";
import { MEETING_UPLOAD_DIR } from "@/src/lib/meetingFiles";


export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {

    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;
    try {
        // 1. params'ı await ile çözüyoruz (Next.js 15 kuralı)
        const resolvedParams = await params;
        const meetingId = resolvedParams.id;

        const { minutes, closeMeeting, decisions } = await request.json();

        await connectToDatabase();

        const meeting = await Meeting.findById(meetingId);

        if (!meeting) {
            return NextResponse.json({ msg: 'Toplantı bulunamadı.' }, { status: 404 });
        }

        if (meeting.organizer.toString() !== user.id) {
            return NextResponse.json({ msg: 'Bu toplantıyı kapatma yetkiniz yok.' }, { status: 403 });
        }

        // Kararlar: doğrula, görevi olmayanlar için sunucu görev açar
        if (decisions !== undefined) {
            if (!Array.isArray(decisions) || decisions.length > 100) {
                return NextResponse.json({ msg: 'Kararlar geçersiz (en fazla 100 madde).' }, { status: 400 });
            }

            const knownTaskIds = new Set(
                (meeting.decisions || []).map((d: IMeetingDecision) => d.taskId && String(d.taskId)).filter(Boolean)
            );

            const cleaned: Array<{ text: string; assignee: string; dueDate?: Date; taskId?: string }> = [];
            for (const raw of decisions) {
                const text = String(raw?.text ?? '').trim();
                if (!text) continue;
                if (text.length > 1000) {
                    return NextResponse.json({ msg: 'Karar metni çok uzun (en fazla 1000 karakter).' }, { status: 400 });
                }
                const assignee = raw?.assignee ? String(raw.assignee) : user.id;
                if (!mongoose.Types.ObjectId.isValid(assignee)) {
                    return NextResponse.json({ msg: 'Geçersiz karar sorumlusu.' }, { status: 400 });
                }
                let dueDate: Date | undefined;
                if (raw?.dueDate) {
                    dueDate = new Date(raw.dueDate);
                    if (isNaN(dueDate.getTime())) {
                        return NextResponse.json({ msg: 'Geçersiz karar bitiş tarihi.' }, { status: 400 });
                    }
                }
                // İstemciden gelen taskId yalnızca bu toplantının mevcut kararlarına aitse korunur
                const taskId = raw?.taskId && knownTaskIds.has(String(raw.taskId)) ? String(raw.taskId) : undefined;
                cleaned.push({ text, assignee, dueDate, taskId });
            }

            const assigneeIds = Array.from(new Set(cleaned.map((d) => d.assignee)));
            const activeUsers = await User.find({ _id: { $in: assigneeIds }, isActive: { $ne: false } }).select('_id').lean();
            const activeSet = new Set(activeUsers.map((u) => String(u._id)));
            if (assigneeIds.some((a) => !activeSet.has(a))) {
                return NextResponse.json({ msg: 'Karar sorumlusu bulunamadı veya aktif değil.' }, { status: 400 });
            }

            for (const d of cleaned) {
                if (d.taskId) continue;
                // Görev panosu salt okunur olsa da toplantı kararı görevi sunucu tarafından açılır
                const task = await Task.create({
                    title: d.text.slice(0, 200),
                    description: `Toplantı kararı: ${meeting.title}${d.text.length > 200 ? `\n\n${d.text}`.slice(0, 1800) : ''}`,
                    priority: TaskPriority.MEDIUM,
                    status: TaskStatus.TODO,
                    dueDate: d.dueDate ?? null,
                    createdBy: user.id,
                    assignee: d.assignee,
                });
                d.taskId = String(task._id);
            }

            meeting.set('decisions', cleaned);
        }

        if (minutes !== undefined) {
            meeting.minutes = minutes;
        }
        if (closeMeeting && meeting.status !== MeetingStatus.CLOSED) {
            meeting.status = MeetingStatus.CLOSED;
            meeting.closedAt = new Date();
        }

        await meeting.save();

        return NextResponse.json({
            success: true,
            msg: closeMeeting ? 'Tutanak kaydedildi ve toplantı kapatıldı.' : 'Tutanak taslağı kaydedildi.',
            decisions: meeting.decisions,
            closedAt: meeting.closedAt ?? null
        });

    } catch (error: any) {
        console.error("Minutes Update Error:", error);
        return NextResponse.json({ msg: 'Sunucu hatası oluştu.' }, { status: 500 });
    }
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {

    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;

    try {
        const { id } = await params;
        await connectToDatabase();

        const meeting = await Meeting.findById(id).select('-attachments.storedName').populate('organizer', 'name email role').populate('attendees.user', 'name email role');

        if (!meeting) {
            return NextResponse.json({ msg: 'Toplantı bulunamadı.' }, { status: 404 });
        }

        // qrSecret ve joinCode yalnızca düzenleyene döner
        const out = meeting.toObject();
        const organizerId = String(meeting.organizer?._id ?? meeting.organizer);
        if (organizerId !== String(user.id)) {
            delete out.qrSecret;
            delete out.joinCode;
        }

        return NextResponse.json({ success: true, meeting: out }, { status: 200 });
    } catch (error: any) {
        console.error("Meeting Fetch Error:", error);
        return NextResponse.json({ msg: 'Sunucu hatası oluştu.' }, { status: 500 });
    }

}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {

    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;

    try {
        const { id } = await params;
        await connectToDatabase();

        const meeting = await Meeting.findById(id);

        if (!meeting) {
            return NextResponse.json({ msg: 'Toplantı bulunamadı.' }, { status: 404 });
        }

        const isOwner = meeting.organizer.toString() === user.id;
        const isAdmin = user.role == UserRole.ADMIN;

        if (!isOwner && !isAdmin) {
            return NextResponse.json({ msg: 'Bu toplantıyı silme yetkiniz yok.' }, { status: 403 });
        }

        await Meeting.findByIdAndDelete(id);

        // Toplantıya ait ek dosyaları diskten de temizle (hata işlemi bozmaz)
        await Promise.all((meeting.attachments || []).map((a: { storedName: string }) =>
            unlink(path.join(MEETING_UPLOAD_DIR, path.basename(a.storedName))).catch(() => undefined)
        ));

        return NextResponse.json({ success: true, msg: 'Toplantı başarıyla silindi.' }, { status: 200 });
    } catch (error: any) {
        console.error("Meeting Delete Error:", error);
        return NextResponse.json({ msg: 'Sunucu hatası oluştu.' }, { status: 500 });
    }

}