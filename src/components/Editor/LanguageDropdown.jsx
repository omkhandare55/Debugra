import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import FileIcon from '../Icons/FileIcon';
import { LANGUAGES } from '../../utils/languageConfig';
import { LANG_FILE_NAMES } from '../../config/constants';

export default function LanguageDropdown({ value, onChange, disabled }) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, minWidth: 180 });
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const activeLang = LANGUAGES[value] || LANGUAGES.python;

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 4,
      left: rect.left,
      minWidth: Math.max(rect.width, 180),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMenuPosition();

    function handleClickOutside(event) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target) &&
        (!menuRef.current || !menuRef.current.contains(event.target))
      ) {
        setIsOpen(false);
      }
    }

    function handleScrollOrResize() {
      updateMenuPosition();
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updateMenuPosition]);

  const handleSelect = (key) => {
    if (disabled) return;
    onChange(key);
    setIsOpen(false);
  };

  return (
    <div className="lang-dropdown" ref={dropdownRef}>
      <button
        ref={triggerRef}
        type="button"
        className="lang-dropdown-trigger"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <span className="lang-dropdown-trigger-content">
          <FileIcon filename={LANG_FILE_NAMES[value] || 'main.txt'} size={15} />
          <span className="lang-name">{activeLang.name}</span>
        </span>
        <ChevronDown size={14} className={`lang-dropdown-chevron ${isOpen ? 'open' : ''}`} />
      </button>

      {isOpen &&
        !disabled &&
        createPortal(
          <ul
            ref={menuRef}
            className="lang-dropdown-menu"
            role="listbox"
            style={{
              position: 'fixed',
              top: `${menuPos.top}px`,
              left: `${menuPos.left}px`,
              minWidth: `${menuPos.minWidth}px`,
              zIndex: 1000,
              margin: 0,
            }}
          >
            {Object.entries(LANGUAGES).map(([key, lang]) => {
              const isSelected = key === value;
              return (
                <li
                  key={key}
                  role="option"
                  aria-selected={isSelected}
                  className={`lang-dropdown-item ${isSelected ? 'active' : ''}`}
                  onClick={() => handleSelect(key)}
                >
                  <span className="lang-dropdown-item-content">
                    <FileIcon filename={LANG_FILE_NAMES[key] || 'main.txt'} size={15} />
                    <span className="lang-item-name">{lang.name}</span>
                  </span>
                  {isSelected && <Check size={13} className="lang-item-check" />}
                </li>
              );
            })}
          </ul>,
          document.body
        )}
    </div>
  );
}
