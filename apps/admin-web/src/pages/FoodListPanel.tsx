import React from 'react';
import type { MenuItem } from '../api/menu';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import { resolveAssetUrl } from '../utils/resolveAssetUrl';

export interface FoodListPanelProps {
  items: MenuItem[];
  filteredItems: MenuItem[];
  isLoading: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  selectedCategoryName: string;
  hasCategories: boolean;
  hasSelection: boolean;
  onEditItem: (item: MenuItem) => void;
  onDeleteItem: (item: MenuItem) => void;
  onCreateItem: () => void;
  onCreateCategory: () => void;
}

const formatPrice = (price?: number | null) => {
  if (typeof price === 'number') {
    return `${price.toLocaleString('uz-UZ')} so'm`;
  }
  return "Narx yo'q";
};

const FoodListPanel: React.FC<FoodListPanelProps> = ({
  items,
  filteredItems,
  isLoading,
  query,
  onQueryChange,
  selectedCategoryName,
  hasCategories,
  hasSelection,
  onEditItem,
  onDeleteItem,
  onCreateItem,
  onCreateCategory,
}) => {
  return (
    <Card>
      <div className="menu-food-header">
        <div className="menu-food-title">{selectedCategoryName}</div>
        <div className="menu-compact-input" style={{ minWidth: '200px' }}>
          <Input
            placeholder="Taom nomi bo'yicha"
            aria-label="Taom qidirish"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            disabled={!hasCategories}
          />
        </div>
      </div>
      {isLoading && (
        <div style={{ display: 'grid', gap: '8px' }}>
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} height={44} />
          ))}
        </div>
      )}
      {!isLoading && !hasCategories && (
        <div className="menu-empty">
          <div className="menu-empty__title">Kategoriyalar yo'q</div>
          <div className="menu-empty__desc">
            Taom qo'shish uchun avval kategoriya yarating.
          </div>
          <Button size="sm" variant="secondary" onClick={onCreateCategory}>
            Yangi kategoriya
          </Button>
        </div>
      )}
      {!isLoading && hasCategories && !hasSelection && (
        <div className="menu-empty">
          <div className="menu-empty__title">Kategoriya tanlang</div>
          <div className="menu-empty__desc">
            Taomlarni ko'rish uchun kategoriyani tanlang.
          </div>
        </div>
      )}
      {!isLoading && hasCategories && hasSelection && items.length === 0 && (
        <div className="menu-empty">
          <div className="menu-empty__title">Hali taomlar yo'q</div>
          <div className="menu-empty__desc">
            Shu kategoriyaga yangi taom qo'shing.
          </div>
          <Button size="sm" onClick={onCreateItem}>
            Yangi taom
          </Button>
        </div>
      )}
      {!isLoading && filteredItems.length === 0 && items.length > 0 && (
        <div className="menu-empty">
          <div className="menu-empty__title">Taom topilmadi</div>
          <div className="menu-empty__desc">
            Boshqa kalit so'z bilan qidirib ko'ring.
          </div>
        </div>
      )}
      {!isLoading && filteredItems.length > 0 && (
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
                    <div className="menu-item-row__desc">{item.description}</div>
                  )}
                </div>
              </div>
              <div className="menu-item-row__meta">
                <div className="menu-item-row__price">{formatPrice(item.price)}</div>
                <Badge variant={item.isActive ? 'success' : 'neutral'}>
                  {item.isActive ? 'Aktiv' : 'Yashirin'}
                </Badge>
              </div>
              <div className="menu-item-row__actions">
                <Button
                  size="sm"
                  variant="ghost"
                  className="menu-item-action"
                  onClick={() => onEditItem(item)}
                >
                  Tahrirlash
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="menu-item-action menu-item-action--danger"
                  onClick={() => onDeleteItem(item)}
                >
                  O'chirish
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

export default FoodListPanel;
