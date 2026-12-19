'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import axios from 'axios';
import { useTheme } from 'next-themes';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import {
    ArrowLeftEndOnRectangleIcon,
    Bars3Icon,
    BellIcon,
    ChevronDownIcon,
    CheckCircleIcon,
    MoonIcon,
    SunIcon,
} from "@heroicons/react/24/outline";
import { enablePush, getPushState, type PushState } from '@/src/lib/pushClient';

const BELL_TITLES: Record<PushState, string> = {
    unsupported: 'Bu tarayıcıda/cihazda anlık bildirim desteklenmiyor (iPhone için uygulamayı Ana Ekrana ekleyin)',
    denied: 'Bildirimler tarayıcı ayarlarından engellenmiş',
    inactive: 'Anlık bildirimleri aç',
    active: 'Anlık bildirimler açık'
};

// Üst çubuktaki konum yolu için sayfa adları (en uzun eşleşen yol kullanılır)
const PAGE_LABELS: Record<string, string> = {
    '/dashboard': 'Ana Sayfa',
    '/dashboard/talep-olustur': 'Yeni Talep Oluştur',
    '/dashboard/taleplerim': 'Araç Taleplerim',
    '/dashboard/tekniktaleplerim': 'Teknik Taleplerim',
    '/dashboard/malzemetalepleri': 'Malzeme Taleplerim',
    '/dashboard/yigin': 'Araç Talep Yığını',
    '/dashboard/teknikyigin': 'Teknik Talepler',
    '/dashboard/bilgiislemyigin': 'Bilgi İşlem Talepleri',
    '/dashboard/dokumanlar': 'Dökümanlar',
    '/dashboard/duyurular': 'Duyurular',
    '/dashboard/yemek': 'Yemek Menüsü',
    '/dashboard/gorevlerim': 'Görevlerim',
    '/dashboard/teknikgorevlerim': 'Görevlerim',
    '/dashboard/kart-basim': 'Kart Basım',
    '/dashboard/admin': 'Yönetim Paneli',
    '/dashboard/kullanicilar': 'Kullanıcılar',
    '/dashboard/toplantilar': 'Toplantılar',
    '/dashboard/ayarlar': 'Ayarlar',
    '/dashboard/formlar': 'Formlar',
    '/dashboard/formlar/kurumsal-risk': 'Kurumsal Risk',
    '/dashboard/todo': 'Yapılacaklar',
};

function pageLabel(pathname: string) {
    let best = '';
    for (const key of Object.keys(PAGE_LABELS)) {
        if ((pathname === key || pathname.startsWith(key + '/')) && key.length > best.length) best = key;
    }
    return best ? PAGE_LABELS[best] : '';
}

function initials(name: string) {
    return name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toLocaleUpperCase('tr-TR');
}

export default function Header({ setIsMobileMenuOpen }: { setIsMobileMenuOpen: (isOpen: boolean) => void }) {
    const { theme, setTheme } = useTheme();
    const router = useRouter();
    const pathname = usePathname() || '';
    const current = pageLabel(pathname);
    const [mounted, setMounted] = useState(false);
    const [userName, setUserName] = useState('');
    const [pushState, setPushState] = useState<PushState>('unsupported');
    const [pushBusy, setPushBusy] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        axios.get('/api/me')
            .then((res) => setUserName(res.data?.name || ''))
            .catch(() => setUserName(''));
    }, []);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const state = await getPushState();
                if (!cancelled) setPushState(state);
            } catch {
                // durum okunamazsa 'unsupported' kalır
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, []);

    const handleEnablePush = async () => {
        if (pushState !== 'inactive' || pushBusy) return;
        setPushBusy(true);
        try {
            setPushState(await enablePush());
        } catch (err) {
            console.error('Bildirim açılamadı:', err);
            alert('Bildirimler açılamadı. Lütfen tekrar deneyin.');
        } finally {
            setPushBusy(false);
        }
    };

    const handleLogout = async () => {
        try {
            await axios.post('/api/auth/logout');
        } catch (err) {
            console.error('Çıkış Yapılmadı', err);
        } finally {
            router.push('/login');
        }
    };

    const isDark = theme === 'dark';
    const bellClickable = pushState === 'inactive' && !pushBusy;

    return (
        <div className="sticky top-0 z-10 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-base-300 bg-base-100 px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
                <button
                    type="button"
                    className="text-base-content/60 hover:text-base-content md:hidden"
                    onClick={() => setIsMobileMenuOpen(true)}
                    aria-label="Menüyü aç"
                >
                    <Bars3Icon className="h-6 w-6" />
                </button>

                <nav aria-label="Konum" className="hidden min-w-0 sm:block">
                    <ol className="flex items-center gap-1.5 text-[13px] text-base-content/60">
                        <li>
                            <Link href="/dashboard" className="hover:text-base-content">Portal</Link>
                        </li>
                        {current && (
                            <>
                                <li aria-hidden>/</li>
                                <li aria-current="page" className="truncate font-medium text-base-content/80">{current}</li>
                            </>
                        )}
                    </ol>
                </nav>
            </div>

            <div className="flex items-center gap-2">
                {mounted && (
                    <button
                        type="button"
                        onClick={() => setTheme(isDark ? 'corporate' : 'dark')}
                        className="flex size-9 items-center justify-center rounded-lg border border-base-300 text-base-content/70 transition-colors hover:bg-base-200 hover:text-base-content"
                        title={isDark ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
                        aria-label={isDark ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
                    >
                        {isDark ? <SunIcon className="size-[18px]" /> : <MoonIcon className="size-[18px]" />}
                    </button>
                )}

                {pushState === 'active' ? (
                    <span
                        className="hidden h-7 items-center gap-1 rounded-full border border-status-success-border bg-status-success-bg px-2.5 text-[11.5px] font-semibold text-status-success-fg sm:inline-flex"
                        title={BELL_TITLES.active}
                    >
                        <CheckCircleIcon className="size-3.5" aria-hidden /> Bildirimler Açık
                    </span>
                ) : (
                    <button
                        type="button"
                        onClick={handleEnablePush}
                        disabled={!bellClickable}
                        className={`flex h-9 items-center gap-1.5 rounded-lg border border-base-300 px-2.5 text-[12px] font-semibold transition-colors ${
                            bellClickable
                                ? 'text-base-content/70 hover:bg-base-200 hover:text-base-content'
                                : 'cursor-not-allowed text-base-content/35'
                        }`}
                        title={pushBusy ? 'Bildirim açılıyor...' : BELL_TITLES[pushState]}
                        aria-label={BELL_TITLES[pushState]}
                    >
                        <BellIcon className="size-[18px]" />
                        {bellClickable && <span className="hidden sm:inline">Bildirimleri Aç</span>}
                    </button>
                )}

                <Menu as="div" className="relative">
                    <MenuButton className="flex items-center gap-2 rounded-full border border-base-300 bg-base-200/60 py-1 pl-1 pr-2.5 transition-colors hover:bg-base-200">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-content" aria-hidden>
                            {initials(userName) || '?'}
                        </span>
                        <span className="hidden max-w-40 truncate text-[13px] font-semibold text-base-content sm:block">
                            {userName || '...'}
                        </span>
                        <ChevronDownIcon className="size-3.5 text-base-content/50" />
                    </MenuButton>
                    <MenuItems className="absolute right-0 mt-2 w-48 origin-top-right rounded-xl border border-base-300 bg-base-100 p-1.5 shadow-lg focus:outline-none">
                        <MenuItem>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-base-content/80 data-focus:bg-base-200"
                            >
                                <ArrowLeftEndOnRectangleIcon className="h-4 w-4" />
                                Çıkış Yap
                            </button>
                        </MenuItem>
                    </MenuItems>
                </Menu>
            </div>
        </div>
    );
}
