import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import MaterialRequest from '@/src/lib/models/MaterialRequest';
import User from '@/src/lib/models/User';

/**
 * Giriş yapan kullanıcının KENDİ malzeme talepleri (rolden bağımsız; mobil "Taleplerim").
 * Her kayıtta iş kodu (`jobCode` = batchId) ve inceleyen kişinin adı (`reviewerName`) bulunur.
 * Sayfalama: ?limit (varsayılan 100, en çok 500) ve ?page (1'den başlar).
 */
export async function GET(req: NextRequest) {
  try {
    const { user, error } = getAuthenticatedUser(req);
    if (error || !user) {
      return error || NextResponse.json({ msg: 'Yetkisiz erişim' }, { status: 401 });
    }

    await connectToDatabase();

    const sp = new URL(req.url).searchParams;
    const limit = Math.min(Math.max(parseInt(sp.get('limit') || '', 10) || 100, 1), 500);
    const page = Math.max(parseInt(sp.get('page') || '', 10) || 1, 1);

    const [items, total] = await Promise.all([
      MaterialRequest.find({ requester: user.id })
        .populate({ path: 'supervisorReviewer', select: 'name', model: User })
        .populate({ path: 'maliIslerReviewer', select: 'name', model: User })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      MaterialRequest.countDocuments({ requester: user.id }),
    ]);

    const data = items.map((r: any) => {
      // En son inceleyen: mali işler (2. aşama) varsa o, yoksa amir/süpervizör (1. aşama)
      const reviewer = r.maliIslerReviewer || r.supervisorReviewer || null;
      return {
        ...r,
        jobCode: r.batchId || null,
        reviewerName: reviewer?.name || null,
      };
    });

    return NextResponse.json({ success: true, total, page, limit, data });
  } catch (err: any) {
    console.error('MaterialRequest /my GET Error:', err);
    return NextResponse.json({ msg: 'Malzeme talepleriniz getirilemedi' }, { status: 500 });
  }
}
