import { Check, Search, X } from 'lucide-react';

export default function SelectOptionList({
  listboxId,
  label,
  options = [],
  value = '',
  query = '',
  onQueryChange,
  searchPlaceholder = 'Search…',
  searchable = true,
  activeIndex = -1,
  onHoverIndex,
  onSelect,
  onKeyDown,
  searchInputRef,
  listRef,
  loading = false,
  emptyMessage = 'No matching options found.',
}) {
  const activeOptionId = activeIndex >= 0 && options[activeIndex]
    ? `${listboxId}-opt-${activeIndex}`
    : undefined;

  return (
    <>
      {searchable && (
        <div className="zp-select-search">
          <Search size={18} strokeWidth={2} className="zp-select-search-icon" aria-hidden="true" />
          <input
            ref={searchInputRef}
            type="text"
            className="zp-select-search-input"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-label={`Search ${label || 'options'}`}
            placeholder={searchPlaceholder}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              className="zp-select-search-clear"
              aria-label="Clear search"
              onClick={() => {
                onQueryChange('');
                searchInputRef.current?.focus({ preventScroll: true });
              }}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={label || 'Options'}
        className="zp-select-options"
      >
        {loading ? (
          <div className="zp-select-status" role="status">
            Loading options…
          </div>
        ) : options.length === 0 ? (
          <div className="zp-select-empty" role="status">
            <p>{emptyMessage}</p>
            {query && (
              <button
                type="button"
                className="zp-select-reset-btn"
                onClick={() => {
                  onQueryChange('');
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            const optionClasses = [
              'zp-select-option',
              isSelected ? 'is-selected' : '',
              isActive ? 'is-active' : '',
              option.disabled ? 'is-disabled' : '',
            ].filter(Boolean).join(' ');

            return (
              <button
                key={option.value}
                id={`${listboxId}-opt-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                disabled={option.disabled}
                aria-selected={isSelected}
                className={optionClasses}
                data-value={option.value}
                onMouseEnter={() => onHoverIndex?.(index)}
                onClick={() => {
                  if (!option.disabled) onSelect(option);
                }}
              >
                <span className="zp-select-option-label" title={option.label}>
                  {option.label}
                </span>
                <span className="zp-select-option-check" aria-hidden="true">
                  {isSelected && <Check size={18} strokeWidth={2.25} />}
                </span>
              </button>
            );
          })
        )}
      </div>
    </>
  );
}
