import { AlertCircle, BadgeCheck, Check, Pencil, Plus } from 'lucide-react';

export function AccountVerificationBadge({ verified, showUnknown = false }) {
  if (verified === true) {
    return (
      <span className="account-verified-badge">
        <BadgeCheck size={14} aria-hidden="true" />
        Verified
      </span>
    );
  }
  if (verified === false) {
    return (
      <span className="account-unverified-badge">
        <AlertCircle size={14} aria-hidden="true" />
        Unverified
      </span>
    );
  }
  if (!showUnknown) {
    return null;
  }
  return <span className="account-neutral-badge">Status unavailable</span>;
}

export function AccountSectionHeader({
  mode = 'readonly',
  title,
  subtitle = '',
  icon: Icon = null,
  editLabel = '',
  onEdit = null,
  editDisabled = false,
  compact = false,
}) {
  if (mode === 'edit') {
    return (
      <header className={compact ? 'account-edit-header is-compact' : 'account-edit-header'}>
        {Icon && (
          <span className="account-edit-icon" aria-hidden="true">
            <Icon size={20} />
          </span>
        )}
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </header>
    );
  }

  return (
    <header className="account-profile-readonly-header">
      <div className="account-profile-readonly-title">
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {onEdit && editLabel && (
        <button
          type="button"
          className="account-edit"
          disabled={editDisabled}
          onClick={onEdit}
        >
          <Pencil size={16} aria-hidden="true" />
          {editLabel}
        </button>
      )}
    </header>
  );
}

export function AccountInfoGrid({ items, loading = false, className = '' }) {
  return (
    <dl className={className ? `account-profile-info-grid ${className}` : 'account-profile-info-grid'}>
      {items.map(({ key, label, value, icon: Icon, trailing = null, fullWidth = false }) => {
        const displayNode = value || (
          loading
            ? <span className="account-field-loading">Loading…</span>
            : <span className="account-field-muted">Not provided</span>
        );

        return (
          <div
            key={key || label}
            className={fullWidth ? 'account-profile-info-item account-field-full' : 'account-profile-info-item'}
          >
            {Icon && (
              <span className="account-profile-info-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
            )}
            <div className="account-profile-info-content">
              <dt>{label}</dt>
              {trailing ? (
                <dd className="account-readonly-value">
                  <span>{displayNode}</span>
                  {trailing}
                </dd>
              ) : (
                <dd>{displayNode}</dd>
              )}
            </div>
          </div>
        );
      })}
    </dl>
  );
}

export function AccountEmptyState({
  icon: Icon = null,
  title = '',
  description,
  actionLabel = '',
  onAction = null,
  actionDisabled = false,
  className = '',
}) {
  return (
    <div className={className ? `account-empty-state ${className}` : 'account-empty-state'}>
      {Icon && (
        <span className="account-edit-icon" aria-hidden="true">
          <Icon size={20} />
        </span>
      )}
      {title && <h3>{title}</h3>}
      {description && <p>{description}</p>}
      {onAction && actionLabel && (
        <button
          type="button"
          className="account-save account-empty-cta"
          disabled={actionDisabled}
          onClick={onAction}
        >
          <Plus size={16} aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
      )}
    </div>
  );
}

export function AccountFormActions({
  onCancel,
  cancelLabel = 'Cancel',
  cancelDisabled = false,
  submitLabel,
  savingLabel = 'Saving...',
  saving = false,
  submitDisabled = false,
  submitIcon: SubmitIcon = Check,
  submitClassName = 'account-save',
  submitDescribedBy = undefined,
}) {
  return (
    <div className="account-form-actions">
      <button
        type="button"
        className="account-cancel"
        disabled={cancelDisabled || saving}
        onClick={onCancel}
      >
        {cancelLabel}
      </button>
      <button
        type="submit"
        className={submitClassName}
        disabled={saving || submitDisabled}
        aria-busy={saving}
        aria-describedby={submitDescribedBy}
      >
        {saving ? <MotionArtwork kind="account" size={20} /> : SubmitIcon && <SubmitIcon size={18} aria-hidden="true" />}
        <span>{saving ? savingLabel : submitLabel}</span>
      </button>
    </div>
  );
}
import { MotionArtwork } from '../../Components/Loading/LoadingFeedback';
