
import { useRef, useState } from 'react';
import { Check, LockKeyhole } from 'lucide-react';

import { FormField, PasswordInput } from '../../Components/Form';
import { AccountFormActions } from './AccountPrimitives';

import {
  evaluatePasswordRules,
  PASSWORD_MIN_LENGTH,
  validatePasswordDraft,
} from './passwordHelpers';

export default function ManagePasswordSection({
  passwordData,
  saving,
  email = '',
  hasToken = true,
  onChange,
  onSubmit,
  onCancel,
}) {
  const [touched, setTouched] = useState({});

  const [visibility, setVisibility] = useState({
    newPassword: false,
    confirmPassword: false,
  });

  const inputRefs = useRef({});

  const rules = evaluatePasswordRules(passwordData);

  const errors = validatePasswordDraft(passwordData, {
    requireCurrent: false,
  });

  const isFormValid = Object.keys(errors).length === 0;

  function handleFieldChange(field, value) {
    const nextValue =
      typeof value === 'string'
        ? value
        : value?.target?.value ?? '';

    onChange(field, nextValue);
  }

  function toggleVisibility(field) {
    setVisibility(current => ({
      ...current,
      [field]: !current[field],
    }));
  }

  function handleCancel() {
    setTouched({});
    setVisibility({
      newPassword: false,
      confirmPassword: false,
    });
    onCancel();
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const fields = ['newPassword', 'confirmPassword'];

    setTouched(
      Object.fromEntries(fields.map(field => [field, true]))
    );

    const firstInvalid = fields.find(field => errors[field]);

    if (firstInvalid) {
      inputRefs.current[firstInvalid]?.focus();
      return;
    }

    const succeeded = await onSubmit(event);

    if (succeeded) {
      setTouched({});
      setVisibility({
        newPassword: false,
        confirmPassword: false,
      });
    }
  }

  const newErrorVisible = Boolean(
    (touched.newPassword || passwordData.newPassword.length > 0) &&
    errors.newPassword
  );

  const confirmErrorVisible = Boolean(
    (touched.confirmPassword || passwordData.confirmPassword.length > 0) &&
    errors.confirmPassword
  );

  return (
    <div className="account-password-section">
      <form
        className="account-password-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <header className="account-password-header">
          <span className="account-password-header-icon" aria-hidden="true">
            <LockKeyhole size={20} strokeWidth={2} />
          </span>
          <h2>Manage Password</h2>
        </header>

        {email && (
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={email}
            readOnly
            hidden
            tabIndex={-1}
            aria-hidden="true"
          />
        )}

        <fieldset
          className="account-password-fields"
          disabled={saving || !hasToken}
        >
          <FormField
            id="new-password"
            label="New Password"
            error={newErrorVisible ? errors.newPassword : ''}
          >
            <PasswordInput
              ref={node => {
                inputRefs.current.newPassword = node;
              }}
              id="new-password"
              name="newPassword"
              autoComplete="new-password"
              toggleLabel="new password"
              visible={visibility.newPassword}
              onToggleVisible={() => toggleVisibility('newPassword')}
              value={passwordData.newPassword}
              onChange={value => handleFieldChange('newPassword', value)}
              onBlur={() =>
                setTouched(current => ({
                  ...current,
                  newPassword: true,
                }))
              }
              placeholder="Enter new password"
              minLength={PASSWORD_MIN_LENGTH}
              required
              error={newErrorVisible ? errors.newPassword : ''}
              aria-invalid={newErrorVisible}
              aria-describedby="new-password-rules"
            />

            <ul id="new-password-rules" className="account-password-rules">
              <li className={rules.minLengthMet
                ? 'account-password-rule is-met'
                : 'account-password-rule'}>
                {rules.minLengthMet ? (
                  <Check size={15} strokeWidth={2.25} aria-hidden="true" />
                ) : (
                  <span className="account-rule-dot" aria-hidden="true" />
                )}
                <span>At least {PASSWORD_MIN_LENGTH} characters</span>
              </li>
            </ul>
          </FormField>

          <FormField
            id="confirm-password"
            label="Confirm New Password"
            error={confirmErrorVisible ? errors.confirmPassword : ''}
          >
            <PasswordInput
              ref={node => {
                inputRefs.current.confirmPassword = node;
              }}
              id="confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              toggleLabel="confirm new password"
              visible={visibility.confirmPassword}
              onToggleVisible={() => toggleVisibility('confirmPassword')}
              value={passwordData.confirmPassword}
              onChange={value => handleFieldChange('confirmPassword', value)}
              onBlur={() =>
                setTouched(current => ({
                  ...current,
                  confirmPassword: true,
                }))
              }
              placeholder="Re-enter new password"
              minLength={PASSWORD_MIN_LENGTH}
              required
              error={confirmErrorVisible ? errors.confirmPassword : ''}
              aria-invalid={confirmErrorVisible}
            />

            {!confirmErrorVisible && rules.matchesConfirm && (
              <ul className="account-password-rules">
                <li className="account-password-rule is-met">
                  <Check size={15} strokeWidth={2.25} aria-hidden="true" />
                  <span>Passwords match</span>
                </li>
              </ul>
            )}
          </FormField>

          <AccountFormActions
            onCancel={handleCancel}
            submitLabel="Update Password"
            savingLabel="Updating..."
            saving={saving}
            submitDisabled={!hasToken || !isFormValid}
            submitClassName="account-save account-password-save"
          />
        </fieldset>
      </form>
    </div>
  );
}
