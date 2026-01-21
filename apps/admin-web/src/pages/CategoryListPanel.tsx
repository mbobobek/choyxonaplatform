import React from 'react';
import type { MenuCategory } from '../api/menu';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Skeleton from '../components/ui/Skeleton';
import DropdownMenu from '../shared/ui/DropdownMenu';

export interface CategoryListPanelProps {
  categories: MenuCategory[];
  filteredCategories: MenuCategory[];
  selectedCategoryId: string;
  isLoading: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  onSelectCategory: (id: string) => void;
  onEditCategory: (category: MenuCategory) => void;
  onDeleteCategory: (category: MenuCategory) => void;
  onCreateCategory: () => void;
}

const CategoryListPanel: React.FC<CategoryListPanelProps> = ({
  categories,
  filteredCategories,
  selectedCategoryId,
  isLoading,
  query,
  onQueryChange,
  onSelectCategory,
  onEditCategory,
  onDeleteCategory,
  onCreateCategory,
}) => {
  const hasCategories = categories.length > 0;
  const selectCategories = filteredCategories.some(
    (category) => category.id === selectedCategoryId
  )
    ? filteredCategories
    : categories;

  return (
    <Card>
      <div className="menu-panel__header">
        <div className="menu-panel__title">Kategoriyalar</div>
      </div>
      <div className="menu-panel__controls">
        <div className="menu-compact-input">
          <Input
            placeholder="Kategoriya qidirish"
            aria-label="Kategoriya qidirish"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            disabled={!hasCategories && !isLoading}
          />
        </div>
        {hasCategories && (
          <div className="menu-category-select">
            <label className="ui-label" htmlFor="menu-category-select">
              Kategoriya
            </label>
            <select
              id="menu-category-select"
              className="ui-input"
              value={selectedCategoryId}
              onChange={(event) => onSelectCategory(event.target.value)}
            >
              {selectCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {isLoading && (
        <div style={{ display: 'grid', gap: '6px' }}>
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} height={36} />
          ))}
        </div>
      )}
      {!isLoading && !hasCategories && (
        <div className="menu-empty">
          <div className="menu-empty__title">Kategoriya yo'q</div>
          <div className="menu-empty__desc">Avval kategoriya yarating.</div>
          <Button size="sm" variant="secondary" onClick={onCreateCategory}>
            Yangi kategoriya
          </Button>
        </div>
      )}
      {!isLoading && hasCategories && filteredCategories.length === 0 && (
        <div className="menu-empty">
          <div className="menu-empty__title">Kategoriya topilmadi</div>
          <div className="menu-empty__desc">
            Qidiruvni tozalab qayta urinib ko'ring.
          </div>
        </div>
      )}
      {!isLoading && filteredCategories.length > 0 && (
        <ul className="menu-category-list">
          {filteredCategories.map((category) => {
            const isSelected = category.id === selectedCategoryId;
            return (
              <li
                key={category.id}
                className={`menu-category-row${isSelected ? ' is-selected' : ''}`}
                onClick={() => onSelectCategory(category.id)}
              >
                <div className="menu-category-row__info">
                  <div className="menu-category-row__name">{category.name}</div>
                  <Badge
                    variant={category.isActive ? 'success' : 'neutral'}
                    className="menu-category-row__status"
                  >
                    {category.isActive ? 'Aktiv' : 'Yashirin'}
                  </Badge>
                </div>
                <DropdownMenu
                  align="right"
                  items={[
                    {
                      id: 'edit',
                      label: 'Tahrirlash',
                      onSelect: () => onEditCategory(category),
                    },
                    {
                      id: 'delete',
                      label: "O'chirish",
                      onSelect: () => onDeleteCategory(category),
                    },
                  ]}
                  trigger={({ ref, onClick, ...aria }) => (
                    <Button
                      ref={ref}
                      size="sm"
                      variant="ghost"
                      className="menu-row-action"
                      onClick={(event) => {
                        event.stopPropagation();
                        onClick();
                      }}
                      aria-label="Kategoriya amallari"
                      {...aria}
                    >
                      ...
                    </Button>
                  )}
                />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};

export default CategoryListPanel;
