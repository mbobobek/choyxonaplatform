import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { requestJson, HttpError } from '../api/http';
import { setToken, setTenantId, parseJwtPayload } from '../lib/auth';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';

const LoginPage = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();

    const [mode, setMode] = useState<'admin' | 'staff'>('admin');
    const [emailOrPhone, setEmailOrPhone] = useState('');
    const [password, setPassword] = useState('');
    const [tenantId, setTenantId] = useState('');

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);

        const endpoint = mode === 'admin' ? '/auth/login' : '/staff/auth/login';

        try {
            let response: { token?: string };

            if (mode === 'admin') {
                response = await requestJson<{ token: string }>(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: emailOrPhone, password }),
                });
            } else {
                response = await requestJson<{ token: string }>(endpoint, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ tenantId, phone: emailOrPhone, password }),
                });
            }

            if (response.token) {
                if (import.meta.env.DEV) {
                    console.log('Login success. Token length:', response.token.length);
                }
                setToken(response.token);

                const payload = parseJwtPayload(response.token);
                if (payload?.tenantId) {
                    setTenantId(payload.tenantId);
                } else if (mode === 'staff' && tenantId) {
                    setTenantId(tenantId);
                }
                navigate('/'); // redirect to dashboard or orders which App.tsx will handle
            } else {
                setError(t('login.error.unknown', 'Noma\'lum xatolik yuz berdi.'));
            }
        } catch (err) {
            if (err instanceof HttpError) {
                console.error('Login failure. Endpoint:', endpoint, 'Status:', err.status, 'Payload:', err.payload);
                if (import.meta.env.DEV) {
                    console.error('Login failure:', { url: endpoint, status: err.status, body: err.payload });
                }
                const detail = (err.payload as any)?.error;
                if (detail === 'INVALID_CREDENTIALS') {
                    setError(t('login.error.invalidCredentials', 'Email/Telefon yoki parol noto\'g\'ri'));
                } else if (detail === 'STAFF_NO_PASSWORD') {
                    setError(t('login.error.staffNoPassword', 'Xodimda parol yo\'q. Iltimos, administratorga murojaat qiling.'));
                } else if (detail === 'TENANT_REQUIRED') {
                    setError(t('login.error.tenantRequired', 'Muassasa ID kiritilishi shart.'));
                } else if (detail === 'STAFF_SUSPENDED') {
                    setError(t('login.error.staffSuspended', 'Xodim akkaunti bloklangan.'));
                } else if (detail === 'TENANT_INACTIVE') {
                    setError(t('login.error.tenantInactive', 'Muassasa faol emas.'));
                } else {
                    setError(t('login.error.failed', 'Tizimga kirishda xatolik yuz berdi.'));
                }
            } else {
                setError(t('login.error.network', 'Tarmoq xatosi. Iltimos, qayta urinib ko\'ring.'));
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '100vh',
            backgroundColor: 'var(--ui-bg-muted)',
            padding: '20px'
        }}>
            <Card style={{ width: '100%', maxWidth: '400px' }}>
                <div className="ui-card__body">
                    <h1 className="ui-card__title" style={{ textAlign: 'center', marginBottom: '24px', fontSize: '24px' }}>
                        Kirish
                    </h1>

                    <div style={{ display: 'flex', gap: '8px', marginBottom: '24px' }}>
                        <Button
                            variant={mode === 'admin' ? 'primary' : 'secondary'}
                            style={{ flex: 1 }}
                            onClick={() => { setMode('admin'); setError(null); }}
                            type="button"
                        >
                            Admin
                        </Button>
                        <Button
                            variant={mode === 'staff' ? 'primary' : 'secondary'}
                            style={{ flex: 1 }}
                            onClick={() => { setMode('staff'); setError(null); }}
                            type="button"
                        >
                            Xodim (Staff)
                        </Button>
                    </div>

                    <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        {error && (
                            <div className="ui-error" style={{ padding: '12px', backgroundColor: 'var(--ui-bg-error, #fef2f2)', borderRadius: '6px', textAlign: 'center' }}>
                                {error}
                            </div>
                        )}

                        {mode === 'staff' && (
                            <Input
                                label="Muassasa ID (Tenant ID)"
                                value={tenantId}
                                onChange={(e) => setTenantId(e.target.value)}
                                placeholder="Masalan: demo-cafe"
                                required
                                disabled={isLoading}
                            />
                        )}

                        <Input
                            label={mode === 'admin' ? 'Email' : 'Telefon raqam'}
                            type={mode === 'admin' ? 'email' : 'tel'}
                            value={emailOrPhone}
                            onChange={(e) => setEmailOrPhone(e.target.value)}
                            placeholder={mode === 'admin' ? 'admin@example.com' : '+998...'}
                            required
                            disabled={isLoading}
                        />

                        <Input
                            label="Parol"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            disabled={isLoading}
                        />

                        <Button type="submit" variant="primary" loading={isLoading} style={{ marginTop: '8px' }}>
                            Kirish
                        </Button>
                    </form>
                </div>
            </Card>
        </div>
    );
};

export default LoginPage;
