import { useEffect, useRef, useState } from 'react';
import { CreditCard, Eye, EyeOff, Hash, Landmark, Lock, UserRound } from 'lucide-react';
import {
  AccountEmptyState,
  AccountFormActions,
  AccountInfoGrid,
  AccountSectionHeader,
  AccountVerificationBadge,
} from './AccountPrimitives';
import {
  hasSavedBankDetails,
  mapBankDetails,
  maskBankAccountNumber,
  validateBankDraft,
} from './bankValidation';

const EMPTY_BANK_DRAFT = {
  accountHolder: '',
  accountNumber: '',
  confirmAccountNumber: '',
  ifsc: '',
  bankName: '',
};

const BANK_FIELDS = [
  {
    name: 'accountHolder',
    label: 'Account Holder Name',
    placeholder: 'Name on your bank account',
    maxLength: 150,
    fullWidth: true,
  },
  {
    name: 'accountNumber',
    label: 'Bank Account Number',
    placeholder: 'Enter account number',
    maxLength: 255,
    sensitive: true,
  },
  {
    name: 'confirmAccountNumber',
    label: 'Confirm Bank Account Number',
    placeholder: 'Re-enter account number',
    maxLength: 255,
    sensitive: true,
  },
  {
    name: 'ifsc',
    label: 'IFSC Code',
    placeholder: 'Enter 11-character IFSC',
    maxLength: 11,
  },
  {
    name: 'bankName',
    label: 'Bank Name',
    placeholder: 'Enter bank name',
    maxLength: 150,
  },
];

/**
 * No bank route exists in the recovered backend. Do not invent a write path,
 * persist financial data in browser storage, log sensitive numbers, or simulate
 * a successful save/verification. Drafts exist only in component state while
 * editing and are cleared on Cancel or tab switch.
 */
export default function BankDetails({
  savedBankData = null,
  loading = false,
  loadError = '',
  onRetry = null,
  apiConnected = false,
  onSave = null,
} = {}) {
  const normalizedBank = mapBankDetails(savedBankData);
  const hasSavedBank = hasSavedBankDetails(normalizedBank);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(EMPTY_BANK_DRAFT);
  const [touched, setTouched] = useState({});
  const [visibility, setVisibility] = useState({ accountNumber: false, confirmAccountNumber: false });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRefs = useRef({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const errors = editing ? validateBankDraft(draft) : {};

  function startEditing() {
    setDraft(
      hasSavedBank
        ? {
            accountHolder: normalizedBank.accountHolder,
            accountNumber: '',
            confirmAccountNumber: '',
            ifsc: normalizedBank.ifsc,
            bankName: normalizedBank.bankName,
          }
        : { ...EMPTY_BANK_DRAFT },
    );
    setTouched({});
    setVisibility({ accountNumber: false, confirmAccountNumber: false });
    setNotice('');
    setEditing(true);
  }

  function change(name, value) {
    setDraft(current => ({
      ...current,
      [name]: name === 'ifsc' ? value.toUpperCase() : value,
    }));
    setNotice('');
  }

  function cancel() {
    setDraft({ ...EMPTY_BANK_DRAFT });
    setTouched({});
    setVisibility({ accountNumber: false, confirmAccountNumber: false });
    setEditing(false);
    setNotice('Unsaved entries cleared. No bank details were stored.');
  }

  async function submit(event) {
    event.preventDefault();
    setTouched(Object.fromEntries(BANK_FIELDS.map(field => [field.name, true])));
    const firstInvalid = BANK_FIELDS.find(field => errors[field.name]);
    if (firstInvalid) {
      inputRefs.current[firstInvalid.name]?.focus();
      return;
    }
    if (!apiConnected || typeof onSave !== 'function') {
      setNotice('Bank details are temporarily unavailable.');
      return;
    }

    setSaving(true);
    setNotice('');
    try {
      await onSave({
        account_holder_name: draft.accountHolder.trim(),
        account_number: draft.accountNumber,
        ifsc_code: draft.ifsc.trim().toUpperCase(),
        bank_name: draft.bankName.trim(),
      });
      if (!mounted.current) return;
      setDraft({ ...EMPTY_BANK_DRAFT });
      setTouched({});
      setEditing(false);
    } catch (err) {
      if (mounted.current) {
        setNotice(err?.message || 'Unable to save bank details right now.');
      }
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  const summaryItems = hasSavedBank
    ? [
        {
          key: 'accountHolder',
          label: 'Account Holder Name',
          value: normalizedBank.accountHolder,
          icon: UserRound,
        },
        {
          key: 'accountNumber',
          label: 'Bank Account Number',
          value: maskBankAccountNumber(normalizedBank.accountNumber),
          icon: CreditCard,
          trailing: (
            <>
              <Lock size={15} aria-hidden="true" className="account-readonly-lock" />
              <AccountVerificationBadge verified={normalizedBank.verified} showUnknown={false} />
            </>
          ),
        },
        {
          key: 'ifsc',
          label: 'IFSC Code',
          value: normalizedBank.ifsc,
          icon: Hash,
        },
        {
          key: 'bankName',
          label: 'Bank Name',
          value: normalizedBank.bankName,
          icon: Landmark,
        },
      ]
    : [];

  return (
    <div className="account-bank-section">
      {!editing ? (
        <AccountSectionHeader
          mode="readonly"
          title="Bank Details"
          subtitle="Manage your bank account for affiliate payouts."
          editLabel={hasSavedBank ? 'Edit Bank Details' : ''}
          onEdit={hasSavedBank ? startEditing : null}
          editDisabled={loading}
        />
      ) : (
        <AccountSectionHeader
          mode="edit"
          icon={Landmark}
          title={hasSavedBank ? 'Edit Bank Details' : 'Add Bank Details'}
          subtitle="Enter your bank account details for affiliate payouts."
        />
      )}

      {!editing && loading && (
        <div className="account-address-skeleton" role="status" aria-label="Loading bank details">
          <span className="account-sr">Loading bank details…</span>
          {[0, 1, 2, 3].map(item => (
            <div key={item} className="account-skeleton-item" aria-hidden="true">
              <span className="account-skeleton-bar" />
              <span className="account-skeleton-bar is-value" />
            </div>
          ))}
        </div>
      )}

      {!editing && !loading && loadError && (
        <div className="account-error-message" role="alert">
          {loadError}
          {typeof onRetry === 'function' && (
            <button type="button" onClick={onRetry}>
              Retry bank details
            </button>
          )}
        </div>
      )}

      {!editing && !loading && !loadError && (
        hasSavedBank ? (
          <AccountInfoGrid items={summaryItems} />
        ) : (
          <AccountEmptyState
            icon={Landmark}
            title="No bank account on file"
            description="Add your bank account details for affiliate payouts."
            actionLabel="Add Bank Details"
            onAction={startEditing}
          />
        )
      )}

      {editing && (
        <form
          className="account-profile-form account-bank-form"
          onSubmit={submit}
          noValidate
          autoComplete="off"
          aria-describedby={!apiConnected ? 'bank-unavailable-note bank-draft-note' : 'bank-draft-note'}
        >
          <fieldset className="account-fields account-bank-grid" disabled={saving}>
            {BANK_FIELDS.map(field => {
              const error = touched[field.name] && errors[field.name];
              const isVisible = field.sensitive ? Boolean(visibility[field.name]) : true;
              return (
                <div
                  key={field.name}
                  className={field.fullWidth ? 'account-form-field account-field-full' : 'account-form-field'}
                >
                  <div className="account-field-label-row">
                    <label htmlFor={`bank-${field.name}`}>
                      {field.label}
                      <span aria-hidden="true"> *</span>
                    </label>
                  </div>
                  {field.sensitive ? (
                    <div className="account-password-input-wrap">
                      <input
                        id={`bank-${field.name}`}
                        ref={node => { inputRefs.current[field.name] = node; }}
                        name={field.name}
                        type={isVisible ? 'text' : 'password'}
                        inputMode="numeric"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        required
                        maxLength={field.maxLength}
                        value={draft[field.name]}
                        placeholder={field.placeholder}
                        onChange={event => change(field.name, event.target.value)}
                        onBlur={() => setTouched(current => ({ ...current, [field.name]: true }))}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? `bank-${field.name}-error` : undefined}
                      />
                      <button
                        type="button"
                        className="account-password-toggle"
                        onClick={() => setVisibility(current => ({ ...current, [field.name]: !current[field.name] }))}
                        aria-label={isVisible ? `Hide ${field.label.toLowerCase()}` : `Show ${field.label.toLowerCase()}`}
                        aria-pressed={isVisible}
                      >
                        {isVisible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                      </button>
                    </div>
                  ) : (
                    <input
                      id={`bank-${field.name}`}
                      ref={node => { inputRefs.current[field.name] = node; }}
                      name={field.name}
                      type="text"
                      autoComplete="off"
                      autoCapitalize={field.name === 'ifsc' ? 'characters' : 'off'}
                      spellCheck={false}
                      required
                      maxLength={field.maxLength}
                      value={draft[field.name]}
                      placeholder={field.placeholder}
                      onChange={event => change(field.name, event.target.value)}
                      onBlur={() => setTouched(current => ({ ...current, [field.name]: true }))}
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `bank-${field.name}-error` : undefined}
                    />
                  )}
                  {error && (
                    <small className="account-field-error" id={`bank-${field.name}-error`} role="alert">
                      {error}
                    </small>
                  )}
                </div>
              );
            })}

            <small className="account-bank-help account-field-full" id="bank-draft-note">
              Required fields are marked *. Entries are cleared when you cancel or leave this tab.
            </small>

            {!apiConnected && (
              <p className="account-bank-unavailable-text account-field-full" id="bank-unavailable-note" role="status">
                Bank details are temporarily unavailable.
              </p>
            )}

            <AccountFormActions
              onCancel={cancel}
              submitLabel="Save Bank Details"
              savingLabel="Saving..."
              saving={saving}
              submitDisabled={!apiConnected}
              submitClassName="account-save account-bank-save"
              submitDescribedBy={!apiConnected ? 'bank-unavailable-note' : undefined}
            />
          </fieldset>
        </form>
      )}

      {notice && (
        <p className="account-bank-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
