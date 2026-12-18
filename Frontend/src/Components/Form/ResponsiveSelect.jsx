import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import SearchableSelect from './SearchableSelect';
import MobileSelectSheet from './MobileSelectSheet';
import { filterSelectOptions, normalizeSelectOptions } from './selectOptions';

const MOBILE_QUERY = '(max-width: 767px)';

function getInitialMobileMatch() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(MOBILE_QUERY).matches;
}

export default function ResponsiveSelect({
  ref,
  id,
  name,
  label = '',
  sheetTitle = '',
  value = '',
  options = [],
  placeholder = 'Select an option',
  searchPlaceholder = 'Search…',
  emptyMessage = 'No matching options found.',
  searchable = true,
  disabled = false,
  loading = false,
  required = false,
  error = '',
  leadingIcon: LeadingIcon = null,
  onChange,
  onBlur,
  'aria-describedby': ariaDescribedBy,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isMobile, setIsMobile] = useState(getInitialMobileMatch);

  const internalTriggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const listRef = useRef(null);
  const listboxId = useId();

  const setTriggerRef = useCallback((node) => {
    internalTriggerRef.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  }, [ref]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia(MOBILE_QUERY);
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const normalizedOptions = useMemo(() => normalizeSelectOptions(options), [options]);
  const filteredOptions = useMemo(
    () => filterSelectOptions(normalizedOptions, query),
    [normalizedOptions, query],
  );
  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === value) || null,
    [normalizedOptions, value],
  );

  const closeMenu = useCallback((restoreFocus = true) => {
    if (restoreFocus) {
      internalTriggerRef.current?.focus({ preventScroll: true });
    }
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
    onBlur?.();
  }, [onBlur]);

  const openMenu = useCallback(() => {
    if (disabled) return;
    setQuery('');
    const selectedIdx = normalizedOptions.findIndex((opt) => opt.value === value && !opt.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    setOpen(true);
  }, [disabled, normalizedOptions, value]);

  // Focus search input and reveal selected option on open
  useEffect(() => {
    if (!open) return undefined;
    const raf = requestAnimationFrame(() => {
      if (searchable) {
        searchInputRef.current?.focus({ preventScroll: true });
      }
      const selectedNode = listRef.current?.querySelector('[aria-selected="true"]');
      selectedNode?.scrollIntoView?.({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, searchable, isMobile]);

  const handleQueryChange = (nextQuery) => {
    setQuery(nextQuery);
    const nextFiltered = filterSelectOptions(normalizedOptions, nextQuery);
    const selectedIdx = nextFiltered.findIndex((opt) => opt.value === value && !opt.disabled);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : nextFiltered.length > 0 ? 0 : -1);
  };

  const handleSelect = (option) => {
    onChange?.({
      target: {
        name: name || '',
        value: option.value,
      },
      value: option.value,
      option,
    });
    closeMenu(true);
  };

  const moveIndex = (step) => {
    if (!filteredOptions.length) return;
    let cursor = activeIndex;
    for (let i = 0; i < filteredOptions.length; i += 1) {
      cursor = (cursor + step + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[cursor].disabled) {
        setActiveIndex(cursor);
        const node = document.getElementById(`${listboxId}-opt-${cursor}`);
        node?.scrollIntoView?.({ block: 'nearest' });
        return;
      }
    }
  };

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      moveIndex(1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      moveIndex(-1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      const first = filteredOptions.findIndex((opt) => !opt.disabled);
      if (first >= 0) {
        setActiveIndex(first);
        document.getElementById(`${listboxId}-opt-${first}`)?.scrollIntoView?.({ block: 'nearest' });
      }
    } else if (event.key === 'End') {
      event.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i -= 1) {
        if (!filteredOptions[i].disabled) {
          setActiveIndex(i);
          document.getElementById(`${listboxId}-opt-${i}`)?.scrollIntoView?.({ block: 'nearest' });
          break;
        }
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const targetOption = filteredOptions[activeIndex];
      if (targetOption && !targetOption.disabled) {
        handleSelect(targetOption);
      }
    }
  };

  const describedBy = [ariaDescribedBy, error && id ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ') || undefined;

  const displayText = loading
    ? 'Loading options…'
    : selectedOption
      ? selectedOption.label
      : placeholder;

  const Surface = isMobile ? MobileSelectSheet : SearchableSelect;

  return (
    <div className={['zp-responsive-select', error ? 'is-invalid' : '', className].filter(Boolean).join(' ')}>
      <button
        ref={setTriggerRef}
        id={id}
        type="button"
        className={[
          'zp-select-trigger',
          !selectedOption ? 'is-placeholder' : '',
          open ? 'is-open' : '',
          error ? 'is-invalid' : '',
        ].filter(Boolean).join(' ')}
        disabled={disabled}
        aria-haspopup={isMobile ? 'dialog' : 'listbox'}
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-required={required || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        title={selectedOption ? selectedOption.label : undefined}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (!open) openMenu();
          }
        }}
      >
        {LeadingIcon && (
          <LeadingIcon size={20} strokeWidth={2} className="zp-select-leading-icon" aria-hidden="true" />
        )}
        <span className="zp-select-trigger-value">{displayText}</span>
        <ChevronDown
          size={18}
          strokeWidth={2}
          className={['zp-select-chevron', open ? 'is-rotated' : ''].filter(Boolean).join(' ')}
          aria-hidden="true"
        />
      </button>

      {name && <input type="hidden" name={name} value={value} />}

      <Surface
        open={open}
        triggerRef={internalTriggerRef}
        listboxId={listboxId}
        label={label}
        sheetTitle={sheetTitle || label}
        options={filteredOptions}
        value={value}
        query={query}
        onQueryChange={handleQueryChange}
        searchPlaceholder={searchPlaceholder}
        searchable={searchable}
        activeIndex={activeIndex}
        onHoverIndex={setActiveIndex}
        onSelect={handleSelect}
        onClose={closeMenu}
        onKeyDown={handleSearchKeyDown}
        searchInputRef={searchInputRef}
        listRef={listRef}
        loading={loading}
        emptyMessage={emptyMessage}
      />
    </div>
  );
}
