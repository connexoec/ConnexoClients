import { useCallback, useEffect, useState } from 'react';

/**
 * Estado del tour guiado del panel (onboarding interactivo).
 *
 * Sólo se ocupa de tres cosas: si el tour está abierto, arrancarlo la primera
 * vez que el cliente entra, y recordar que ya lo vio. Los pasos y su dibujo
 * viven en <OnboardingTour />, que es quien conoce el DOM.
 *
 * La marca de "ya visto" es por usuario (no global del navegador): si dos
 * clientes usan el mismo equipo, cada uno recibe su propio tour la primera vez.
 *
 * Hay dos recorridos: el completo, y un aviso corto del menú de teléfono para
 * quien ya había visto el completo antes de que el menú cambiara.
 */

const KEY_PREFIX = 'cnx_onboarding_v1_';
const NAV_NEWS_PREFIX = 'cnx_navnews_v1_';

export type TourMode = 'full' | 'news';

const isSeen = (prefix: string, userId?: string): boolean => {
    try {
        return localStorage.getItem(`${prefix}${userId || 'anon'}`) === 'done';
    } catch {
        // Navegador sin storage (modo privado, permisos): damos el tour por
        // visto para no relanzarlo en cada carga, que sería peor experiencia.
        return true;
    }
};

const markSeen = (prefix: string, userId?: string): void => {
    try {
        localStorage.setItem(`${prefix}${userId || 'anon'}`, 'done');
    } catch { /* noop */ }
};

interface OnboardingState {
    /** Recorrido abierto, o null si no hay ninguno. */
    mode: TourMode | null;
    /** Relanzar el tour completo a voluntad. */
    start: () => void;
    /** Cerrar y marcar como visto. */
    stop: () => void;
}

/**
 * @param userId   usuario autenticado; la marca de visto se guarda contra él.
 * @param ready    el panel ya cargó el perfil (las pestañas ya existen en el DOM).
 * @param hasMore  se está dibujando el menú de teléfono con «Más».
 */
export function useOnboarding(userId: string | undefined, ready: boolean, hasMore: boolean): OnboardingState {
    const [mode, setMode] = useState<TourMode | null>(null);

    // Arranque automático la primera vez. Se espera a que el perfil cargue
    // porque las pestañas dependen del plan y de la plantilla: lanzarlo antes
    // apuntaría a botones que todavía no están montados.
    useEffect(() => {
        if (!ready || !userId) return;
        const next: TourMode | null = !isSeen(KEY_PREFIX, userId)
            ? 'full'
            : hasMore && !isSeen(NAV_NEWS_PREFIX, userId) ? 'news' : null;
        if (!next) return;
        const id = window.setTimeout(() => setMode(current => current ?? next), 700);
        return () => window.clearTimeout(id);
    }, [ready, userId, hasMore]);

    const start = useCallback(() => setMode('full'), []);

    const stop = useCallback(() => {
        // Quien ve el recorrido completo ya conoce el menú nuevo.
        if (mode === 'full') markSeen(KEY_PREFIX, userId);
        markSeen(NAV_NEWS_PREFIX, userId);
        setMode(null);
    }, [mode, userId]);

    return { mode, start, stop };
}
