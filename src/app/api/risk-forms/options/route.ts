import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getAuthenticatedUser } from '@/src/lib/auth';
import { CHANGE_TYPES, RESOURCE_TYPES, RISK_CATEGORIES, RISK_LEVELS, UNIT_SUGGESTIONS } from '@/src/lib/riskConfig';

const YES_NO = [
    { value: 'evet', label: 'Evet' },
    { value: 'hayir', label: 'Hayır' },
];

// Risk formundaki seçimli alanların izinli değerleri (tek kaynak: src/lib/riskConfig.ts). Oturum açmış her kullanıcı okuyabilir.
// Kodlu alanlarda kayda `value` yazılır, ekranda `label` gösterilir. Düz dizilerde değerin kendisi hem kayıt hem etikettir.
export async function GET(request: NextRequest) {
    const { error } = getAuthenticatedUser(request);
    if (error) return error;

    return NextResponse.json({
        success: true,
        data: {
            riskKategorileri: RISK_CATEGORIES,
            aksiyonKaynak: RESOURCE_TYPES,
            kontrolYeterli: [{ value: 'evet', label: 'Evet' }, { value: 'kismen', label: 'Kısmen' }, { value: 'hayir', label: 'Hayır' }],
            degisimGerekli: YES_NO,
            degisim: {
                turler: CHANGE_TYPES,
                kaynak: [{ value: 'yok', label: 'Yok' }, { value: 'var', label: 'Var' }],
                ustYonetimKarari: YES_NO,
            },
            birimOnerileri: UNIT_SUGGESTIONS,
            riskSeviyeleri: RISK_LEVELS,
            // "Diğer" seçilirse ilgili açıklama alanı doldurulmalıdır. Sunucu şu an yalnız risk kategorisi için zorunlu tutar (yoksa 400: "Diğer kategori açıklaması"); diğer ikisi için de gönderilmesi beklenir.
            digerAciklama: {
                digerDegeri: 'Diğer',
                riskKategorileri: 'riskKategoriDiger',
                aksiyonKaynak: 'aksiyonKaynakDiger',
                'degisim.turler': 'degisim.turDiger',
            },
        },
    });
}
