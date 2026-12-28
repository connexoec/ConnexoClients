import React, { useEffect, useState } from 'react';
import { HelpCircle, LayoutGrid } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

/**
 * Navegación del panel en teléfono: hasta cuatro secciones fijas abajo y el
 * resto dentro de «Más», agrupadas. Con cinco secciones o menos van todas en la
 * barra y no hay «Más». El escritorio usa la barra lateral y no pasa por aquí.
 *
 * Los `data-tour` de cada botón son los mismos que en la barra lateral: el tour
 * guiado los usa para señalar la sección, esté donde esté.
 */

export interface NavTab {
    id: string;
    nameKey: any;
    icon: React.ReactNode;
}

export interface NavGroup<T extends NavTab = NavTab> {
    titleKey: string;
    tabs: T[];
}

export interface NavLayout<T extends NavTab = NavTab> {
    main: T[];
    /** Lo que queda en «Más», en el mismo orden en que se ve. */
    rest: T[];
    groups: NavGroup<T>[];
}

const BAR_LIMIT = 5;
const MAIN_COUNT = 4;

/** Lo de todos los días de cada plantilla, en el orden de la barra. */
const MAIN_BY_THEME: Record<string, string[]> = {
    default: ['links', 'contacts', 'appearance', 'analytics'],
    barber: ['barber_reservations', 'services', 'loyalty', 'links'],
    gastro: ['orders', 'reservations', 'menu', 'loyalty'],
    ecom: ['ecom_orders', 'ecom_products', 'ecom_appointments', 'ecom_loyalty'],
    stage: ['links', 'stage_releases', 'stage_tour', 'stage_fans'],
    petcare: ['reservations', 'orders', 'menu', 'loyalty'],
    medical: ['reservations', 'orders', 'menu', 'loyalty'],
    realty: ['realty_leads', 'realty_properties', 'realty_agents', 'links'],
    sublima: ['sublima_orders', 'sublima_products', 'sublima_loyalty', 'links'],
    gym: ['gym_members', 'gym_classes', 'gym_leads', 'gym_plans'],
    hotel: ['hotel_bookings', 'hotel_calendar', 'hotel_rooms', 'hotel_guests'],
    books: ['books_orders', 'books_catalog', 'books_requests', 'books_readers'],
    photo: ['photo_sessions', 'photo_portfolio', 'photo_packages', 'photo_deliveries'],
};

const GROUPS: { titleKey: string; ids: string[] }[] = [
    {
        titleKey: 'nav_group_business',
        ids: ['services', 'barber_products', 'menu', 'inventory', 'ecom_products', 'stage_releases', 'stage_tour', 'stage_press', 'stage_classes', 'sublima_products', 'realty_properties', 'realty_agents', 'gym_plans', 'gym_classes', 'hotel_rooms', 'hotel_calendar', 'books_catalog', 'books_events', 'books_insights', 'photo_portfolio', 'photo_packages', 'photo_studio'],
    },
    {
        titleKey: 'nav_group_clients',
        ids: ['contacts', 'chat', 'loyalty', 'ecom_loyalty', 'ecom_orders', 'ecom_appointments', 'orders', 'reservations', 'barber_reservations', 'stage_fans', 'realty_loyalty', 'realty_leads', 'sublima_loyalty', 'sublima_orders', 'gym_members', 'gym_leads', 'hotel_bookings', 'hotel_guests', 'books_orders', 'books_readers', 'books_requests', 'photo_sessions', 'photo_deliveries'],
    },
    { titleKey: 'nav_group_page', ids: ['links', 'gallery', 'appearance'] },
    { titleKey: 'tab_account', ids: ['analytics', 'account'] },
];

export function splitNav<T extends NavTab>(theme: string | undefined, tabs: T[]): NavLayout<T> {
    if (tabs.length <= BAR_LIMIT) return { main: tabs, rest: [], groups: [] };

    const main = (MAIN_BY_THEME[theme || 'default'] ?? MAIN_BY_THEME.default)
        .map(id => tabs.find(tb => tb.id === id))
        .filter((tb): tb is T => !!tb);
    // Si al plan le faltan algunas, se completa con las que siguen.
    for (const tb of tabs) {
        if (main.length >= MAIN_COUNT) break;
        if (!main.includes(tb) && tb.id !== 'account') main.push(tb);
    }

    const others = tabs.filter(tb => !main.includes(tb));
    const known = new Set(GROUPS.flatMap(g => g.ids));
    const groups = GROUPS.map((g, i) => ({
        titleKey: g.titleKey,
        tabs: [
            ...g.ids.map(id => others.find(tb => tb.id === id)).filter((tb): tb is T => !!tb),
            // Una sección nueva que nadie clasificó no puede quedar inalcanzable.
            ...(i === GROUPS.length - 1 ? others.filter(tb => !known.has(tb.id)) : []),
        ],
    })).filter(g => g.tabs.length > 0);

    return { main, rest: groups.flatMap(g => g.tabs), groups };
}

const COMPACT_QUERY = '(max-width: 1023px)';

/** Verdadero cuando se dibuja la barra inferior en vez de la lateral (< lg). */
export function useCompactNav(): boolean {
    const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
    useEffect(() => {
        const media = window.matchMedia(COMPACT_QUERY);
        const update = () => setCompact(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);
    return compact;
}

const ACCENT = '#d27a48';
const LINE = 'rgba(255,255,255,0.08)';
const ACTIVE_BG = 'rgba(255,255,255,0.1)';

const glass = (alpha: number): React.CSSProperties => ({
    background: `rgba(11,10,10,${alpha})`,
    backdropFilter: 'blur(22px) saturate(140%)',
    WebkitBackdropFilter: 'blur(22px) saturate(140%)',
});

interface MobileNavProps {
    layout: NavLayout;
    activeTab: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSelect: (id: string) => void;
    onStartTour: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({ layout, activeTab, open, onOpenChange, onSelect, onStartTour }) => {
    const { t } = useLanguage();
    const { main, groups } = layout;
    const hasMore = groups.length > 0;
    const sheetOpen = open && hasMore;
    const inMore = hasMore && !main.some(tb => tb.id === activeTab);

    useEffect(() => {
        if (!sheetOpen) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onOpenChange(false); };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = previous;
            window.removeEventListener('keydown', onKey);
        };
    }, [sheetOpen, onOpenChange]);

    // En la barra hay sitio para una palabra; si el nombre es largo se usa el corto.
    const shortName = (tb: NavTab): string => {
        const key = `nav_short_${String(tb.nameKey).replace('tab_', '')}`;
        const short = t(key as any);
        return short === key ? t(tb.nameKey) : short;
    };

    const select = (id: string) => {
        onSelect(id);
        onOpenChange(false);
    };

    const barButton = (key: string, tourId: string, label: string, icon: React.ReactNode, active: boolean, onClick: () => void, expanded?: boolean) => (
        <button
            key={key}
            type="button"
            data-tour={tourId}
            onClick={onClick}
            aria-current={active && expanded === undefined ? 'page' : undefined}
            aria-expanded={expanded}
            className={`flex-1 min-w-0 h-[60px] flex flex-col items-center justify-center gap-1 px-0.5 active:scale-95 transition-all ${
                active ? 'text-white' : 'text-white/50'
            }`}
        >
            <span
                className="flex items-center justify-center w-11 h-7 rounded-full transition-colors"
                style={{ background: active ? ACTIVE_BG : 'transparent', color: active ? ACCENT : undefined }}
            >
                {icon}
            </span>
            <span data-nav-label className="block w-full truncate text-center text-[11px] max-[359px]:text-[10px] leading-[13px] font-bold font-sans">
                {label}
            </span>
        </button>
    );

    return (
        <>
            {sheetOpen && (
                <>
                    <div
                        aria-hidden="true"
                        className="lg:hidden fixed inset-0 z-[52] bg-black/40"
                        onClick={() => onOpenChange(false)}
                    />
                    <div
                        data-tour="nav-more-panel"
                        role="dialog"
                        aria-label={t('nav_more' as any)}
                        className="lg:hidden fixed left-0 right-0 z-[54] max-h-[calc(100vh-140px)] supports-[height:100dvh]:max-h-[calc(100dvh-140px)] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/10 px-3 pt-2 pb-3 shadow-[0_-12px_32px_rgba(0,0,0,0.5)] motion-reduce:!animate-none"
                        style={{
                            bottom: 'calc(61px + max(env(safe-area-inset-bottom), 8px))',
                            ...glass(0.64),
                            animation: 'cnxSheetUp .18s ease-out',
                        }}
                    >
                        <style>{'@keyframes cnxSheetUp { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }'}</style>
                        <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-white/15" />
                        {groups.map(group => (
                            <div key={group.titleKey}>
                                <p className="px-1 pt-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">
                                    {t(group.titleKey as any)}
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                    {group.tabs.map(tb => (
                                        <button
                                            key={tb.id}
                                            type="button"
                                            data-tour={`tab-${tb.id}`}
                                            onClick={() => select(tb.id)}
                                            aria-current={activeTab === tb.id ? 'page' : undefined}
                                            className="min-w-0 min-h-[68px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2 text-white/85 active:scale-95 transition-all"
                                            style={{
                                                background: activeTab === tb.id ? ACTIVE_BG : 'rgba(255,255,255,0.045)',
                                                borderColor: activeTab === tb.id ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)',
                                            }}
                                        >
                                            <span className="text-white/60" style={{ color: activeTab === tb.id ? ACCENT : undefined }}>{tb.icon}</span>
                                            <span data-nav-label className="w-full text-center text-[11.5px] leading-[13px] font-bold font-sans break-words line-clamp-2">
                                                {t(tb.nameKey)}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ))}
                        <button
                            type="button"
                            onClick={() => { onOpenChange(false); onStartTour(); }}
                            className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-xs font-bold text-white/70 active:scale-95 transition-all"
                        >
                            <HelpCircle className="w-4 h-4" style={{ color: ACCENT }} />
                            {t('tour_restart')}
                        </button>
                    </div>
                </>
            )}

            <nav
                data-tour="nav-bar"
                className={`lg:hidden fixed bottom-0 left-0 right-0 ${sheetOpen ? 'z-[56]' : 'z-50'} shadow-[0_-8px_24px_rgba(0,0,0,0.45)]`}
                style={{ ...glass(0.74), borderTop: `1px solid ${LINE}`, paddingBottom: 'max(env(safe-area-inset-bottom), 8px)' }}
            >
                <div className="flex items-stretch w-full">
                    {main.map(tb => barButton(
                        tb.id,
                        `tab-${tb.id}`,
                        shortName(tb),
                        tb.icon,
                        !sheetOpen && activeTab === tb.id,
                        () => select(tb.id),
                    ))}
                    {hasMore && barButton(
                        'more',
                        'nav-more',
                        t('nav_more' as any),
                        <LayoutGrid className="w-5 h-5" />,
                        sheetOpen || inMore,
                        () => onOpenChange(!open),
                        sheetOpen,
                    )}
                </div>
            </nav>
        </>
    );
};
