import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import { unlink } from 'fs/promises';
import mongoose from 'mongoose';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import EvidenceSession from '@/src/lib/models/EvidenceSession';
import Evidence from '@/src/lib/models/Evidence';
import DocumentRequest from '@/src/lib/models/DocumentRequest';
import User, { UserRole } from '@/src/lib/models/User';

// Veri oturumunu siler (sadece admin). Oturuma bağlı kanıtlar, dosyaları ve talep formları da silinir.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, error } = getAuthenticatedUser(req);
    if (error || !user) {
      return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ msg: 'Geçersiz oturum kimliği.' }, { status: 400 });
    }

    await connectToDatabase();

    const dbUser = await User.findById(user.id);
    const role = dbUser?.role || user.role;
    if (role !== UserRole.ADMIN) {
      return NextResponse.json({ msg: 'Oturum silmek için Admin yetkisi gereklidir.' }, { status: 403 });
    }

    const session = await EvidenceSession.findById(id);
    if (!session) {
      return NextResponse.json({ msg: 'Oturum bulunamadı.' }, { status: 404 });
    }

    // Kanıt dosyalarını diskten sil (hata olursa kayıt silmeyi engellemez)
    const evidences = await Evidence.find({ sessionId: id }).select('fileUrl');
    const uploadDir = path.join(process.cwd(), 'uploads');
    await Promise.all(
      evidences.map(async (ev) => {
        const name = path.basename(String(ev.fileUrl || ''));
        if (!name) return;
        try {
          await unlink(path.join(uploadDir, name));
        } catch {
          /* dosya zaten yok */
        }
      })
    );

    await Evidence.deleteMany({ sessionId: id });
    await DocumentRequest.deleteMany({ sessionId: id });
    await session.deleteOne();

    return NextResponse.json({ msg: 'Oturum ve bağlı kayıtlar silindi.' });
  } catch (err: unknown) {
    console.error('Session DELETE Error:', err);
    return NextResponse.json({ msg: 'Oturum silinemedi' }, { status: 500 });
  }
}
