import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Eye, Trash2, Upload, X } from 'lucide-react';
import AffiliateDialog from '../../Pages/Dashboard/components/AffiliateDialog';
import {
  classifyPhotoError,
  removeProfilePhoto,
  saveProfilePhoto,
  syncLocalPhotoToBackend,
  useProfilePhotoState,
  validatePhotoFile,
} from './profilePhotoService';
import { MotionArtwork } from '../Loading/LoadingFeedback';
import './profile-photo.css';

const TOAST_DURATION_MS = 3000;
const assets = import.meta.glob('../../assets/profile/*.svg', { query: '?url', import: 'default', eager: true });

export function ProfileArtwork({ name, size = 64 }) {
  return <img className="profile-artwork" src={assets[`../../assets/profile/${name}.svg`]} alt="" aria-hidden="true" width={size} height={size} />;
}

function rectsOverlap(a, b, pad = 4) {
  if (!a || !b) return false;
  return a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
}

function computeMenuPlacement(triggerEl, menuEl, itemCount) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 12;
  const gap = 10;
  const width = Math.min(198, vw - margin * 2);
  const measuredHeight = menuEl?.offsetHeight || (itemCount === 3 ? 152 : 56);
  const avatarWrap = triggerEl.closest('.account-card-avatar-wrap') || triggerEl;
  const card = triggerEl.closest('.account-member-card');
  const page = triggerEl.closest('.my-account-page');
  const contact = card?.querySelector('.account-card-contact');
  const tabs = page?.querySelector('.account-tabs');
  const header = document.querySelector('.af-header');

  const tr = avatarWrap.getBoundingClientRect();
  const cr = card?.getBoundingClientRect();
  const contactRect = contact?.getBoundingClientRect();
  const tabsRect = tabs?.getBoundingClientRect();
  const headerBottom = header ? Math.max(margin, header.getBoundingClientRect().bottom + 8) : margin;
  const safeBottom = Math.min(vh - margin, tabsRect ? tabsRect.top - 8 : vh - margin);

  const isValid = (left, top, { checkCard = false } = {}) => {
    const rect = { left, top, right: left + width, bottom: top + measuredHeight };
    if (rect.left < margin || rect.right > vw - margin || rect.top < headerBottom || rect.bottom > safeBottom) return false;
    if (checkCard && cr && (rect.left < cr.left + 8 || rect.right > cr.right - 8)) return false;
    if (rectsOverlap(rect, contactRect, 4)) return false;
    if (rectsOverlap(rect, tabsRect, 4)) return false;
    return true;
  };

  // On compact mobile viewports where left/above cannot safely clear card text, use a bottom sheet.
  if (vw <= 600) {
    return { placement: 'sheet', style: undefined };
  }

  // 1. Preferred: left-start beside the avatar control (aligned to top, or gently lifted to clear contact row).
  const leftX = tr.left - width - gap;
  const leftCandidates = [
    tr.top,
    contactRect ? contactRect.top - measuredHeight - 8 : tr.top,
    cr ? cr.top + 8 : tr.top,
  ];
  for (const y of leftCandidates) {
    if (isValid(leftX, y, { checkCard: true })) {
      return { placement: 'left', style: { left: Math.round(leftX), top: Math.round(y), width } };
    }
  }

  // 2. Fallback: above the avatar, right-aligned.
  const aboveX = Math.max(margin, Math.min(tr.right - width, vw - width - margin));
  const aboveY = tr.top - measuredHeight - gap;
  if (isValid(aboveX, aboveY)) {
    return { placement: 'top', style: { left: Math.round(aboveX), top: Math.round(aboveY), width } };
  }

  // 3. Final fallback: left of avatar clamped above tabs (even if card contact starts below it on tight tablets).
  if (leftX >= margin && cr && tr.top >= headerBottom) {
    const clampedTop = Math.max(headerBottom, Math.min(cr.top + 8, safeBottom - measuredHeight));
    if (clampedTop + measuredHeight <= safeBottom) {
      return { placement: 'left', style: { left: Math.round(leftX), top: Math.round(clampedTop), width } };
    }
  }

  // 4. Safe fallback when no non-overlapping anchor fits.
  return { placement: 'sheet', style: undefined };
}

export default function ProfilePhotoControl({ disabled = false }) {
  const photoState = useProfilePhotoState();
  const photo = photoState.url;
  const [open, setOpen] = useState(false);
  const [menuLayout, setMenuLayout] = useState(null);
  const [mode, setMode] = useState('');
  const [toast, setToast] = useState(null);
  const trigger = useRef(null), menu = useRef(null), toastTimer = useRef(null), toastSeq = useRef(0);
  const id = useId();
  const actions = photo
    ? [['view', 'View photo', Eye], ['upload', 'Change photo', Upload], ['remove', 'Remove photo', Trash2]]
    : [['upload', 'Upload photo', Upload]];

  const clearToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
      toastTimer.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback(({ title, description }) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, title, description });
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null;
      setToast(null);
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      if (!trigger.current) return;
      setMenuLayout(computeMenuPlacement(trigger.current, menu.current, actions.length));
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, actions.length]);

  useEffect(() => {
    if (!open) return undefined;
    const raf = requestAnimationFrame(() => menu.current?.querySelector('button')?.focus());
    const outside = e => { if (!menu.current?.contains(e.target) && !trigger.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => { cancelAnimationFrame(raf); document.removeEventListener('pointerdown', outside); };
  }, [open]);

  const dismiss = () => { setOpen(false); trigger.current?.focus({ preventScroll: true }); };
  const handleCompleted = (notice) => {
    setMode('');
    showToast(notice);
  };

  return <>
    <button ref={trigger} type="button" className="account-photo-trigger" aria-label="Change profile photo" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled}
      onClick={() => setOpen(v => !v)} onKeyDown={e => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setOpen(true); } }}>
      <span className="account-photo-trigger-badge" aria-hidden="true"><Camera size={18} strokeWidth={2.2} /></span>
    </button>
    {open && createPortal(
      <>
        {menuLayout?.placement === 'sheet' && (
          <div className="profile-photo-sheet-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
        )}
        <div
          ref={menu}
          id={id}
          role="menu"
          aria-label="Profile photo options"
          data-placement={menuLayout?.placement || 'left'}
          className={`profile-photo-menu${menuLayout?.placement === 'sheet' ? ' is-sheet' : ''}`}
          style={menuLayout ? menuLayout.style : { visibility: 'hidden' }}
          onKeyDown={e => {
            const items = [...menu.current.querySelectorAll('button')], index = items.indexOf(document.activeElement);
            if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
            if (e.key === 'Tab') dismiss();
            const next = e.key === 'ArrowDown' ? (index + 1) % items.length : e.key === 'ArrowUp' ? (index - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null;
            if (next !== null) { e.preventDefault(); items[next].focus(); }
          }}
        >
          {actions.map(([value, label, Icon]) => (
            <div key={value} className={value === 'remove' ? 'profile-photo-menu-danger-wrap' : undefined}>
              {value === 'remove' && <div className="profile-photo-menu-divider" role="separator" />}
              <button
                role="menuitem"
                type="button"
                className={value === 'remove' ? 'is-danger' : undefined}
                onClick={() => { setOpen(false); setMode(value); }}
              >
                <Icon size={19} strokeWidth={2.2} aria-hidden="true" />
                <span>{label}</span>
              </button>
            </div>
          ))}
        </div>
      </>,
      document.body,
    )}
    {mode && <PhotoDialog mode={mode} photoState={photoState} restoreFocusTo={trigger} onClose={() => setMode('')} onComplete={handleCompleted} />}
    {toast && createPortal(
      <div key={toast.id} className="af-toast profile-photo-toast" role="status" aria-live="polite" aria-atomic="true">
        <ProfileArtwork name="photo-saved" size={28} />
        <div className="profile-photo-toast-copy">
          <strong>{toast.title}</strong>
          <span>{toast.description}</span>
        </div>
        <button type="button" className="profile-photo-toast-dismiss" aria-label="Dismiss notification" onClick={clearToast}>
          <X size={16} strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>,
      document.body,
    )}
  </>;
}

function PhotoDialog({ mode, photoState, onClose, onComplete, restoreFocusTo }) {
  const { url: photo, mode: storageMode, localPhotoUrl, needsMigration, canEdit } = photoState;
  const isLocal = storageMode === 'local';
  const [selection, setSelection] = useState(null), [failedImage, setFailedImage] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const input = useRef(null), lock = useRef(false), mounted = useRef(true);
  const removing = mode === 'remove', viewing = mode === 'view';

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => () => { if (selection?.url) URL.revokeObjectURL(selection.url); }, [selection]);

  const candidate = selection?.url || (viewing ? photo : '') || (needsMigration && !selection ? localPhotoUrl : '');
  const submit = async () => {
    if (lock.current || !canEdit || (!removing && !selection?.file)) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const result = removing ? await removeProfilePhoto() : await saveProfilePhoto(selection?.file);
      if (!mounted.current) return;
      onComplete(
        removing
          ? { title: 'Profile photo removed', description: result.storage === 'local' ? 'Removed from this browser.' : 'Removed from your account.' }
          : { title: 'Profile photo updated', description: result.storage === 'local' ? 'Saved on this browser only.' : 'Saved to your account.' },
      );
    } catch (e) {
      if (mounted.current) setError(classifyPhotoError(e));
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const syncSavedLocal = async () => {
    if (lock.current || !needsMigration) return;
    lock.current = true; setBusy(true); setError('');
    try {
      await syncLocalPhotoToBackend();
      if (mounted.current) onComplete({ title: 'Profile photo updated', description: 'Synced to your account.' });
    } catch (e) {
      if (mounted.current) setError(classifyPhotoError(e));
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const showSelectionPreview = Boolean(candidate && failedImage !== candidate);
  const dialogTitle = removing ? 'Remove profile photo?' : 'Profile photo';

  return <AffiliateDialog title={dialogTitle} className="profile-photo-dialog" restoreFocusTo={restoreFocusTo} onClose={() => { if (!lock.current) onClose(); }} closeLabel={removing ? 'Close remove photo dialog' : 'Close profile photo'}>
    <div className="profile-photo-body" aria-busy={busy}>
      {removing ? (
        <>
          <span className="profile-photo-remove-art" aria-hidden="true">
            <ProfileArtwork name="remove-photo" size={72} />
          </span>
          <p className="profile-photo-status">
            {isLocal
              ? 'Your photo will be removed from this browser and replaced with the default avatar.'
              : 'Your photo will be removed from your account and replaced with the default avatar.'}
          </p>
        </>
      ) : (
        <>
          <div className={`profile-photo-preview${viewing ? ' is-viewing' : showSelectionPreview ? ' has-image' : ' is-empty'}`}>
            {showSelectionPreview
              ? <img src={candidate} alt={selection ? 'Selected profile photo preview' : (needsMigration ? 'Saved browser photo preview' : 'Saved profile photo')} onError={() => setFailedImage(candidate)} />
              : <ProfileArtwork name={candidate ? 'photo-preview' : 'upload-photo'} size={92} />}
          </div>
          {!viewing && <>
            <input ref={input} className="profile-photo-file-input" hidden tabIndex={-1} aria-hidden="true" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
              const file = e.target.files?.[0]; e.target.value = ''; if (!file) return;
              const invalid = validatePhotoFile(file);
              setError(invalid);
              setSelection(invalid ? null : { file, url: URL.createObjectURL(file) });
            }} />
            <button type="button" className="profile-photo-button is-choose" onClick={() => input.current?.click()} disabled={busy || !canEdit}>
              <Upload size={18} strokeWidth={2.2} aria-hidden="true" />
              {selection ? 'Change photo' : 'Choose photo'}
            </button>
            {selection?.file?.name && <p className="profile-photo-filename" title={selection.file.name}>{selection.file.name}</p>}
            <p className="profile-photo-guidance">JPG, PNG or WebP · Maximum 5 MB</p>
            {isLocal && <p className="profile-photo-local-note">Your photo is saved on this browser only.</p>}
            {needsMigration && !selection && <div className="profile-photo-sync-note">
              <p>A photo is saved on this browser. Sync it to your account?</p>
              <button type="button" className="profile-photo-button" disabled={busy} onClick={syncSavedLocal}>Sync to account</button>
            </div>}
          </>}
        </>
      )}
      {error && <div className="profile-photo-error" role="alert"><ProfileArtwork name="photo-error" size={32} /><p>{error}</p></div>}
    </div>
    <div className="profile-photo-actions">
      <button type="button" className="profile-photo-button" disabled={busy} onClick={onClose}>{viewing ? 'Close' : 'Cancel'}</button>
      {!viewing && <button type="button" className={`profile-photo-button is-primary${removing ? ' is-destructive' : ''}`} disabled={busy || !canEdit || (!removing && (!selection || Boolean(validatePhotoFile(selection.file))))} aria-busy={busy} onClick={submit}>
        {busy ? removing ? <MotionArtwork kind="spinner" size={18} /> : <ProfileArtwork name="upload-pending" size={18} /> : null}
        {busy ? removing ? 'Removing…' : 'Saving…' : removing ? 'Remove photo' : 'Save photo'}
      </button>}
    </div>
  </AffiliateDialog>;
}
