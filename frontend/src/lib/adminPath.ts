// Путь админки задаётся при сборке: VITE_ADMIN_PATH (по умолчанию «admin»).
// Нестандартный путь — не защита (код фронта виден всем), а способ не светить вход ботам.
// Настоящая защита — JWT на бэке для всех /api/admin/*.
const raw = (import.meta.env.VITE_ADMIN_PATH as string | undefined) ?? 'admin'

/** Сегмент без слэшей, для <Route path=...> */
export const ADMIN_SEGMENT = raw.replace(/^\/+|\/+$/g, '') || 'admin'

/** Абсолютный путь админки или её подраздела: adminPath('requests') -> /admin/requests */
export const adminPath = (sub = ''): string => `/${ADMIN_SEGMENT}${sub ? `/${sub.replace(/^\/+/, '')}` : ''}`
