import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import connectToDatabase from "@/src/lib/db";
import User from "@/src/lib/models/User";
import { getAuthenticatedUser } from "@/src/lib/auth";
import { getDownlineIds } from "@/src/lib/hierarchy";
import mongoose from "mongoose";

// IT amiri (itadmin) yalnızca 'user' ve 'it' rollerindeki kullanıcıları yönetebilir
const IT_MANAGEABLE_ROLES = ['user', 'it'];


export async function  DELETE(request: NextRequest, {params}: {params: Promise<{id : string}> }) {

    const {user, error} = getAuthenticatedUser(request);
    if(error) return error;

    if(user.role !== 'admin' && user.role !== 'itadmin')
        return NextResponse.json({msg: 'Yasak: Yetkisiz giriş.'}, {status : 403});

    try{
        const {id} = await params;
        await connectToDatabase();

        if(id === user.id)
            return NextResponse.json({ msg :'Kendinizi silemezsiniz.'}, {status : 400});
        
        if (user.role === 'itadmin') {
            const target = await User.findById(id).select('role');
            if (!target || target.role !== 'it')
                return NextResponse.json({msg: 'IT amiri yalnızca Bilgi İşlem (IT) personelini silebilir.'}, {status : 403});
        }

        await User.findByIdAndDelete(id);
        return NextResponse.json({msg : 'Kullanıcı silindi'}, {status : 200});

    }catch (err)
    {
        return NextResponse.json({msg :'Sunucu Hatası'}, {status : 500});
    }
}

export async function PUT(request:NextRequest, {params}: {params: Promise<{id : string}>}) {
    const {user, error} = getAuthenticatedUser(request);
    if(error) return error;

    if(user.role !== 'admin' && user.role !== 'itadmin')
        return NextResponse.json({ msg: 'Yasak'}, {status : 403});

    try{
        const {id} = await params;
        const {name, email, role, isActive, manager, canCreateMaterialRequest, isRiskManager} = await request.json();

        if (id === user.id && isActive === false) {
            return NextResponse.json({ msg: 'Kendinizi deaktif edemezsiniz.' }, { status: 400 });
        }

        await connectToDatabase();

        const isItAdmin = user.role === 'itadmin';
        if (isItAdmin) {
            const target = await User.findById(id).select('role');
            if (!target || !IT_MANAGEABLE_ROLES.includes(target.role))
                return NextResponse.json({ msg: 'IT amiri yalnızca Kullanıcı ve Bilgi İşlem (IT) rolündeki hesapları düzenleyebilir.' }, { status: 403 });
            if (!IT_MANAGEABLE_ROLES.includes(role))
                return NextResponse.json({ msg: 'IT amiri yalnızca Kullanıcı ve Bilgi İşlem (IT) rolü tanımlayabilir.' }, { status: 403 });
        }

        const updateData: any = {name, email, role};
        if (isActive !== undefined) updateData.isActive = isActive;
        if (role === 'driver') updateData.driverStatus = 'available';
        if (!isItAdmin && typeof canCreateMaterialRequest === 'boolean') updateData.canCreateMaterialRequest = canCreateMaterialRequest;
        if (!isItAdmin && typeof isRiskManager === 'boolean') updateData.isRiskManager = isRiskManager;

        // Hiyerarşi: bağlı olduğu amir (görev atama zinciri)
        if (!isItAdmin && manager !== undefined) {
            if (!manager) {
                updateData.manager = null;
            } else {
                if (!mongoose.Types.ObjectId.isValid(manager) || String(manager) === id) {
                    return NextResponse.json({ msg: 'Geçersiz amir seçimi.' }, { status: 400 });
                }
                const downline = await getDownlineIds(id);
                if (downline.includes(String(manager))) {
                    return NextResponse.json({ msg: 'Döngüsel hiyerarşi oluşturulamaz: seçilen amir bu kullanıcının altında.' }, { status: 400 });
                }
                updateData.manager = manager;
            }
        }

        const updatedUser = await User.findByIdAndUpdate(id, updateData, {new : true}).select('-password');

        return NextResponse.json(updatedUser, {status : 200});
    }catch(err){
        return NextResponse.json({msg :'Sunucu Hatası'}, {status : 500});
    }
}