
import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Landmark,
  Lock,
  LockKeyhole,
  Mail,
  MapPin,
  Pencil,
  Phone,
  UserRound,
  Users,
} from 'lucide-react';

import API from '../../Services/api';
import MembershipCard from './MembershipCard';
import AddressSection from './AddressSection';
import ManagePasswordSection from './ManagePasswordSection';
import BankDetails from './BankDetails';

import {
  AccountFormActions,
  AccountInfoGrid,
  AccountSectionHeader,
  AccountVerificationBadge,
} from './AccountPrimitives';

import { formatProfilePhone } from './profileDisplay';

import {
  buildProfilePatchPayload,
  getTodayIsoDate,
  validateProfileDraft,
} from './profileEditHelpers';

import {
  ADDRESS_ENDPOINT,
  ADDRESS_TIMEOUT_MS,
  accountSessionStore,
  isAuthInvalidError,
} from './accountSessionStore';

import {
  EMPTY_ADDRESS,
  getAccountErrorMessage,
  hasAddressChanged,
  hasSavedAddress,
  mapAddress,
  toBackendAddress,
} from './addressHelpers';

import { validatePasswordDraft } from './passwordHelpers';

import {
  getSavedAvatar,
  resizeImageFile,
  setSavedAvatar,
  setSavedGender,
} from '../../Components/UserAvatar/avatarStorage';

import './MyAccount.css';

const resources = accountSessionStore.resources;

const tabs = [
  { label: 'Profile', icon: UserRound },
  { label: 'Address', icon: MapPin },
  { label: 'Manage Password', icon: LockKeyhole },
  { label: 'Bank Details', icon: Landmark },
];

const EMPTY_PASSWORD = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

function mapProfile(data, fallback = {}) {
  const apiFullName =
    typeof data.full_name === 'string' && data.full_name.trim()
      ? data.full_name.trim()
      : '';

  return {
    membershipId:
      'membership_id' in data
        ? (data.membership_id ?? '')
        : (fallback.membershipId ?? ''),

    membershipStatus:
      'membership_status' in data
        ? (data.membership_status ?? '')
        : (fallback.membershipStatus ?? ''),

    membershipType:
      'membership_type' in data
        ? (data.membership_type ?? '')
        : (fallback.membershipType ?? ''),

    name: apiFullName || (fallback.name ?? ''),

    email:
      'email' in data
        ? (data.email ?? '')
        : (fallback.email ?? ''),

    phone:
      'mobile_number' in data
        ? (data.mobile_number ?? '')
        : (fallback.phone ?? ''),

    dob:
      'date_of_birth' in data
        ? (data.date_of_birth ?? '')
        : (fallback.dob ?? ''),

    gender:
      'gender' in data
        ? (data.gender ?? '')
        : (fallback.gender ?? ''),

    mobileVerified:
      typeof data.mobile_verified === 'boolean'
        ? data.mobile_verified
        : (
            'mobile_verified' in data && data.mobile_verified === null
              ? null
              : fallback.mobileVerified ?? null
          ),

    emailVerified:
      typeof data.email_verified === 'boolean'
        ? data.email_verified
        : (
            'email_verified' in data && data.email_verified === null
              ? null
              : fallback.emailVerified ?? null
          ),

    hasPassword:
      typeof data.has_password === 'boolean'
        ? data.has_password
        : fallback.hasPassword ?? null,
  };
}

function toBackendProfile(p) {
  return {
    membership_id: p.membershipId,
    membership_status: p.membershipStatus,
    membership_type: p.membershipType,
    full_name: p.name,
    email: p.email,
    mobile_number: p.phone,
    date_of_birth: p.dob,
    gender: p.gender,
    mobile_verified: p.mobileVerified,
    email_verified: p.emailVerified,

    ...(typeof p.hasPassword === 'boolean'
      ? { has_password: p.hasPassword }
      : {}),
  };
}

const getSessionValue = key =>
  typeof sessionStorage !== 'undefined'
    ? sessionStorage.getItem(key) || ''
    : '';

export default function MyAccount({ context = {} }) {
  const email =
    getSessionValue('zaylopeEmail') ||
    context.email ||
    '';

  const token = getSessionValue('zaylopeToken');

  const identity = `${token}:${email.trim().toLowerCase()}`;

  return (
    <AccountPortal
      key={identity}
      {...{ context, email, token, identity }}
    />
  );
}

function AccountPortal({ context, email, token, identity }) {
  const [initialDisplay] = useState(() =>
    accountSessionStore.peekDisplayProfile({ token, email })
  );

  const initialProfileData = initialDisplay?.data;

  const initialAuthoritative = Boolean(
    initialDisplay?.source === 'memory' &&
    !initialDisplay?.needsRevalidation
  );

  const [initialProfileError] = useState(() =>
    !initialAuthoritative
      ? accountSessionStore.getProfileError({ token, email })
      : null
  );

  const [seed] = useState(() =>
    mapProfile(initialProfileData || {}, {
      name:
        (context.email === email ? context.name : '') ||
        getSessionValue('zaylopeUserName'),
      email,
    })
  );

  const [initialCachedAddress] = useState(() =>
    resources.peek(identity, ADDRESS_ENDPOINT)
  );

  const [initialAddress] = useState(() =>
    initialCachedAddress !== undefined
      ? mapAddress(initialCachedAddress)
      : EMPTY_ADDRESS
  );

  const [activeTab, setActiveTab] = useState('Profile');
  const [profile, setProfile] = useState(seed);
  const [savedProfile, setSavedProfile] = useState(seed);

  const [loading, setLoading] = useState(
    Boolean(token) && !initialAuthoritative && !initialProfileError
  );

  const [loadError, setLoadError] = useState(
    token
      ? (
          initialProfileError
            ? getAccountErrorMessage(initialProfileError, 'account')
            : ''
        )
      : 'Sign in to load your membership details.'
  );

  const [retry, setRetry] = useState(0);
  const [addressRetry, setAddressRetry] = useState(0);

  const [address, setAddress] = useState(initialAddress);
  const [savedAddress, setSavedAddress] = useState(initialAddress);
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressEditing, setAddressEditing] = useState(false);

  const [addressError, setAddressError] = useState(
    token ? '' : 'Sign in to load your address.'
  );

  const [passwordData, setPasswordData] = useState(EMPTY_PASSWORD);

  const [currentPasswordError, setCurrentPasswordError] = useState('');

  const [editing, setEditing] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const avatarInputRef = useRef(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoLock = useRef(false);
  const [hasCustomAvatar, setHasCustomAvatar] = useState(
    () => Boolean(getSavedAvatar())
  );

  const saveLock = useRef(false);
  const mounted = useRef(false);
  const addressRequestRef = useRef(0);
  const addressForceRef = useRef(false);
  const addressFailedRef = useRef(false);
  const editingRef = useRef(editing);
  const tabRefs = useRef([]);

  useEffect(() => {
    editingRef.current = editing;
  }, [editing]);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!token) return undefined;

    return accountSessionStore.subscribe(() => {
      const latest = accountSessionStore.peekProfile({ token, email });

      if (latest !== undefined) {
        setSavedProfile(prev => mapProfile(latest, prev));

        setProfile(prev =>
          editingRef.current ? prev : mapProfile(latest, prev)
        );

        setLoadError('');
        setLoading(false);
        return;
      }

      const err = accountSessionStore.getProfileError({ token, email });

      if (err) {
        if (
          isAuthInvalidError(err) ||
          !accountSessionStore.peekDisplayProfile({ token, email })
        ) {
          const fallbackReset = isAuthInvalidError(err)
            ? mapProfile({}, {})
            : mapProfile({}, {
                name: getSessionValue('zaylopeUserName'),
                email,
              });

          setSavedProfile(fallbackReset);

          if (!editingRef.current) {
            setProfile(fallbackReset);
          }
        }

        setLoadError(
          err.message?.includes('does not match')
            ? err.message
            : getAccountErrorMessage(err, 'account')
        );

        setLoading(false);
      }
    });
  }, [token, email]);

  useEffect(() => {
    let active = true;

    if (!token) return undefined;

    const force = retry > 0;

    const existingErr = !force
      ? accountSessionStore.getProfileError({ token, email })
      : null;

    if (existingErr) {
      Promise.resolve().then(() => {
        if (!active) return;

        setLoadError(
          existingErr.message?.includes('does not match')
            ? existingErr.message
            : getAccountErrorMessage(existingErr, 'account')
        );

        setLoading(false);
      });

      return () => {
        active = false;
      };
    }

    accountSessionStore
      .loadProfile({ token, email, force })
      .then(data => {
        if (!active) return;

        if (!data) {
          setLoading(
            accountSessionStore.isProfilePending({ token, email })
          );
          return;
        }

        setProfile(prev =>
          editingRef.current ? prev : mapProfile(data, prev)
        );

        setSavedProfile(prev => mapProfile(data, prev));
        setLoadError('');
        setLoading(false);
      })
      .catch(err => {
        if (!active) return;

        if (
          isAuthInvalidError(err) ||
          !accountSessionStore.peekDisplayProfile({ token, email })
        ) {
          const fallbackReset = isAuthInvalidError(err)
            ? mapProfile({}, {})
            : mapProfile({}, {
                name: getSessionValue('zaylopeUserName'),
                email,
              });

          setSavedProfile(fallbackReset);

          if (!editingRef.current) {
            setProfile(fallbackReset);
          }
        }

        setLoadError(
          err.message?.includes('does not match')
            ? err.message
            : getAccountErrorMessage(err, 'account')
        );

        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [identity, token, email, retry]);

  useEffect(() => {
    if (activeTab !== 'Address' || !token) return undefined;

    const force = addressForceRef.current;
    addressForceRef.current = false;

    if (
      !force &&
      (
        resources.peek(identity, ADDRESS_ENDPOINT) !== undefined ||
        addressFailedRef.current
      )
    ) {
      return undefined;
    }

    let active = true;
    const requestId = ++addressRequestRef.current;

    addressFailedRef.current = false;

    accountSessionStore
      .loadAddress({ token, email, force })
      .then(data => {
        if (!active || addressRequestRef.current !== requestId) return;

        if (!data) {
          setAddressLoading(
            accountSessionStore.isAddressPending({ token, email })
          );
          return;
        }

        const mapped = mapAddress(data);

        addressFailedRef.current = false;
        setAddress(mapped);
        setSavedAddress(mapped);
        setAddressError('');
        setAddressLoading(false);
      })
      .catch(err => {
        if (!active || addressRequestRef.current !== requestId) return;

        addressFailedRef.current = true;
        setAddressError(getAccountErrorMessage(err, 'address'));
        setAddressLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, addressRetry, identity, email, token]);

  const handleAvatarUpload = async e => {
    const file = e.target.files?.[0];

    if (!file || photoLock.current) return;

    photoLock.current = true;
    setPhotoBusy(true);

    try {
      const dataUrl = await resizeImageFile(file);

      if (!mounted.current) return;

      setSavedAvatar(dataUrl);
      setHasCustomAvatar(true);
      setMessage('Profile picture updated.');
      setError('');
    } catch (err) {
      if (mounted.current) {
        setError(err.message || 'Could not update profile picture.');
      }
    } finally {
      photoLock.current = false;

      if (mounted.current) {
        setPhotoBusy(false);
        e.target.value = '';
      }
    }
  };

  const handleAvatarRemove = () => {
    setSavedAvatar('');
    setHasCustomAvatar(false);
    setMessage('Reverted to default profile picture.');
    setError('');
  };

  const todayIso = getTodayIsoDate();

  const profileValidationErrors = editing
    ? validateProfileDraft(profile, savedProfile, { today: todayIso })
    : {};

  const hasProfileValidationErrors =
    Object.keys(profileValidationErrors).length > 0;

  const { hasChanges: hasProfileChanges } = editing
    ? buildProfilePatchPayload(profile, savedProfile)
    : { hasChanges: false };

  const hasDirtyAddressChanges =
    addressEditing && hasAddressChanged(address, savedAddress);

  useEffect(() => {
    if (
      (!editing || !hasProfileChanges) &&
      (!addressEditing || !hasDirtyAddressChanges)
    ) {
      return undefined;
    }

    if (saving) return undefined;

    const warnBeforeUnload = event => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', warnBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
    };
  }, [
    editing,
    hasProfileChanges,
    addressEditing,
    hasDirtyAddressChanges,
    saving,
  ]);

  const prepareAddressTabState = () => {
    if (!token) return;

    const cached = resources.peek(identity, ADDRESS_ENDPOINT);

    if (cached !== undefined) {
      const mapped = mapAddress(cached);

      addressFailedRef.current = false;
      setAddress(mapped);
      setSavedAddress(mapped);
      setAddressError('');
      setAddressLoading(false);
    } else if (!addressFailedRef.current) {
      setAddressError('');
      setAddressLoading(true);
    }
  };

  const discardProfileChanges = (nextTabIndex = null) => {
    setProfile(savedProfile);
    setEditing(false);
    setAddress(savedAddress);
    setAddressEditing(false);
    setPendingDiscard(null);
    setError('');
    setMessage('');

    if (typeof nextTabIndex === 'number') {
      const nextTab = tabs[nextTabIndex].label;
      setActiveTab(nextTab);

      if (nextTab === 'Address') {
        prepareAddressTabState();
      }
    }
  };

  const cancelEdit = () => {
    if (hasProfileChanges && !saving) {
      setPendingDiscard({ type: 'cancel' });
      return;
    }

    discardProfileChanges();
  };

  const cancelAddressEdit = () => {
    setAddress(savedAddress);
    setAddressEditing(false);
    setError('');
    setMessage('');
  };

  const retryAddressLoad = () => {
    addressForceRef.current = true;
    addressFailedRef.current = false;
    setAddressLoading(Boolean(token));
    setAddressError(token ? '' : 'Sign in to load your address.');
    setAddressRetry(v => v + 1);
  };

  const selectTab = index => {
    const nextTab = tabs[index].label;

    if (
      activeTab === 'Profile' &&
      editing &&
      hasProfileChanges &&
      !saving &&
      nextTab !== 'Profile'
    ) {
      setPendingDiscard({ type: 'tab', index });
      return;
    }

    if (editing && nextTab !== 'Profile') {
      setProfile(savedProfile);
      setEditing(false);
    }

    if (addressEditing && nextTab !== 'Address') {
      setAddress(savedAddress);
      setAddressEditing(false);
    }

    if (
      activeTab === 'Manage Password' &&
      nextTab !== 'Manage Password'
    ) {
      setPasswordData(EMPTY_PASSWORD);
      setCurrentPasswordError('');
    }

    setPendingDiscard(null);
    setActiveTab(nextTab);
    setMessage('');
    setError('');

    if (nextTab === 'Address') {
      prepareAddressTabState();
    }
  };

  const tabKey = (event, index) => {
    let next;

    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;

    if (next != null) {
      event.preventDefault();
      selectTab(next);
      tabRefs.current[next]?.focus();
    }
  };

  function getErrorMessage(err) {
    return getAccountErrorMessage(err, 'account');
  }

  const handleChange = e => {
    const { name, value } = e.target;

    if (
      name === 'email' ||
      (name === 'phone' && savedProfile.mobileVerified !== false)
    ) {
      return;
    }

    setPendingDiscard(null);
    setError('');

    setProfile(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddressChange = e => {
    const { name, value } = e.target;
    setError('');

    setAddress(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddressPinChange = e => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);

    setError('');

    setAddress(prev => ({
      ...prev,
      pinCode: value,
    }));
  };

  // Accept either an input event or (fieldName, value).
  const handlePasswordChange = (fieldOrEvent, suppliedValue) => {
    let name = '';
    let value = '';

    if (typeof fieldOrEvent === 'string') {
      name = fieldOrEvent;
      value = suppliedValue ?? '';
    } else if (fieldOrEvent?.target) {
      name = fieldOrEvent.target.name;
      value = fieldOrEvent.target.value;
    } else {
      return;
    }

    if (!['currentPassword', 'newPassword', 'confirmPassword'].includes(name)) {
      return;
    }

    if (name === 'currentPassword') {
      setCurrentPasswordError('');
    }

    setError('');
    setMessage('');

    setPasswordData(prev => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSave = async e => {
    e.preventDefault();

    if (saveLock.current) return;

    const currentErrors = validateProfileDraft(
      profile,
      savedProfile,
      { today: getTodayIsoDate() }
    );

    if (Object.keys(currentErrors).length > 0) {
      setError(Object.values(currentErrors)[0]);
      return;
    }

    const { payload, hasChanges } =
      buildProfilePatchPayload(profile, savedProfile);

    if (!hasChanges) return;

    saveLock.current = true;
    setSaving(true);
    setPendingDiscard(null);
    setMessage('');
    setError('');

    try {
      const response = await API.patch(
        'applicants/my-account/',
        payload
      );

      if (!mounted.current) return;

      setMessage(
        response.data?.message || 'Profile updated successfully.'
      );

      const serverProfile =
        response.data?.profile || response.data || {};

      const next = mapProfile(serverProfile, {
        ...savedProfile,
        name: payload.full_name ?? savedProfile.name,
        phone: payload.mobile_number ?? savedProfile.phone,
        dob:
          payload.date_of_birth !== undefined
            ? (payload.date_of_birth || '')
            : savedProfile.dob,
        gender: payload.gender ?? savedProfile.gender,
      });

      next.email = savedProfile.email;
      next.emailVerified = savedProfile.emailVerified;
      next.mobileVerified = savedProfile.mobileVerified;

      setProfile(next);
      setSavedProfile(next);

      accountSessionStore.updateProfileCache(
        { token, email },
        toBackendProfile(next)
      );

      setSavedGender(next.gender);
      setEditing(false);
    } catch (err) {
      if (mounted.current) {
        setError(getErrorMessage(err));
      }
    } finally {
      saveLock.current = false;

      if (mounted.current) {
        setSaving(false);
      }
    }
  };

  const handleAddressSave = async e => {
    e.preventDefault();

    if (saveLock.current) return;

    saveLock.current = true;
    setSaving(true);
    setMessage('');
    setError('');

    try {
      const payload = toBackendAddress(address);

      const response = await API.put(
        ADDRESS_ENDPOINT,
        payload,
        { timeout: ADDRESS_TIMEOUT_MS }
      );

      if (!mounted.current) return;

      const responseAddress = mapAddress(response.data);

      const nextAddress = hasSavedAddress(responseAddress)
        ? responseAddress
        : mapAddress(payload);

      setAddress(nextAddress);
      setSavedAddress(nextAddress);
      setAddressEditing(false);

      accountSessionStore.updateAddressCache(
        { token, email },
        toBackendAddress(nextAddress)
      );

      setMessage(
        response.data?.message || 'Address saved successfully.'
      );
    } catch (err) {
      if (mounted.current) {
        setError(getAccountErrorMessage(err, 'address'));
      }
    } finally {
      saveLock.current = false;

      if (mounted.current) {
        setSaving(false);
      }
    }
  };

  const handlePasswordSave = async e => {
    e.preventDefault();

    if (saveLock.current) return false;

    setMessage('');
    setError('');
    setCurrentPasswordError('');

    const requireCurrent = savedProfile.hasPassword !== false;

    const validationErrors = validatePasswordDraft(passwordData, {
      requireCurrent,
    });

    if (Object.keys(validationErrors).length > 0) {
      if (validationErrors.currentPassword) {
        setCurrentPasswordError(validationErrors.currentPassword);
      } else {
        setError(Object.values(validationErrors)[0]);
      }
      return false;
    }

    saveLock.current = true;
    setSaving(true);

    try {
      const payload = {
        new_password: passwordData.newPassword,
        confirm_password: passwordData.confirmPassword,
      };

      if (requireCurrent || passwordData.currentPassword) {
        payload.current_password = passwordData.currentPassword;
      }

      const response = await API.post(
        'applicants/change-password/',
        payload
      );

      if (!mounted.current) return false;

      setMessage(
        response.data?.message || 'Password updated successfully.'
      );

      setPasswordData(EMPTY_PASSWORD);
      setCurrentPasswordError('');

      accountSessionStore
        .loadProfile({ token, email, force: true })
        .catch(() => {});

      return true;
    } catch (err) {
      if (mounted.current) {
        const data = err?.response?.data;
        const fieldError = Array.isArray(data?.current_password)
          ? data.current_password[0]
          : (typeof data?.current_password === 'string'
            ? data.current_password
            : '');
        const messageText = getErrorMessage(err);

        if (fieldError) {
          setCurrentPasswordError(fieldError);
        } else if (/current password/i.test(messageText)) {
          setCurrentPasswordError(messageText);
        } else {
          setError(messageText);
        }
      }

      return false;
    } finally {
      saveLock.current = false;

      if (mounted.current) {
        setSaving(false);
      }
    }
  };

  const handleForgotPassword = () => {
    setMessage('');
    setError(
      'For password recovery, use the OTP login option with your registered email.'
    );
  };

  const profileInfoItems = [
    {
      key: 'name',
      label: 'Full Name',
      value: savedProfile.name,
      icon: UserRound,
    },
    {
      key: 'email',
      label: 'Registered Email',
      value: savedProfile.email,
      icon: Mail,
      trailing: (
        <>
          <span
            className="account-readonly-lock"
            title="Registered email is locked and cannot be changed"
            aria-label="Locked: registered email cannot be changed"
          >
            <Lock size={15} aria-hidden="true" />
          </span>

          <AccountVerificationBadge
            verified={savedProfile.emailVerified}
          />
        </>
      ),
    },
    {
      key: 'phone',
      label: 'Phone Number',
      value: formatProfilePhone(savedProfile.phone),
      icon: Phone,
      trailing:
        savedProfile.mobileVerified === true
          ? <AccountVerificationBadge verified />
          : null,
    },
    {
      key: 'dob',
      label: 'Date of Birth',
      value: savedProfile.dob,
      icon: Calendar,
    },
    {
      key: 'gender',
      label: 'Gender',
      value: savedProfile.gender,
      icon: Users,
    },
  ];

  return (
    <div className="my-account-page">
      <h1 className="account-sr">My Account</h1>

      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarUpload}
        hidden
        aria-label="Choose profile picture from gallery"
      />

      <MembershipCard
        onChangePhoto={() => avatarInputRef.current?.click()}
        photoBusy={photoBusy}
        hasCustomAvatar={hasCustomAvatar}
        onRemovePhoto={handleAvatarRemove}
        profile={savedProfile}
        loading={loading}
        loadError={loadError}
        onRetry={() => {
          setLoading(Boolean(token));
          setLoadError(
            token
              ? ''
              : 'Sign in to load your membership details.'
          );
          setRetry(v => v + 1);
        }}
      />

      <div
        className="account-tabs"
        role="tablist"
        aria-label="Account settings"
      >
        {tabs.map(({ label, icon: Icon }, index) => (
          <button
            key={label}
            ref={el => {
              tabRefs.current[index] = el;
            }}
            id={`account-tab-${index}`}
            type="button"
            role="tab"
            aria-selected={activeTab === label}
            aria-controls="account-panel"
            tabIndex={activeTab === label ? 0 : -1}
            className={activeTab === label ? 'active' : ''}
            onClick={() => selectTab(index)}
            onKeyDown={e => tabKey(e, index)}
          >
            <Icon size={20} strokeWidth={2} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {message && (
        <div className="account-success-message" role="status">
          {message}
        </div>
      )}

      {error && (
        <div className="account-error-message" role="alert">
          {error}
        </div>
      )}

      <section
        id="account-panel"
        className="account-panel"
        role="tabpanel"
        aria-labelledby={`account-tab-${tabs.findIndex(
          t => t.label === activeTab
        )}`}
        tabIndex={0}
      >
        <div key={activeTab} className="account-panel-animated">

          {activeTab === 'Profile' && (
            <>
              {!editing ? (
                <AccountSectionHeader
                  mode="readonly"
                  title="Personal Information"
                  editLabel="Edit Profile"
                  editDisabled={loading || Boolean(loadError) || !token}
                  onEdit={() => {
                    setProfile(savedProfile);
                    setPendingDiscard(null);
                    setMessage('');
                    setError('');
                    setEditing(true);
                  }}
                />
              ) : (
                <AccountSectionHeader
                  mode="edit"
                  icon={Pencil}
                  title="Edit Personal Information"
                  subtitle="Manage your personal and contact details."
                />
              )}

              {editing ? (
                <form
                  className="account-profile-form"
                  onSubmit={handleSave}
                  noValidate
                >
                  <fieldset className="account-fields" disabled={saving}>

                    <div className="account-form-field account-field-full">
                      <div className="account-field-label-row">
                        <label htmlFor="profile-name">Full Name</label>
                      </div>

                      <input
                        id="profile-name"
                        type="text"
                        name="name"
                        autoComplete="name"
                        maxLength={150}
                        required
                        value={profile.name}
                        onChange={handleChange}
                        aria-invalid={Boolean(profileValidationErrors.name)}
                        aria-describedby={
                          profileValidationErrors.name
                            ? 'profile-name-error'
                            : undefined
                        }
                      />

                      {profileValidationErrors.name && (
                        <small
                          id="profile-name-error"
                          className="account-field-error"
                          role="alert"
                        >
                          {profileValidationErrors.name}
                        </small>
                      )}
                    </div>

                    <div className="account-form-field">
                      <div className="account-field-label-row">
                        <label htmlFor="profile-email">Registered Email</label>
                        <AccountVerificationBadge
                          verified={savedProfile.emailVerified}
                        />
                      </div>

                      <div className="account-readonly-input">
                        <input
                          id="profile-email"
                          type="email"
                          name="email"
                          autoComplete="email"
                          value={savedProfile.email}
                          readOnly
                          aria-readonly="true"
                          aria-describedby="profile-email-help"
                        />

                        <Lock
                          size={16}
                          aria-hidden="true"
                          className="account-input-lock"
                        />
                      </div>

                      <small id="profile-email-help">
                        Your registered email address cannot be changed.
                      </small>
                    </div>

                    <div className="account-form-field">
                      <div className="account-field-label-row">
                        <label htmlFor="profile-phone">Phone Number</label>

                        {savedProfile.mobileVerified === true && (
                          <AccountVerificationBadge verified />
                        )}
                      </div>

                      {savedProfile.mobileVerified !== false ? (
                        <div className="account-readonly-input">
                          <input
                            id="profile-phone"
                            type="tel"
                            name="phone"
                            autoComplete="tel"
                            value={formatProfilePhone(savedProfile.phone) || ''}
                            placeholder="Not provided"
                            readOnly
                            aria-readonly="true"
                          />

                          <Lock
                            size={16}
                            aria-hidden="true"
                            className="account-input-lock"
                          />
                        </div>
                      ) : (
                        <div
                          className={[
                            'account-phone-input',
                            profileValidationErrors.phone ? 'is-invalid' : '',
                            saving ? 'is-disabled' : '',
                          ].filter(Boolean).join(' ')}
                        >
                          {!String(profile.phone || '').trim().startsWith('+') && (
                            <span className="account-phone-prefix" aria-hidden="true">
                              +91
                            </span>
                          )}

                          <input
                            id="profile-phone"
                            type="tel"
                            name="phone"
                            autoComplete="tel"
                            value={profile.phone}
                            placeholder="9876543210"
                            onChange={handleChange}
                            aria-invalid={Boolean(profileValidationErrors.phone)}
                            aria-describedby={
                              profileValidationErrors.phone
                                ? 'profile-phone-error'
                                : undefined
                            }
                          />
                        </div>
                      )}

                      {profileValidationErrors.phone && (
                        <small
                          id="profile-phone-error"
                          className="account-field-error"
                          role="alert"
                        >
                          {profileValidationErrors.phone}
                        </small>
                      )}
                    </div>

                    <div className="account-form-field">
                      <div className="account-field-label-row">
                        <label htmlFor="profile-dob">
                          Date of Birth <span>(optional)</span>
                        </label>
                      </div>

                      <input
                        id="profile-dob"
                        type="date"
                        name="dob"
                        autoComplete="bday"
                        max={todayIso}
                        value={profile.dob}
                        onChange={handleChange}
                        aria-invalid={Boolean(profileValidationErrors.dob)}
                        aria-describedby={
                          profileValidationErrors.dob
                            ? 'profile-dob-error'
                            : undefined
                        }
                      />

                      {profileValidationErrors.dob && (
                        <small
                          id="profile-dob-error"
                          className="account-field-error"
                          role="alert"
                        >
                          {profileValidationErrors.dob}
                        </small>
                      )}
                    </div>

                    <div className="account-form-field">
                      <div className="account-field-label-row">
                        <label htmlFor="profile-gender">
                          Gender <span>(optional)</span>
                        </label>
                      </div>

                      <select
                        id="profile-gender"
                        name="gender"
                        value={profile.gender}
                        onChange={handleChange}
                        aria-invalid={Boolean(profileValidationErrors.gender)}
                      >
                        <option value="">Not specified</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>

                      {profileValidationErrors.gender && (
                        <small className="account-field-error">
                          {profileValidationErrors.gender}
                        </small>
                      )}
                    </div>

                    {pendingDiscard && (
                      <div
                        className="account-discard-warning"
                        role="alertdialog"
                        aria-labelledby="account-discard-label"
                      >
                        <span id="account-discard-label">
                          You have unsaved changes. Discard them?
                        </span>

                        <div className="account-discard-actions">
                          <button
                            type="button"
                            className="account-cancel"
                            onClick={() => setPendingDiscard(null)}
                          >
                            Keep editing
                          </button>

                          <button
                            type="button"
                            className="account-discard-confirm"
                            onClick={() =>
                              discardProfileChanges(
                                pendingDiscard.type === 'tab'
                                  ? pendingDiscard.index
                                  : null
                              )
                            }
                          >
                            Discard changes
                          </button>
                        </div>
                      </div>
                    )}

                    <AccountFormActions
                      onCancel={cancelEdit}
                      submitLabel="Save Changes"
                      savingLabel="Saving..."
                      saving={saving}
                      submitDisabled={
                        !hasProfileChanges ||
                        hasProfileValidationErrors
                      }
                    />
                  </fieldset>
                </form>
              ) : (
                <AccountInfoGrid
                  items={profileInfoItems}
                  loading={loading}
                />
              )}
            </>
          )}

          {activeTab === 'Address' && (
            <AddressSection
              address={address}
              savedAddress={savedAddress}
              addressLoading={addressLoading}
              addressError={addressError}
              addressEditing={addressEditing}
              saving={saving}
              hasToken={Boolean(token)}
              onRetry={retryAddressLoad}
              onStartAdd={() => {
                setAddress(EMPTY_ADDRESS);
                setAddressEditing(true);
                setMessage('');
                setError('');
              }}
              onStartEdit={() => {
                setAddress(savedAddress);
                setAddressEditing(true);
                setMessage('');
                setError('');
              }}
              onCancelEdit={cancelAddressEdit}
              onChange={handleAddressChange}
              onPinChange={handleAddressPinChange}
              onSave={handleAddressSave}
            />
          )}

          {activeTab === 'Manage Password' && (
            <ManagePasswordSection
              passwordData={passwordData}
              saving={saving}
              email={savedProfile.email}
              hasPassword={savedProfile.hasPassword}
              currentPasswordError={currentPasswordError}
              hasToken={Boolean(token)}
              onChange={handlePasswordChange}
              onSubmit={handlePasswordSave}
              onCancel={() => {
                setPasswordData(EMPTY_PASSWORD);
                setCurrentPasswordError('');
                setError('');
                setMessage('');
              }}
              onForgotPassword={handleForgotPassword}
            />
          )}

          {activeTab === 'Bank Details' && (
            <BankDetails />
          )}

        </div>
      </section>
    </div>
  );
}
