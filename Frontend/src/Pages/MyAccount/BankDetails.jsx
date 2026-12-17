
import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Hash,
  Info,
  Landmark,
  Lock,
  MapPin,
  ShieldCheck,
  UserRound,
} from 'lucide-react';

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

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const BANK_FIELDS = [
  {
    name: 'accountHolder',
    label: 'Account Holder Name',
    placeholder: 'Name on bank account',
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
    placeholder: '11-character IFSC',
    maxLength: 11,
  },
  {
    name: 'bankName',
    label: 'Bank Name',
    placeholder: 'Automatically filled from IFSC',
    maxLength: 150,
  },
];

/**
 * IFSC lookup uses Razorpay's public IFSC API.
 * Bank account details are never sent to this lookup API.
 *
 * No bank route exists in the recovered backend.
 * Do not simulate a successful bank-details save.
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
  const [visibility, setVisibility] = useState({
    accountNumber: false,
    confirmAccountNumber: false,
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const [ifscLookup, setIfscLookup] = useState({
    loading: false,
    error: '',
    data: null,
  });

  const inputRefs = useRef({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  /*
   * Automatically look up bank details after a valid
   * 11-character IFSC code is entered.
   */
  useEffect(() => {
    if (!editing) return undefined;

    const ifsc = draft.ifsc.trim().toUpperCase();

    if (!IFSC_REGEX.test(ifsc)) {
      setIfscLookup({
        loading: false,
        error: '',
        data: null,
      });
      return undefined;
    }

    const controller = new AbortController();

    setIfscLookup({
      loading: true,
      error: '',
      data: null,
    });

    const lookupTimer = setTimeout(async () => {
      try {
        const response = await fetch(
          `https://ifsc.razorpay.com/${encodeURIComponent(ifsc)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error(
            response.status === 404
              ? 'Invalid IFSC code. Please check and try again.'
              : 'Unable to retrieve bank details. Please try again.',
          );
        }

        const data = await response.json();

        if (controller.signal.aborted) return;

        if (!data.BANK || !data.BRANCH) {
          throw new Error('Bank details could not be found for this IFSC code.');
        }

        setIfscLookup({
          loading: false,
          error: '',
          data: {
            bank: data.BANK || '',
            branch: data.BRANCH || '',
            address: data.ADDRESS || '',
            city: data.CITY || '',
            state: data.STATE || '',
            district: data.DISTRICT || '',
            centre: data.CENTRE || '',
          },
        });

        // Automatically fill the bank name.
        setDraft(current => {
          if (current.ifsc.trim().toUpperCase() !== ifsc) {
            return current;
          }

          return {
            ...current,
            bankName: data.BANK || current.bankName,
          };
        });
      } catch (error) {
        if (error.name === 'AbortError') return;

        setIfscLookup({
          loading: false,
          error: error.message || 'IFSC lookup failed.',
          data: null,
        });
      }
    }, 400);

    return () => {
      clearTimeout(lookupTimer);
      controller.abort();
    };
  }, [draft.ifsc, editing]);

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
    setVisibility({
      accountNumber: false,
      confirmAccountNumber: false,
    });

    setIfscLookup({
      loading: false,
      error: '',
      data: null,
    });

    setNotice('');
    setEditing(true);
  }

  function change(name, value) {
    setDraft(current => ({
      ...current,
      [name]: name === 'ifsc'
        ? value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11)
        : value,
    }));

    setNotice('');
  }

  function cancel() {
    setDraft({ ...EMPTY_BANK_DRAFT });
    setTouched({});
    setVisibility({
      accountNumber: false,
      confirmAccountNumber: false,
    });

    setIfscLookup({
      loading: false,
      error: '',
      data: null,
    });

    setEditing(false);
    setNotice('Unsaved entries cleared. No bank details were stored.');
  }

  async function submit(event) {
    event.preventDefault();

    setTouched(
      Object.fromEntries(BANK_FIELDS.map(field => [field.name, true])),
    );

    const firstInvalid = BANK_FIELDS.find(field => errors[field.name]);

    if (firstInvalid) {
      inputRefs.current[firstInvalid.name]?.focus();
      return;
    }

    if (!IFSC_REGEX.test(draft.ifsc.trim().toUpperCase())) {
      inputRefs.current.ifsc?.focus();
      setNotice('Please enter a valid 11-character IFSC code.');
      return;
    }

    if (ifscLookup.loading) {
      setNotice('Please wait while bank details are being retrieved.');
      return;
    }

    if (ifscLookup.error || !ifscLookup.data) {
      inputRefs.current.ifsc?.focus();
      setNotice('Please verify your IFSC code before saving.');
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
      setIfscLookup({
        loading: false,
        error: '',
        data: null,
      });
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
              <Lock
                size={15}
                aria-hidden="true"
                className="account-readonly-lock"
              />
              <AccountVerificationBadge
                verified={normalizedBank.verified}
                showUnknown={false}
              />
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
        <div
          className="account-address-skeleton"
          role="status"
          aria-label="Loading bank details"
        >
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
          aria-describedby={
            !apiConnected
              ? 'bank-unavailable-note bank-draft-note'
              : 'bank-draft-note'
          }
        >
          <div className="account-bank-trust-bar">
            <div className="account-bank-trust-info">
              <span className="account-bank-trust-icon" aria-hidden="true">
                <ShieldCheck size={18} />
              </span>
              <div>
                <strong>Secure Payout Account</strong>
                <span>Masked entry with live IFSC branch verification.</span>
              </div>
            </div>
            <span
              className={`account-bank-status-pill${
                ifscLookup.loading
                  ? ' is-loading'
                  : ifscLookup.data
                    ? ' is-verified'
                    : ifscLookup.error
                      ? ' is-error'
                      : ''
              }`}
            >
              {ifscLookup.loading
                ? 'Verifying IFSC…'
                : ifscLookup.data
                  ? 'IFSC Verified'
                  : ifscLookup.error
                    ? 'Invalid IFSC'
                    : 'Awaiting IFSC'}
            </span>
          </div>

          <fieldset
            className="account-fields account-bank-grid"
            disabled={saving}
          >
            {BANK_FIELDS.map(field => {
              const error = touched[field.name] && errors[field.name];
              const isVisible = field.sensitive
                ? Boolean(visibility[field.name])
                : true;
              const numbersMatch =
                field.name === 'confirmAccountNumber' &&
                !error &&
                draft.accountNumber.trim().length > 0 &&
                draft.accountNumber.trim() === draft.confirmAccountNumber.trim();

              return (
                <div
                  key={field.name}
                  className={
                    field.fullWidth
                      ? 'account-form-field account-field-full'
                      : 'account-form-field'
                  }
                >
                  <div className="account-field-label-row">
                    <label htmlFor={`bank-${field.name}`}>
                      {field.label}
                      <span aria-hidden="true"> *</span>
                    </label>
                    {field.name === 'bankName' && ifscLookup.data && (
                      <span className="account-field-autofill-tag">Auto-filled</span>
                    )}
                  </div>

                  {field.sensitive ? (
                    <div className="account-password-input-wrap">
                      <input
                        id={`bank-${field.name}`}
                        ref={node => {
                          inputRefs.current[field.name] = node;
                        }}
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
                        onChange={event =>
                          change(field.name, event.target.value)
                        }
                        onBlur={() =>
                          setTouched(current => ({
                            ...current,
                            [field.name]: true,
                          }))
                        }
                        aria-invalid={Boolean(error)}
                        aria-describedby={
                          error ? `bank-${field.name}-error` : undefined
                        }
                      />

                      <button
                        type="button"
                        className="account-password-toggle"
                        onClick={() =>
                          setVisibility(current => ({
                            ...current,
                            [field.name]: !current[field.name],
                          }))
                        }
                        aria-label={
                          isVisible
                            ? `Hide ${field.label.toLowerCase()}`
                            : `Show ${field.label.toLowerCase()}`
                        }
                        aria-pressed={isVisible}
                      >
                        {isVisible ? (
                          <EyeOff size={18} aria-hidden="true" />
                        ) : (
                          <Eye size={18} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  ) : (
                    <input
                      id={`bank-${field.name}`}
                      ref={node => {
                        inputRefs.current[field.name] = node;
                      }}
                      name={field.name}
                      type="text"
                      autoComplete="off"
                      autoCapitalize={
                        field.name === 'ifsc' ? 'characters' : 'off'
                      }
                      spellCheck={false}
                      required
                      maxLength={field.maxLength}
                      value={draft[field.name]}
                      placeholder={field.placeholder}
                      onChange={event =>
                        change(field.name, event.target.value)
                      }
                      onBlur={() =>
                        setTouched(current => ({
                          ...current,
                          [field.name]: true,
                        }))
                      }
                      aria-invalid={Boolean(error)}
                      aria-describedby={
                        error ? `bank-${field.name}-error` : undefined
                      }
                    />
                  )}

                  {error && (
                    <small
                      className="account-field-error"
                      id={`bank-${field.name}-error`}
                      role="alert"
                    >
                      {error}
                    </small>
                  )}

                  {numbersMatch && (
                    <small className="account-field-match" role="status">
                      <CheckCircle2 size={13} aria-hidden="true" />
                      <span>Account numbers match</span>
                    </small>
                  )}

                  {field.name === 'ifsc' && (
                    <div className="ifsc-lookup-feedback">
                      {ifscLookup.loading && (
                        <small role="status">
                          Looking up bank details…
                        </small>
                      )}

                      {ifscLookup.error && (
                        <small className="account-field-error" role="alert">
                          {ifscLookup.error}
                        </small>
                      )}

                      {ifscLookup.data && !ifscLookup.loading && (
                        <small role="status" className="ifsc-lookup-success">
                          Bank details found successfully.
                        </small>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {ifscLookup.data && (
              <div className="ifsc-bank-result account-field-full">
                <div className="ifsc-bank-result-heading">
                  <Landmark size={18} aria-hidden="true" />
                  <strong>Bank branch details</strong>
                </div>

                <div className="ifsc-bank-result-grid">
                  <div>
                    <span>Branch</span>
                    <strong>{ifscLookup.data.branch || 'Not available'}</strong>
                  </div>

                  <div>
                    <span>City</span>
                    <strong>{ifscLookup.data.city || 'Not available'}</strong>
                  </div>

                  <div>
                    <span>State</span>
                    <strong>{ifscLookup.data.state || 'Not available'}</strong>
                  </div>

                  <div>
                    <span>District</span>
                    <strong>{ifscLookup.data.district || 'Not available'}</strong>
                  </div>

                  <div className="ifsc-bank-address">
                    <MapPin size={15} aria-hidden="true" />
                    <span>{ifscLookup.data.address || 'Address not available'}</span>
                  </div>
                </div>
              </div>
            )}

            <small className="account-bank-help account-field-full" id="bank-draft-note">
              Required fields are marked *. Bank and branch details are
              retrieved automatically using your IFSC code. Entries are
              cleared when you cancel or leave this tab.
            </small>

            {!apiConnected && (
              <div
                className="account-bank-unavailable-banner account-field-full"
                id="bank-unavailable-note"
                role="status"
              >
                <Info size={18} aria-hidden="true" />
                <div>
                  <strong>Bank saving is temporarily unavailable</strong>
                  <p>
                    You can still validate your 11-character IFSC and preview branch details. Saving will re-enable once the payout service is connected.
                  </p>
                </div>
              </div>
            )}

            <AccountFormActions
              onCancel={cancel}
              submitLabel="Save Bank Details"
              savingLabel="Saving..."
              saving={saving}
              submitDisabled={
                !apiConnected ||
                ifscLookup.loading ||
                Boolean(ifscLookup.error) ||
                !ifscLookup.data
              }
              submitClassName="account-save account-bank-save"
              submitDescribedBy={
                !apiConnected ? 'bank-unavailable-note' : undefined
              }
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
