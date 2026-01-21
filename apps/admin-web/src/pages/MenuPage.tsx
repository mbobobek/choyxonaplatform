import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import AdminLayout from '../components/layout/AdminLayout';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import type { MenuCategory, MenuItem } from '../api/menu';
import {
  deleteMenuItem,
  listMenuCategories,
  listMenuItems,
  updateMenuItem,
  uploadMenuImage,
} from '../api/menu';
import { HttpError } from '../api/http';
import MenuConfirmModal from './MenuConfirmModal';
import MenuItemFormModal from './MenuItemFormModal';
import { buildScopeQuery, getScope } from '../features/rooms/scope';
import { resolveAssetUrl } from '../utils/resolveAssetUrl';

const formatPrice = (price?: number | null) => {
  if (typeof price === 'number') {
    return `${price.toLocaleString('uz-UZ')} so'm`;
  }
  return "Narx yo'q";
};

const MenuPage = () => {
  const scope = useMemo(() => getScope(), []);
  const { tenantCode, tenantId, venueId } = scope;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedCategoryId = searchParams.get('categoryId') ?? '';
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [isLoadingItems, setIsLoadingItems] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestId, setRequestId] = useState(0);
  const [itemFormOpen, setItemFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isSavingItem, setIsSavingItem] = useState(false);
  const [deleteItemTarget, setDeleteItemTarget] = useState<MenuItem | null>(null);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [query, setQuery] = useState('');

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
      setError(null);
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
        const data = await listMenuCategories(scope, {
          signal: controller.signal,
        });
        if (!isActive) {
          return;
        }
        setCategories(data);
        setSelectedCategoryId((current) => {
          if (current && data.some((category) => category.id === current)) {
            return current;
          }
          if (
            requestedCategoryId &&
            data.some((category) => category.id === requestedCategoryId)
          ) {
            return requestedCategoryId;
          }
          return '';
        });
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Kategoriyalarni yuklab bo'lmadi.";
        setError(message);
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
  }, [tenantCode, tenantId, venueId, requestId, scope, requestedCategoryId]);

  useEffect(() => {
    let isActive = true;
    const controller = new AbortController();
    const fetchItems = async () => {
      setIsLoadingItems(true);
      setError(null);
      try {
        const data = await listMenuItems(scope, {
          signal: controller.signal,
        });
        if (!isActive) {
          return;
        }
        setItems(data);
      } catch (err) {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof HttpError && err.status === 401
            ? "Ruxsat yo'q. Tokenni tekshiring."
            : "Taomlarni yuklab bo'lmadi.";
        setError(message);
      } finally {
        if (isActive && !controller.signal.aborted) {
          setIsLoadingItems(false);
        }
      }
    };
    fetchItems();
    return () => {
      isActive = false;
      controller.abort();
    };
  }, [requestId, scope]);

  const handleRefresh = () => setRequestId((prev) => prev + 1);

  const buildScopedUrl = (
    path: string,
    extras: Record<string, string | undefined> = {}
  ) => {
    const params = new URLSearchParams(buildScopeQuery(scope).slice(1));
    Object.entries(extras).forEach(([key, value]) => {
      if (value) {
        params.set(key, value);
      }
    });
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  };

  const handleNewItem = () => {
    navigate(buildScopedUrl('/menu/items/new'));
  };

  const openItemEdit = (item: MenuItem) => {
    setEditingItem(item);
    setItemFormOpen(true);
  };

  const handleItemSubmit = async (values: {
    name: string;
    categoryId: string;
    imageKey?: string;
    imageUrl: string;
    description?: string;
    price?: number;
    isActive: boolean;
    sortOrder: number;
  }) => {
    if (!editingItem) {
      return;
    }
    setIsSavingItem(true);
    setError(null);
    try {
      await updateMenuItem(scope, editingItem.id, {
        name: values.name,
        categoryId: values.categoryId,
        imageKey: values.imageKey,
        imageUrl: values.imageKey ? undefined : values.imageUrl,
        description: values.description,
        price: values.price,
        isActive: values.isActive,
        sortOrder: values.sortOrder,
      });
      setNotice('Taom yangilandi.');
      setItemFormOpen(false);
      setEditingItem(null);
      setRequestId((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Taomni saqlab bo'lmadi.";
      setError(message);
    } finally {
      setIsSavingItem(false);
    }
  };

  const handleItemDelete = async () => {
    if (!deleteItemTarget) {
      return;
    }
    setIsDeletingItem(true);
    setError(null);
    try {
      await deleteMenuItem(scope, deleteItemTarget.id);
      setNotice("Taom o'chirildi.");
      setDeleteItemTarget(null);
      setRequestId((prev) => prev + 1);
    } catch (err) {
      const message =
        err instanceof HttpError && err.status === 401
          ? "Ruxsat yo'q. Tokenni tekshiring."
          : "Taomni o'chirib bo'lmadi.";
      setError(message);
    } finally {
      setIsDeletingItem(false);
    }
  };

  const normalizedQuery = query.trim().toLowerCase();
  const categoryFilteredItems = selectedCategoryId
    ? items.filter((item) => item.categoryId === selectedCategoryId)
    : items;
  const filteredItems = normalizedQuery
    ? categoryFilteredItems.filter((item) =>
        item.name.toLowerCase().includes(normalizedQuery)
      )
    : categoryFilteredItems;
  const showEmptyState = !isLoadingItems && items.length === 0;

  return (
    <AdminLayout title="Taomlar">
      <style>
        {`
          .menu-page {
            display: grid;
            gap: 16px;
            max-width: 980px;
            width: 100%;
            margin: 0 auto;
          }
          .menu-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            flex-wrap: wrap;
          }
          .menu-header__title {
            font-size: 20px;
            font-weight: 700;
          }
          .menu-header__actions {
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
          }
          .menu-action-btn {
            height: 40px;
            padding: 0 14px;
          }
          .menu-filters {
            display: grid;
            grid-template-columns: minmax(200px, 260px) minmax(0, 1fr);
            gap: 16px;
            align-items: end;
          }
          .menu-filter-field {
            display: grid;
            gap: 8px;
          }
          .menu-filter-field--search {
            justify-self: end;
            width: min(100%, 360px);
          }
          .menu-panel {
            display: grid;
            gap: 12px;
            min-height: 180px;
          }
          .menu-items-list {
            display: grid;
            gap: 10px;
          }
          .menu-item-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 12px;
            border-radius: 12px;
            border: 1px solid var(--ui-border);
            background: var(--ui-surface);
          }
          .menu-item-row__info {
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
            flex: 1;
          }
          .menu-item-row__image {
            width: 48px;
            height: 48px;
            border-radius: 10px;
            object-fit: cover;
            border: 1px solid var(--ui-border);
            background: var(--ui-surface-2);
            flex-shrink: 0;
          }
          .menu-item-row__text {
            display: grid;
            gap: 2px;
            min-width: 0;
          }
          .menu-item-row__name {
            font-weight: 600;
            font-size: 14px;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .menu-item-row__desc {
            font-size: 12px;
            color: var(--ui-muted);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .menu-item-row__meta {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            justify-content: flex-end;
          }
          .menu-item-row__price {
            font-weight: 600;
            font-size: 13px;
          }
          .menu-item-row__actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
          }
          .menu-item-action {
            height: 32px;
            padding: 0 10px;
          }
          .menu-item-action--danger {
            color: var(--ui-danger);
            border-color: rgba(180, 35, 24, 0.4);
          }
          .menu-empty {
            min-height: 180px;
            display: grid;
            place-items: center;
            gap: 6px;
            text-align: center;
            padding: 8px;
          }
          .menu-empty__title {
            font-weight: 600;
            font-size: 14px;
          }
          .menu-empty__desc {
            font-size: 12px;
            color: var(--ui-muted);
          }
          .menu-empty__action {
            margin-top: 4px;
          }
          @media (max-width: 900px) {
            .menu-filters {
              grid-template-columns: 1fr;
            }
            .menu-filter-field--search {
              justify-self: stretch;
              width: 100%;
            }
          }
          @media (max-width: 768px) {
            .menu-item-row {
              flex-direction: column;
              align-items: flex-start;
            }
            .menu-item-row__meta {
              width: 100%;
              justify-content: space-between;
            }
            .menu-item-row__actions {
              width: 100%;
              justify-content: flex-end;
            }
          }
        `}
      </style>
      <div className="menu-page">
        <div className="menu-header">
          <div className="menu-header__title">Taomlar</div>
          <div className="menu-header__actions">
            <Button
              size="sm"
              variant="secondary"
              className="menu-action-btn"
              onClick={handleRefresh}
            >
              Qayta yuklash
            </Button>
            <Button size="sm" className="menu-action-btn" onClick={handleNewItem}>
              + Yangi taom
            </Button>
          </div>
        </div>
        {notice && (
          <Card>
            <div style={{ color: 'var(--ui-success)', fontWeight: 600 }}>
              {notice}
            </div>
          </Card>
        )}
        {error && (
          <Card>
            <div className="ui-error">{error}</div>
          </Card>
        )}
        <div className="menu-filters">
          <div className="menu-filter-field">
            <label className="ui-label" htmlFor="menu-category-filter">
              Kategoriyalar
            </label>
            <select
              id="menu-category-filter"
              className="ui-input"
              value={selectedCategoryId}
              onChange={(event) => setSelectedCategoryId(event.target.value)}
              disabled={isLoadingCategories}
            >
              <option value="">
                {isLoadingCategories ? 'Yuklanmoqda...' : 'Barcha kategoriyalar'}
              </option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="menu-filter-field menu-filter-field--search">
            <Input
              label="Taom nomi bo'yicha"
              placeholder="Taom nomi bo'yicha"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
        <Card>
          <div className="menu-panel">
            {isLoadingItems && (
              <div className="menu-items-list">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} height={48} />
                ))}
              </div>
            )}
            {showEmptyState && (
              <div className="menu-empty">
                <div className="menu-empty__title">Hali taomlar yo'q</div>
                <div className="menu-empty__desc">
                  Yangi taom qo'shish uchun yuqoridagi tugmani bosing.
                </div>
                <div className="menu-empty__action">
                  <Button size="sm" className="menu-action-btn" onClick={handleNewItem}>
                    + Yangi taom
                  </Button>
                </div>
              </div>
            )}
            {!isLoadingItems && !showEmptyState && filteredItems.length > 0 && (
              <div className="menu-items-list">
                {filteredItems.map((item) => (
                  <div key={item.id} className="menu-item-row">
                    <div className="menu-item-row__info">
                      <img
                        src={resolveAssetUrl(item.imageUrl, item.imageKey)}
                        alt={item.name}
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.onerror = null;
                          event.currentTarget.src = '/placeholder.png';
                        }}
                        className="menu-item-row__image"
                      />
                      <div className="menu-item-row__text">
                        <div className="menu-item-row__name">{item.name}</div>
                        {item.description && (
                          <div className="menu-item-row__desc">
                            {item.description}
                          </div>
                        )}
                      </div>
                    </div>
                      <div className="menu-item-row__meta">
                        <div className="menu-item-row__price">
                          {formatPrice(item.price)}
                        </div>
                        <Badge variant={item.isActive ? 'success' : 'neutral'}>
                          {item.isActive ? 'Aktiv' : 'Yashirin'}
                        </Badge>
                      </div>
                      <div className="menu-item-row__actions">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="menu-item-action"
                          onClick={() => openItemEdit(item)}
                        >
                          Tahrirlash
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="menu-item-action menu-item-action--danger"
                          onClick={() => setDeleteItemTarget(item)}
                        >
                          O'chirish
                        </Button>
                      </div>
                    </div>
                ))}
              </div>
            )}
          </div>
        </Card>
        <MenuItemFormModal
          open={itemFormOpen}
          mode="edit"
          categories={categories}
          initialItem={editingItem}
          isSubmitting={isSavingItem}
          onClose={() => {
            if (isSavingItem) {
              return;
            }
            setItemFormOpen(false);
            setEditingItem(null);
          }}
          onUpload={(file) => uploadMenuImage(scope, file)}
          onSubmit={handleItemSubmit}
        />
        <MenuConfirmModal
          open={Boolean(deleteItemTarget)}
          title="Taomni o'chirish?"
          message="Bu amal taomni butunlay o'chiradi. Davom etamizmi?"
          isLoading={isDeletingItem}
          onCancel={() => !isDeletingItem && setDeleteItemTarget(null)}
          onConfirm={handleItemDelete}
        />
      </div>
    </AdminLayout>
  );
};

export default MenuPage;
