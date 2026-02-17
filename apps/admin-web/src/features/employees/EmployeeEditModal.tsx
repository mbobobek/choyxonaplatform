import Input from '../../components/ui/Input';
import Modal from '../../components/ui/Modal';
import type { EmployeeCategory } from '../../api/employeeCategories';

interface EmployeeEditModalProps {
  open: boolean;
  isSavingEdit: boolean;
  editName: string;
  editPhone: string;
  editCategoryId: string;
  editPositionTitle: string;
  editIsActive: boolean;
  isLoadingCategories: boolean;
  categories: EmployeeCategory[];
  showEditNameError: boolean;
  editNameError: string | null;
  editPhoneError: string | null;
  showEditPhoneError: boolean;
  editPhoneValidationError: string | null;
  editCategoryError: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onEditNameChange: (value: string) => void;
  onEditNameBlur: () => void;
  onEditPhoneChange: (value: string) => void;
  onEditPhoneBlur: () => void;
  onEditCategoryIdChange: (value: string) => void;
  onEditPositionTitleChange: (value: string) => void;
  onEditIsActiveChange: (isActive: boolean) => void;
}

const EmployeeEditModal = ({
  open,
  isSavingEdit,
  editName,
  editPhone,
  editCategoryId,
  editPositionTitle,
  editIsActive,
  isLoadingCategories,
  categories,
  showEditNameError,
  editNameError,
  editPhoneError,
  showEditPhoneError,
  editPhoneValidationError,
  editCategoryError,
  onClose,
  onConfirm,
  onEditNameChange,
  onEditNameBlur,
  onEditPhoneChange,
  onEditPhoneBlur,
  onEditCategoryIdChange,
  onEditPositionTitleChange,
  onEditIsActiveChange,
}: EmployeeEditModalProps) => {
  return (
    <Modal
      open={open}
      title="Xodimni tahrirlash"
      onClose={onClose}
      onConfirm={onConfirm}
      confirmLabel="Saqlash"
      cancelLabel="Bekor qilish"
      confirmLoading={isSavingEdit}
    >
      <Input
        label="Ism va familiya"
        placeholder="Masalan: Ali Valiyev"
        value={editName}
        onChange={(event) => onEditNameChange(event.target.value)}
        onBlur={onEditNameBlur}
        errorText={showEditNameError ? editNameError ?? undefined : undefined}
      />
      <Input
        label="Telefon"
        placeholder="+998 90 123 45 67"
        value={editPhone}
        onChange={(event) => onEditPhoneChange(event.target.value)}
        onBlur={onEditPhoneBlur}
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
          onChange={(event) => onEditCategoryIdChange(event.target.value)}
          disabled={isLoadingCategories || categories.length === 0}
        >
          <option value="">{isLoadingCategories ? 'Yuklanmoqda...' : 'Tanlang'}</option>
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
        onChange={(event) => onEditPositionTitleChange(event.target.value)}
      />
      <div className="ui-field">
        <label className="ui-label" htmlFor="edit-employee-status">
          Holat
        </label>
        <select
          id="edit-employee-status"
          className="ui-input"
          value={editIsActive ? 'active' : 'inactive'}
          onChange={(event) => onEditIsActiveChange(event.target.value === 'active')}
        >
          <option value="active">Aktiv</option>
          <option value="inactive">Noaktiv</option>
        </select>
      </div>
      {/* TODO(employees): permissions and analytics fields will be added later. */}
    </Modal>
  );
};

export default EmployeeEditModal;
