import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react';

export interface DropdownMenuItem {
  id: string;
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface DropdownMenuProps {
  items: DropdownMenuItem[];
  trigger: (props: {
    ref: Ref<HTMLButtonElement>;
    onClick: () => void;
    'aria-haspopup': 'menu';
    'aria-expanded': boolean;
  }) => ReactNode;
  align?: 'left' | 'right';
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  minWidth?: number;
}

const DropdownMenu = ({
  items,
  trigger,
  align = 'right',
  open,
  onOpenChange,
  minWidth = 160,
}: DropdownMenuProps) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, right: 0 });
  const isControlled = typeof open === 'boolean';
  const isOpen = isControlled ? (open as boolean) : internalOpen;

  const setOpen = (next: boolean) => {
    if (!isControlled) {
      setInternalOpen(next);
    }
    if (onOpenChange) {
      onOpenChange(next);
    }
  };

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    const top = Math.round(rect.bottom + 8);
    const left = Math.round(rect.left);
    const right = Math.round(window.innerWidth - rect.right);
    setPosition({ top, left, right });
  }, [isOpen, align]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const handleToggle = () => setOpen(!isOpen);
  const handleSelect = (item: DropdownMenuItem) => {
    item.onSelect();
    setOpen(false);
  };

  const menuStyle: CSSProperties = {
    position: 'fixed',
    top: position.top,
    minWidth,
    left: align === 'left' ? position.left : undefined,
    right: align === 'right' ? position.right : undefined,
  };

  return (
    <>
      {trigger({
        ref: triggerRef,
        onClick: handleToggle,
        'aria-haspopup': 'menu',
        'aria-expanded': isOpen,
      })}
      {isOpen && (
        <div className="ui-dropdown" style={menuStyle} ref={menuRef} role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="ui-dropdown__item"
              role="menuitem"
              onClick={() => handleSelect(item)}
              disabled={item.disabled}
            >
              {item.icon && <span className="ui-dropdown__icon">{item.icon}</span>}
              <span className="ui-dropdown__label">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
};

export default DropdownMenu;
