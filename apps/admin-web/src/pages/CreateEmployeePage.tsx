import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createEmployee } from '../api/employees';
import {
  createEmployeeCategory,
  listEmployeeCategories,
} from '../api/employeeCategories';
import type { EmployeeCategory } from '../api/employeeCategories';
import { HttpError } from '../api/http';
import AdminLayout from '../components/layout/AdminLayout';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import Skeleton from '../components/ui/Skeleton';
import ArrowLeftIcon from '../components/ui/icons/ArrowLeftIcon';
import { buildScopeQuery, getScope } from '../features/rooms/scope';

const CreateEmployeePage = () => {
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneServerError, setPhoneServerError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [positionTitle, setPositionTitle] = useState('');
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [categoryNameError, setCategoryNameError] = useState<string | null>(null);
  const [categoryModalError, setCategoryModalError] = useState<string | null>(null);
  const [isCreatingCategory, setIsCreatingCategory] = useState(false);

  const buildEmployeesFallbackUrl = () => {
    const params = new URLSearchParams(searchParams);
    if (!params.get('tenantCode') && scope.tenantCode) {
      params.set('tenantCode', scope.tenantCode);
    }
    if (!params.get('tenantCode') && !params.get('tenantId') && scope.tenantId) {
      params.set('tenantId', scope.tenantId);
    }
    if (!params.get('venueId') && scope.venueId) {
      params.set('venueId', scope.venueId);
    }
    const query = params.toString();
    return query ? `/employees?${query}` : '/employees';
  };

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
      return;
    }
    navigate(buildEmployeesFallbackUrl());
  };

  useEffect(() => {
    let isActiveFetch = true;
    const controller = new AbortController();
    const fetchCategories = async () => {
      setIsLoadingCategories(true);
      setCategoriesError(null);
      if (!tenantCode && !tenantId) {
        setError('Tenant code yoki ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      if (!venueId) {
        setError('Venue ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      try {
        const data = await listEmployeeCategories(scope, {
          signal: controller.signal,
        });
        if (!isActiveFetch) {
          return;
        }
        setCategories(data);
        if (!categoryId && data.length > 0) {
          setCategoryId(data[0].id);
        }
      } catch (err) {
        if (!isActiveFetch || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Kategoriyalarni yuklab bo'lmadi.";
        setCategoriesError(message);
      } finally {
        if (isActiveFetch && !controller.signal.aborted) {
          setIsLoadingCategories(false);
        }
      }
    };
    fetchCategories();
    return () => {
      isActiveFetch = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, scope]);

  const nameError = !fullName.trim()
    ? 'Ism familiya kiriting.'
    : fullName.trim().length < 2
    ? 'Ism familiya kamida 2 ta belgi bo\'lishi kerak.'
    : null;
  const phoneError = !phone.trim()
    ? 'Telefon raqamni kiriting.'
    : null;
  const showNameError = submitAttempted || nameTouched;
  const showPhoneError = submitAttempted || phoneTouched;
  const categoryError =
    submitAttempted && !categoryId ? 'Kategoriya tanlang.' : null;
  const canSubmit =
    !nameError &&
    !phoneError &&
    !!categoryId &&
    !isSaving &&
    !isLoadingCategories;

  const handleSubmit = async () => {
    setSubmitAttempted(true);
    setPhoneServerError(null);
    if (!canSubmit) {
      return;
    }
    if (!tenantCode && !tenantId) {
      setError('Tenant code yoki ID talab qilinadi.');
      return;
    }
    if (!venueId) {
      setError('Venue ID talab qilinadi.');
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      await createEmployee(scope, {
        fullName,
        phone,
        categoryId,
        positionTitle: positionTitle.trim() ? positionTitle : undefined,
      });
      navigate(`/employees${buildScopeQuery(scope)}`);
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) {
        const code =
          err.payload && typeof err.payload === 'object' && 'error' in err.payload
            ? String((err.payload as { error?: string }).error)
            : '';
        if (code === 'EMPLOYEE_PHONE_EXISTS') {
          setPhoneServerError('Bu telefon raqam allaqachon mavjud.');
          return;
        }
      }
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Xodimni saqlab bo'lmadi.";
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenCategoryModal = () => {
    setCategoryName('');
    setCategoryNameError(null);
    setCategoryModalError(null);
    setCategoryModalOpen(true);
  };

  const handleCreateCategory = async () => {
    setCategoryNameError(null);
    setCategoryModalError(null);
    const trimmed = categoryName.trim();
    if (trimmed.length < 2) {
      setCategoryNameError('Kategoriya nomi kamida 2 ta belgi bo\'lishi kerak.');
      return;
    }
    setIsCreatingCategory(true);
    try {
      const created = await createEmployeeCategory(scope, { name: trimmed });
      const data = await listEmployeeCategories(scope);
      setCategories(data);
      setCategoryId(created.id);
      setCategoryModalOpen(false);
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) {
        setCategoryNameError('Bu kategoriya allaqachon mavjud.');
        return;
      }
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Kategoriya yaratib bo'lmadi.";
      setCategoryModalError(message);
    } finally {
      setIsCreatingCategory(false);
    }
  };

  const handleReloadCategories = async () => {
    setIsLoadingCategories(true);
    setCategoriesError(null);
    try {
      const data = await listEmployeeCategories(scope);
      setCategories(data);
      if (!categoryId && data.length > 0) {
        setCategoryId(data[0].id);
      }
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Kategoriyalarni yuklab bo'lmadi.";
      setCategoriesError(message);
    } finally {
      setIsLoadingCategories(false);
    }
  };

  return (
    <AdminLayout title="Xodim qo'shish">
      <div style={{ display: 'grid', gap: '16px', maxWidth: '760px' }}>
        <Card>
          <div style={{ display: 'grid', gap: '12px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '12px',
                flexWrap: 'wrap',
              }}
            >
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<ArrowLeftIcon />}
                onClick={handleBack}
              >
                Orqaga
              </Button>
              <div style={{ display: 'grid', gap: '4px', minWidth: 0, textAlign: 'left' }}>
                <h2 className="ui-card__title">Yangi xodim</h2>
                <p className="ui-muted">Yangi xodim uchun ma'lumotlarni kiriting.</p>
              </div>
            </div>
            {error && <div className="ui-error">{error}</div>}
            <Input
              label="Ism va familiya"
              placeholder="Masalan: Ali Valiyev"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              onBlur={() => setNameTouched(true)}
              errorText={showNameError ? nameError ?? undefined : undefined}
            />
            <Input
              label="Telefon"
              placeholder="+998 90 123 45 67"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
                if (phoneServerError) {
                  setPhoneServerError(null);
                }
              }}
              onBlur={() => setPhoneTouched(true)}
              errorText={
                phoneServerError ??
                (showPhoneError ? phoneError ?? undefined : undefined)
              }
            />
            <div className="ui-field">
              <label className="ui-label" htmlFor="employee-category">
                Kategoriya
              </label>
              {isLoadingCategories && (
                <div style={{ marginBottom: '8px' }}>
                  <Skeleton height={36} />
                </div>
              )}
              <select
                id="employee-category"
                className="ui-input"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                disabled={isLoadingCategories || categories.length === 0}
              >
                <option value="">
                  {isLoadingCategories ? 'Yuklanmoqda...' : 'Tanlang'}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {categoryError && <div className="ui-error">{categoryError}</div>}
              {categoriesError && (
                <div className="ui-error" style={{ marginTop: '6px' }}>
                  {categoriesError}
                </div>
              )}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                <Button size="sm" variant="ghost" onClick={handleOpenCategoryModal}>
                  Kategoriya qo'shish
                </Button>
                {categoriesError && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={handleReloadCategories}
                    disabled={isLoadingCategories}
                  >
                    Qayta yuklash
                  </Button>
                )}
              </div>
              {/* TODO(employees): category management UI will be added in a later step. */}
            </div>
            <Input
              label="Vazifa"
              placeholder="Masalan: Oshpaz"
              value={positionTitle}
              onChange={(event) => setPositionTitle(event.target.value)}
            />
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <Button
                variant="ghost"
                onClick={() => navigate(`/employees${buildScopeQuery(scope)}`)}
                disabled={isSaving}
              >
                Bekor qilish
              </Button>
              <Button onClick={handleSubmit} loading={isSaving} disabled={!canSubmit}>
                Saqlash
              </Button>
            </div>
            {/* TODO(employees): permissions and bonus/KPI fields will be added later. */}
          </div>
        </Card>
      </div>
      <Modal
        open={categoryModalOpen}
        title="Kategoriya qo'shish"
        onClose={() => {
          if (!isCreatingCategory) {
            setCategoryModalOpen(false);
          }
        }}
        onConfirm={handleCreateCategory}
        confirmLabel="Saqlash"
        cancelLabel="Bekor qilish"
        confirmLoading={isCreatingCategory}
      >
        {categoryModalError && <div className="ui-error">{categoryModalError}</div>}
        <Input
          label="Kategoriya nomi"
          placeholder="Masalan: Oshpaz"
          value={categoryName}
          onChange={(event) => {
            setCategoryName(event.target.value);
            if (categoryNameError) {
              setCategoryNameError(null);
            }
          }}
          errorText={categoryNameError ?? undefined}
        />
      </Modal>
    </AdminLayout>
  );
};

export default CreateEmployeePage;
