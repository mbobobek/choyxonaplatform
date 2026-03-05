const TOKEN_KEY = 'admin_web_token';
const TENANT_KEY = 'admin_web_tenant_id';

export const getToken = (): string | null => {
    return localStorage.getItem(TOKEN_KEY);
};

export const setToken = (token: string): void => {
    localStorage.setItem(TOKEN_KEY, token);
};

export const clearToken = (): void => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TENANT_KEY);
};

export const getTenantId = (): string | null => {
    return localStorage.getItem(TENANT_KEY);
};

export const setTenantId = (id: string): void => {
    localStorage.setItem(TENANT_KEY, id);
};

export const clearTenantId = (): void => {
    localStorage.removeItem(TENANT_KEY);
};

export const isAuthed = (): boolean => {
    return !!getToken();
};

export const parseJwtPayload = (token: string): any => {
    try {
        const base64Url = token.split('.')[1];
        if (!base64Url) return null;
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(
            atob(base64)
                .split('')
                .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
                .join('')
        );
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
};
