import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import connectToDatabase from "@/src/lib/db";
import Menu from "@/src/lib/models/Menu";
import { getAuthenticatedUser } from "@/src/lib/auth";
import { UserRole } from "@/src/lib/models/User";

// Yemekhane menüsü herkese açık bilgi: GET giriş istemez (YİÜ Mobil backend'i anonim çeker). Kayıt (POST) yalnız admin.
// `month` 0 tabanlı (JS Date: 0 = Ocak, 11 = Aralık); verilmezse bu ay ve yıl.
export async function GET(request:NextRequest) {
    const {searchParams} = new URL(request.url);
    const now = new Date();
    const month = parseInt(searchParams.get('month') ?? String(now.getMonth()), 10);
    const year = parseInt(searchParams.get('year') ?? String(now.getFullYear()), 10);
    if (!Number.isInteger(month) || month < 0 || month > 11 || !Number.isInteger(year) || year < 2000 || year > 2100) {
        return NextResponse.json({msg : 'Geçersiz ay veya yıl'}, {status : 400});
    }

    try {
        await connectToDatabase();

        // Günler UTC gece yarısı saklanır (new Date('YYYY-AA-GG')); ay sınırı da UTC alınır, sunucu saat dilimi kaydırmasın.
        const startDate = new Date(Date.UTC(year, month, 1));
        const endDate = new Date(Date.UTC(year, month + 1, 1));

        const menus = await Menu.find({
            date:{
                $gte: startDate,
                $lt : endDate
            }
        }).sort({ date: 1 });
        return NextResponse.json(menus, {status : 200});
    }catch(err){
        return NextResponse.json({msg : 'Veri çekilemedi'}, {status : 500});
    }
}

export async function POST(request: NextRequest) {
    const{user, error} = getAuthenticatedUser(request);
    if(error) return error;
    
    if(user.role !== UserRole.ADMIN)
    {
        return NextResponse.json({msg : 'Yetkisiz işlem.'}, {status : 403});
    }
    try{
        const{date, items, calories} = await request.json();

        await connectToDatabase();

        const menuDate = new Date(date);

        const updatedMenu = await Menu.findOneAndUpdate(
            {date : menuDate},
            {items,calories},
            {new : true, upsert: true}
        );
        return NextResponse.json(updatedMenu , {status : 200});
    }catch(err){
        console.error(err);
        return NextResponse.json({msg : 'Kayıt hatası'}, {status : 500});
    }
}

