import { useRef, useState } from 'react';
import { Building2, Compass, Hash, Home, Map, MapPin, Navigation, Pencil } from 'lucide-react';
import {
  AccountEmptyState,
  AccountFormActions,
  AccountInfoGrid,
  AccountSectionHeader,
} from './AccountPrimitives';
import { hasSavedAddress, INDIAN_STATES, validateAddressDraft } from './addressHelpers';

const ADDRESS_FIELD_ORDER = ['house', 'area', 'pinCode', 'locality', 'city', 'state'];

export default function AddressSection({
  address,
  savedAddress,
  addressLoading,
  addressError,
  addressEditing,
  saving,
  hasToken,
  onRetry,
  onStartAdd,
  onStartEdit,
  onCancelEdit,
  onChange,
  onPinChange,
  onSave,
}) {
  const [touched, setTouched] = useState({});
  const fieldRefs = useRef({});
  const isAdding = !hasSavedAddress(savedAddress);
  const errors = addressEditing ? validateAddressDraft(address) : {};

  function handleCancel() {
    setTouched({});
    onCancelEdit();
  }

  function handleSubmit(event) {
    event.preventDefault();
    const allTouched = Object.fromEntries(ADDRESS_FIELD_ORDER.map(key => [key, true]));
    setTouched(allTouched);
    const firstInvalid = ADDRESS_FIELD_ORDER.find(key => errors[key]);
    if (firstInvalid) {
      fieldRefs.current[firstInvalid]?.focus();
      return;
    }
    onSave(event);
  }

  const infoItems = [
    { key: 'house', label: 'House / Flat / Building / Street', value: savedAddress.house, icon: Home },
    { key: 'area', label: 'Area / Street / Sector', value: savedAddress.area, icon: Map },
    { key: 'landmark', label: 'Landmark', value: savedAddress.landmark, icon: Navigation },
    { key: 'pinCode', label: 'PIN Code', value: savedAddress.pinCode, icon: Hash },
    { key: 'locality', label: 'Locality', value: savedAddress.locality, icon: Building2 },
    { key: 'city', label: 'City / District', value: savedAddress.city, icon: MapPin },
    { key: 'state', label: 'State', value: savedAddress.state, icon: Compass },
  ];

  return (
    <div className="account-address-section">
      {!addressEditing ? (
        <AccountSectionHeader
          mode="readonly"
          title="Address Information"
          subtitle="Your personal address for payouts and invoices."
          editLabel={!addressLoading && !addressError && !isAdding ? 'Edit Address' : ''}
          onEdit={!addressLoading && !addressError && !isAdding ? () => {
            setTouched({});
            onStartEdit();
          } : null}
        />
      ) : (
        <AccountSectionHeader
          mode="edit"
          icon={isAdding ? MapPin : Pencil}
          title={isAdding ? 'Add Address Information' : 'Edit Address Information'}
          subtitle="Keep your address details accurate for payouts and invoices."
        />
      )}

      {addressLoading && (
        <div className="account-address-skeleton" role="status" aria-label="Loading address details">
          <span className="account-sr">Loading address…</span>
          {[0, 1, 2, 3, 4, 5].map(item => (
            <div key={item} className="account-skeleton-item" aria-hidden="true">
              <span className="account-skeleton-bar" />
              <span className="account-skeleton-bar is-value" />
            </div>
          ))}
        </div>
      )}

      {!addressLoading && addressError && (
        <div className="account-error-message" role="alert">
          {addressError}
          {hasToken && (
            <button type="button" onClick={onRetry}>
              Retry address
            </button>
          )}
        </div>
      )}

      {!addressLoading && !addressError && !addressEditing && (
        !isAdding ? (
          <AccountInfoGrid items={infoItems} className="account-readonly-grid" />
        ) : (
          <AccountEmptyState
            icon={MapPin}
            title="No saved address yet"
            description="Add your personal address for payouts and invoices."
            actionLabel="Add Address"
            actionDisabled={!hasToken}
            onAction={() => {
              setTouched({});
              onStartAdd();
            }}
            className="account-address-empty-card"
          />
        )
      )}

      {!addressLoading && !addressError && addressEditing && (
        <form className="account-profile-form account-address-form" onSubmit={handleSubmit} noValidate>
          <div className="account-bank-trust-bar">
            <div className="account-bank-trust-info">
              <span className="account-bank-trust-icon" aria-hidden="true">
                <MapPin size={18} />
              </span>
              <div>
                <strong>Payout &amp; Invoice Address</strong>
                <span>Used for GST invoices and affiliate payout verification.</span>
              </div>
            </div>
            <span className="account-bank-status-pill">
              {/^\d{6}$/.test(address.pinCode.trim()) ? `PIN ${address.pinCode.trim()}` : '6-digit PIN required'}
            </span>
          </div>
          <fieldset className="account-fields" disabled={saving}>
            <div className="account-form-field account-field-full">
              <div className="account-field-label-row">
                <label htmlFor="address-house">House / Flat / Building / Street *</label>
              </div>
              <input
                ref={node => { fieldRefs.current.house = node; }}
                id="address-house"
                type="text"
                name="house"
                autoComplete="address-line1"
                value={address.house}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, house: true }))}
                placeholder="House / Flat / Building / Street"
                required
                aria-invalid={Boolean(touched.house && errors.house)}
                aria-describedby={touched.house && errors.house ? 'address-house-error' : undefined}
              />
              {touched.house && errors.house && (
                <small id="address-house-error" className="account-field-error" role="alert">
                  {errors.house}
                </small>
              )}
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-area">Area / Street / Sector *</label>
              </div>
              <input
                ref={node => { fieldRefs.current.area = node; }}
                id="address-area"
                type="text"
                name="area"
                autoComplete="address-line2"
                value={address.area}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, area: true }))}
                placeholder="Area / Street / Sector"
                required
                aria-invalid={Boolean(touched.area && errors.area)}
                aria-describedby={touched.area && errors.area ? 'address-area-error' : undefined}
              />
              {touched.area && errors.area && (
                <small id="address-area-error" className="account-field-error" role="alert">
                  {errors.area}
                </small>
              )}
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-landmark">Landmark <span>(optional)</span></label>
              </div>
              <input
                id="address-landmark"
                type="text"
                name="landmark"
                value={address.landmark}
                onChange={onChange}
                placeholder="Near park, temple, or junction"
              />
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-pin">PIN Code *</label>
              </div>
              <input
                ref={node => { fieldRefs.current.pinCode = node; }}
                id="address-pin"
                type="text"
                name="pinCode"
                autoComplete="postal-code"
                value={address.pinCode}
                onChange={onPinChange}
                onBlur={() => setTouched(current => ({ ...current, pinCode: true }))}
                placeholder="6-digit PIN code"
                inputMode="numeric"
                maxLength={6}
                required
                aria-invalid={Boolean(touched.pinCode && errors.pinCode)}
                aria-describedby={touched.pinCode && errors.pinCode ? 'address-pin-error' : undefined}
              />
              {touched.pinCode && errors.pinCode && (
                <small id="address-pin-error" className="account-field-error" role="alert">
                  {errors.pinCode}
                </small>
              )}
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-locality">Locality *</label>
              </div>
              <input
                ref={node => { fieldRefs.current.locality = node; }}
                id="address-locality"
                type="text"
                name="locality"
                autoComplete="address-level3"
                value={address.locality}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, locality: true }))}
                placeholder="Locality"
                required
                aria-invalid={Boolean(touched.locality && errors.locality)}
                aria-describedby={touched.locality && errors.locality ? 'address-locality-error' : undefined}
              />
              {touched.locality && errors.locality && (
                <small id="address-locality-error" className="account-field-error" role="alert">
                  {errors.locality}
                </small>
              )}
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-city">City / District *</label>
              </div>
              <input
                ref={node => { fieldRefs.current.city = node; }}
                id="address-city"
                type="text"
                name="city"
                autoComplete="address-level2"
                value={address.city}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, city: true }))}
                placeholder="City / District"
                required
                aria-invalid={Boolean(touched.city && errors.city)}
                aria-describedby={touched.city && errors.city ? 'address-city-error' : undefined}
              />
              {touched.city && errors.city && (
                <small id="address-city-error" className="account-field-error" role="alert">
                  {errors.city}
                </small>
              )}
            </div>

            <div className="account-form-field">
              <div className="account-field-label-row">
                <label htmlFor="address-state">State *</label>
              </div>
              <select
                ref={node => { fieldRefs.current.state = node; }}
                id="address-state"
                name="state"
                autoComplete="address-level1"
                value={address.state}
                onChange={onChange}
                onBlur={() => setTouched(current => ({ ...current, state: true }))}
                required
                aria-invalid={Boolean(touched.state && errors.state)}
                aria-describedby={touched.state && errors.state ? 'address-state-error' : undefined}
              >
                <option value="">Select state or union territory</option>
                {INDIAN_STATES.map(state => (
                  <option key={state} value={state}>
                    {state}
                  </option>
                ))}
              </select>
              {touched.state && errors.state && (
                <small id="address-state-error" className="account-field-error" role="alert">
                  {errors.state}
                </small>
              )}
            </div>

            <AccountFormActions
              onCancel={handleCancel}
              submitLabel="Save Address"
              savingLabel="Saving..."
              saving={saving}
              submitClassName="account-save account-address-save"
            />
          </fieldset>
        </form>
      )}
    </div>
  );
}
