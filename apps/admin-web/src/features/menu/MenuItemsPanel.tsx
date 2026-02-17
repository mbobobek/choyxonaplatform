import type { MenuCategory, MenuItem } from '../../api/menu';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Skeleton from '../../components/ui/Skeleton';
import { resolveAssetUrl } from '../../utils/resolveAssetUrl';

interface MenuItemsPanelProps {
  selectedCategoryId: string;
  isLoadingCategories: boolean;
  categories: MenuCategory[];
  query: string;
  isLoadingItems: boolean;
  showEmptyState: boolean;
  filteredItems: MenuItem[];
  formatPrice: (price?: number | null) => string;
  onSelectedCategoryIdChange: (value: string) => void;
  onQueryChange: (value: string) => void;
  onNewItem: () => void;
  onEditItem: (item: MenuItem) => void;
  onDeleteItem: (item: MenuItem) => void;
}

const MenuItemsPanel = ({
  selectedCategoryId,
  isLoadingCategories,
  categories,
  query,
  isLoadingItems,
  showEmptyState,
  filteredItems,
  formatPrice,
  onSelectedCategoryIdChange,
  onQueryChange,
  onNewItem,
  onEditItem,
  onDeleteItem,
}: MenuItemsPanelProps) => {
  return (
    <>
      <div className="menu-filters">
        <div className="menu-filter-field">
          <label className="ui-label" htmlFor="menu-category-filter">
            Kategoriyalar
          </label>
          <select
            id="menu-category-filter"
            className="ui-input"
            value={selectedCategoryId}
            onChange={(event) => onSelectedCategoryIdChange(event.target.value)}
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
            onChange={(event) => onQueryChange(event.target.value)}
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
                <Button size="sm" className="menu-action-btn" onClick={onNewItem}>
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
        </div>
      </Card>
    </>
  );
};

export default MenuItemsPanel;
