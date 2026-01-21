import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import EmptyState from '../components/ui/EmptyState';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';
import PageHeader from '../components/ui/PageHeader';
import Skeleton from '../components/ui/Skeleton';
import { Table, TBody, TD, TH, THead, TR } from '../components/ui/Table';
import { HttpError } from '../api/http';
import { listEmployees, updateEmployee } from '../api/employees';
import type { Employee } from '../api/employees';
import { listEmployeeCategories } from '../api/employeeCategories';
import type { EmployeeCategory } from '../api/employeeCategories';
import { getEmployeeStats } from '../api/employeeStats';
import type { EmployeeStats } from '../api/employeeStats';
import { buildScopeQuery, getScope } from '../features/rooms/scope';

const EmployeesPage = () => {
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<EmployeeCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [stats, setStats] = useState<EmployeeStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [isLoadingStats, setIsLoadingStats] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [editTarget, setEditTarget] = useState<Employee | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editPositionTitle, setEditPositionTitle] = useState('');
  const [editIsActive, setEditIsActive] = useState(true);
  const [editNameTouched, setEditNameTouched] = useState(false);
  const [editPhoneTouched, setEditPhoneTouched] = useState(false);
  const [editPhoneError, setEditPhoneError] = useState<string | null>(null);
  const [editSubmitAttempted, setEditSubmitAttempted] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [pendingToggleId, setPendingToggleId] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const fetchCategories = async () => {
      setIsLoadingCategories(true);
      setCategoriesError(null);
      if (!tenantCode && !tenantId) {
        setCategoriesError('Tenant code yoki ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      if (!venueId) {
        setCategoriesError('Venue ID talab qilinadi.');
        setIsLoadingCategories(false);
        return;
      }
      try {
        const data = await listEmployeeCategories(scope, {
          signal: controller.signal,
        });
        if (!isActive) {
          return;
        }
        setCategories(data);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Kategoriyalarni yuklab bo'lmadi.";
        setCategoriesError(message);
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoadingCategories(false);
        }
      }
    };
    fetchCategories();
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, scope]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const fetchStats = async () => {
      setIsLoadingStats(true);
      setStatsError(null);
      if (!tenantCode && !tenantId) {
        setStatsError('Tenant code yoki ID talab qilinadi.');
        setIsLoadingStats(false);
        return;
      }
      if (!venueId) {
        setStatsError('Venue ID talab qilinadi.');
        setIsLoadingStats(false);
        return;
      }
      try {
        const data = await getEmployeeStats(scope, {
          signal: controller.signal,
        });
        if (!isActive) {
          return;
        }
        setStats(data);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : 'Statistikani yuklab bo\'lmadi.';
        setStatsError(message);
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoadingStats(false);
        }
      }
    };
    fetchStats();
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [tenantCode, tenantId, venueId, scope]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const fetchEmployees = async () => {
      setIsLoading(true);
      setError(null);
      if (!tenantCode && !tenantId) {
        setError('Tenant code yoki ID talab qilinadi.');
        setIsLoading(false);
        return;
      }
      if (!venueId) {
        setError('Venue ID talab qilinadi.');
        setIsLoading(false);
        return;
      }
      try {
        const resolvedIsActive =
          statusFilter === 'all' ? undefined : statusFilter === 'active';
        const resolvedCategory = categoryFilter || undefined;
        const search = searchQuery.trim() || undefined;
        const data = await listEmployees(scope, {
          signal: controller.signal,
          isActive: resolvedIsActive,
          categoryId: resolvedCategory,
          q: search,
        });
        if (!isActive) {
          return;
        }
        setEmployees(data);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Xodimlarni yuklab bo'lmadi.";
        setError(message);
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };
    fetchEmployees();
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [
    tenantCode,
    tenantId,
    venueId,
    requestId,
    scope,
    statusFilter,
    categoryFilter,
    searchQuery,
  ]);

  useEffect(() => {
    if (!editTarget) {
      return;
    }
    setEditName(editTarget.fullName ?? '');
    setEditPhone(editTarget.phone ?? '');
    setEditCategoryId(editTarget.categoryId ?? '');
    setEditPositionTitle(editTarget.positionTitle ?? '');
    setEditIsActive(editTarget.isActive);
    setEditNameTouched(false);
    setEditPhoneTouched(false);
    setEditPhoneError(null);
    setEditSubmitAttempted(false);
  }, [editTarget]);

  const handleCreate = () => {
    const query = buildScopeQuery(scope);
    navigate(`/employees/new${query}`);
  };

  const handleToggleActive = async (employee: Employee) => {
    setPendingToggleId(employee.id);
    setError(null);
    try {
      await updateEmployee(scope, employee.id, { isActive: !employee.isActive });
      setNotice(
        employee.isActive
          ? "Xodim faolligi o'chirildi."
          : 'Xodim faollashtirildi.'
      );
      setRequestId((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Xodim holatini o'zgartirib bo'lmadi.";
      setError(message);
    } finally {
      setPendingToggleId(null);
    }
  };

  const handleReloadCategories = async () => {
    setIsLoadingCategories(true);
    setCategoriesError(null);
    try {
      const data = await listEmployeeCategories(scope);
      setCategories(data);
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

  const handleEditSave = async () => {
    if (!editTarget) {
      return;
    }
    setEditSubmitAttempted(true);
    setEditPhoneError(null);
    const trimmedName = editName.trim();
    const trimmedPhone = editPhone.trim();
    const nameError =
      !trimmedName || trimmedName.length < 2
        ? 'Ism familiya kamida 2 ta belgi bo\'lishi kerak.'
        : null;
    const phoneError = !trimmedPhone ? 'Telefon raqamni kiriting.' : null;
    if (nameError || phoneError || !editCategoryId) {
      return;
    }
    setIsSavingEdit(true);
    setError(null);
    try {
      await updateEmployee(scope, editTarget.id, {
        fullName: trimmedName,
        phone: trimmedPhone,
        categoryId: editCategoryId,
        positionTitle: editPositionTitle.trim()
          ? editPositionTitle.trim()
          : undefined,
        isActive: editIsActive,
      });
      setNotice('Xodim yangilandi.');
      setEditTarget(null);
      setRequestId((prev) => prev + 1);
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) {
        const code =
          err.payload && typeof err.payload === 'object' && 'error' in err.payload
            ? String((err.payload as { error?: string }).error)
            : '';
        if (code === 'EMPLOYEE_PHONE_EXISTS') {
          setEditPhoneError('Bu telefon raqam allaqachon mavjud.');
          return;
        }
      }
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Xodimni saqlab bo'lmadi.";
      setError(message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // TODO(employees): permissions, bonus/KPI, and staff analytics will be added in later steps.

  const activeCount = stats?.active ?? 0;
  const inactiveCount = stats?.inactive ?? 0;
  const categoryCount = stats?.categoriesCount ?? 0;
  const totalCount = stats?.total ?? 0;
  const showEmptyState = !isLoading && employees.length === 0;
  const editNameError = !editName.trim()
    ? 'Ism familiya kiriting.'
    : editName.trim().length < 2
      ? 'Ism familiya kamida 2 ta belgi bo\'lishi kerak.'
      : null;
  const editPhoneValidationError = !editPhone.trim()
    ? 'Telefon raqamni kiriting.'
    : null;
  const showEditNameError = editSubmitAttempted || editNameTouched;
  const showEditPhoneError = editSubmitAttempted || editPhoneTouched;
  const editCategoryError =
    editSubmitAttempted && !editCategoryId ? 'Kategoriya tanlang.' : null;

  return (
    <AdminLayout
      title="Xodimlar"
      actions={
        <Button size="sm" onClick={handleCreate}>
          + Xodim qo'shish
        </Button>
      }
    >
      <div className="employees-page">
        <PageHeader
          title="Xodimlar"
          description="Xodimlar ro'yxati va ish holatini boshqarish."
        />

        {notice && (
          <Card>
            <div className="employees-page__notice">{notice}</div>
          </Card>
        )}

        {error && (
          <Card>
            <div className="ui-error">{error}</div>
          </Card>
        )}

        <Card>
          <div className="employees-page__content">
            <div className="employees-page__stats">
              {[
                { label: 'Aktiv', value: activeCount },
                { label: 'Noaktiv', value: inactiveCount },
                { label: 'Kategoriya', value: categoryCount },
                { label: 'Jami', value: totalCount },
              ].map((item) => (
                <div key={item.label} className="employees-page__stat">
                  <div className="employees-page__stat-label">{item.label}</div>
                  <div className="employees-page__stat-value">
                    {isLoadingStats ? '...' : item.value}
                  </div>
                </div>
              ))}
            </div>

            {statsError && <div className="ui-error">{statsError}</div>}

            <div className="employees-page__filters">
              <Input
                label="Qidirish"
                placeholder="Ism yoki telefon"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />

              <div className="ui-field">
                <label className="ui-label" htmlFor="employees-status">
                  Holat
                </label>
                <select
                  id="employees-status"
                  className="ui-input"
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as 'all' | 'active' | 'inactive')
                  }
                >
                  <option value="all">Barchasi</option>
                  <option value="active">Aktiv</option>
                  <option value="inactive">Noaktiv</option>
                </select>
              </div>

              <div className="ui-field">
                <label className="ui-label" htmlFor="employees-category">
                  Kategoriya
                </label>

                {isLoadingCategories && (
                  <div style={{ marginBottom: '8px' }}>
                    <Skeleton height={36} />
                  </div>
                )}

                <select
                  id="employees-category"
                  className="ui-input"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  disabled={isLoadingCategories || categories.length === 0}
                >
                  <option value="">
                    {isLoadingCategories ? 'Yuklanmoqda...' : 'Barchasi'}
                  </option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>

                {categoriesError && (
                  <div style={{ marginTop: '6px', display: 'grid', gap: '6px' }}>
                    <div className="ui-error">{categoriesError}</div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleReloadCategories}
                      disabled={isLoadingCategories}
                    >
                      Qayta yuklash
                    </Button>
                  </div>
                )}
              </div>
            </div>

            {isLoading && (
              <div style={{ display: 'grid', gap: '8px' }}>
                {[0, 1, 2, 3].map((row) => (
                  <Skeleton key={row} height={36} />
                ))}
              </div>
            )}

            {showEmptyState && (
              <EmptyState
                title="Xodimlar topilmadi"
                description="Yangi xodim qo'shish uchun yuqoridagi tugmani bosing."
                action={
                  <Button size="sm" onClick={handleCreate}>
                    + Xodim qo'shish
                  </Button>
                }
              />
            )}
            {!isLoading && !showEmptyState && (
              <Table rowActions>
                <THead>
                  <TR>
                    <TH>Ism</TH>
                    <TH>Telefon</TH>
                    <TH>Kategoriya</TH>
                    <TH>Vazifa</TH>
                    <TH>Holat</TH>
                    <TH actions>Amal</TH>
                  </TR>
                </THead>
                <TBody>
                  {employees.map((employee) => (
                    <TR key={employee.id}>
                      <TD>{employee.fullName || '-'}</TD>
                      <TD>{employee.phone || '-'}</TD>
                      <TD>{employee.categoryName || '-'}</TD>
                      <TD>{employee.positionTitle || '-'}</TD>
                      <TD>
                        <Badge variant={employee.isActive ? 'success' : 'neutral'}>
                          {employee.isActive ? 'Aktiv' : 'Noaktiv'}
                        </Badge>
                      </TD>
                      <TD actions>
                        <div className="employees-page__table-actions">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditTarget(employee)}
                          >
                            Tahrirlash
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={pendingToggleId === employee.id}
                            disabled={pendingToggleId === employee.id}
                            onClick={() => handleToggleActive(employee)}
                          >
                            {employee.isActive ? 'Faolsizlantirish' : 'Faollashtirish'}
                          </Button>
                        </div>
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </div>
        </Card>

        <Modal
          open={Boolean(editTarget)}
          title="Xodimni tahrirlash"
          onClose={() => {
            if (!isSavingEdit) {
              setEditTarget(null);
            }
          }}
          onConfirm={handleEditSave}
          confirmLabel="Saqlash"
          cancelLabel="Bekor qilish"
          confirmLoading={isSavingEdit}
        >
          <Input
            label="Ism va familiya"
            placeholder="Masalan: Ali Valiyev"
            value={editName}
            onChange={(event) => setEditName(event.target.value)}
            onBlur={() => setEditNameTouched(true)}
            errorText={showEditNameError ? editNameError ?? undefined : undefined}
          />
          <Input
            label="Telefon"
            placeholder="+998 90 123 45 67"
            value={editPhone}
            onChange={(event) => {
              setEditPhone(event.target.value);
              if (editPhoneError) {
                setEditPhoneError(null);
              }
            }}
            onBlur={() => setEditPhoneTouched(true)}
            errorText={
              editPhoneError ??
              (showEditPhoneError ? editPhoneValidationError ?? undefined : undefined)
            }
          />
          <div className="ui-field">
            <label className="ui-label" htmlFor="edit-employee-category">
              Kategoriya
            </label>
            <select
              id="edit-employee-category"
              className="ui-input"
              value={editCategoryId}
              onChange={(event) => setEditCategoryId(event.target.value)}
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
            {editCategoryError && <div className="ui-error">{editCategoryError}</div>}
          </div>
          <Input
            label="Vazifa"
            placeholder="Masalan: Oshpaz"
            value={editPositionTitle}
            onChange={(event) => setEditPositionTitle(event.target.value)}
          />
          <div className="ui-field">
            <label className="ui-label" htmlFor="edit-employee-status">
              Holat
            </label>
            <select
              id="edit-employee-status"
              className="ui-input"
              value={editIsActive ? 'active' : 'inactive'}
              onChange={(event) => setEditIsActive(event.target.value === 'active')}
            >
              <option value="active">Aktiv</option>
              <option value="inactive">Noaktiv</option>
            </select>
          </div>
          {/* TODO(employees): permissions and analytics fields will be added later. */}
        </Modal>
      </div>
    </AdminLayout>
  );
};

export default EmployeesPage;
