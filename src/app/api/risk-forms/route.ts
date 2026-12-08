import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { getAuthenticatedUser } from '@/src/lib/auth';
import RiskForm from '@/src/lib/models/RiskForm';
import '@/src/lib/models/User';
import { getRiskAccess } from '@/src/lib/riskAccess';
import { sanitizeMain } from '@/src/lib/riskSanitize';

// Liste: birim kullanıcısı yalnızca kendi kayıtlarını, komisyon / iç kontrol / admin tümünü görür
export async function GET(request: NextRequest) {
    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;

    try {
        await connectToDatabase();
        const access = await getRiskAccess(user.id, user.role);
        const query: Record<string, unknown> = access.reviewAll ? {} : { createdBy: user.id };

        // Aşama: izleme.guncellemeTarihi doluysa "izleme"; değilse komisyon.degerlendirmeTarihi doluysa "komisyon"; ikisi de boşsa "yeni"
        const stageParam = new URL(request.url).searchParams.get('stage');
        if (stageParam === 'izleme') {
            query['izleme.guncellemeTarihi'] = { $exists: true, $ne: null };
        } else if (stageParam === 'komisyon') {
            query['izleme.guncellemeTarihi'] = null;
            query['komisyon.degerlendirmeTarihi'] = { $exists: true, $ne: null };
        } else if (stageParam === 'yeni') {
            query['izleme.guncellemeTarihi'] = null;
            query['komisyon.degerlendirmeTarihi'] = null;
        } else if (stageParam) {
            return NextResponse.json({ msg: 'stage yeni, komisyon veya izleme olmalıdır.' }, { status: 400 });
        }

        const forms = await RiskForm.find(query)
            .select('birim surec riskBaslik riskPuani olasilik etki komisyon.nihaiPuan komisyon.degerlendirmeTarihi izleme.guncelDurum izleme.guncelPuan izleme.guncellemeTarihi icKontrol.sonuc createdBy createdAt')
            .populate('createdBy', 'name')
            .sort({ createdAt: -1 })
            .limit(500)
            .lean();

        const data = forms.map((f: any) => ({
            ...f,
            stage: f.izleme?.guncellemeTarihi ? 'izleme' : f.komisyon?.degerlendirmeTarihi ? 'komisyon' : 'yeni',
        }));

        return NextResponse.json({ success: true, data });
    } catch (err) {
        console.error('RiskForm list error:', err);
        return NextResponse.json({ msg: 'Kayıtlar getirilemedi.' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    const { user, error } = getAuthenticatedUser(request);
    if (error) return error;

    try {
        const parsed = sanitizeMain(await request.json());
        if (!parsed.data) return NextResponse.json({ msg: parsed.error }, { status: 400 });

        await connectToDatabase();
        const created = await RiskForm.create({ ...parsed.data, createdBy: user.id });
        return NextResponse.json({ success: true, id: created._id }, { status: 201 });
    } catch (err) {
        console.error('RiskForm create error:', err);
        return NextResponse.json({ msg: 'Kayıt oluşturulamadı.' }, { status: 500 });
    }
}
