export const EMPTY_ADDRESS = {
  house: '',
  area: '',
  landmark: '',
  pinCode: '',
  locality: '',
  city: '',
  state: '',
};

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const INDIAN_STATE_OPTIONS = INDIAN_STATES.map((state, index) => ({
  value: state,
  label: state,
  keywords: index < 28 ? 'state' : 'union territory ut',
}));

const ADDRESS_KEYS = ['house', 'area', 'landmark', 'pinCode', 'locality', 'city', 'state'];

function asText(value) {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

export function mapAddress(data) {
  const source = data && typeof data === 'object'
    ? (data.address && typeof data.address === 'object' ? data.address : data)
    : {};

  return {
    house: asText(source.house),
    area: asText(source.area),
    landmark: asText(source.landmark),
    pinCode: asText(source.pin_code ?? source.pinCode),
    locality: asText(source.locality),
    city: asText(source.city),
    state: asText(source.state),
  };
}

export function toBackendAddress(address) {
  return {
    house: asText(address?.house).trim(),
    area: asText(address?.area).trim(),
    landmark: asText(address?.landmark).trim(),
    pin_code: asText(address?.pinCode).trim(),
    locality: asText(address?.locality).trim(),
    city: asText(address?.city).trim(),
    state: asText(address?.state),
  };
}

export function hasSavedAddress(address) {
  if (!address || typeof address !== 'object') return false;
  return ADDRESS_KEYS.some(key => typeof address[key] === 'string' && address[key].trim().length > 0);
}

export function validateAddressDraft(draft = {}) {
  const errors = {};
  if (!asText(draft.house).trim()) errors.house = 'Enter your house, flat, building, or street.';
  if (!asText(draft.area).trim()) errors.area = 'Enter your area, street, or sector.';

  const pinCode = asText(draft.pinCode).trim();
  if (!pinCode) errors.pinCode = 'Enter your 6-digit PIN code.';
  else if (!/^\d{6}$/.test(pinCode)) errors.pinCode = 'Enter a valid 6-digit PIN code.';

  if (!asText(draft.locality).trim()) errors.locality = 'Enter your locality.';
  if (!asText(draft.city).trim()) errors.city = 'Enter your city or district.';
  if (!asText(draft.state).trim()) errors.state = 'Select your state or union territory.';
  return errors;
}

export function hasAddressChanged(draft = {}, saved = {}) {
  return ADDRESS_KEYS.some(key => asText(draft[key]).trim() !== asText(saved[key]).trim());
}

export function getAccountErrorMessage(err, context = 'account') {
  if (err?.response?.status === 401) {
    return 'Your session has expired. Please log in again.';
  }

  if (err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')) {
    return context === 'address'
      ? 'Address request timed out. Please try again.'
      : 'Request timed out. Please try again.';
  }

  if (!err?.response) {
    return 'Unable to connect to the server. Please check your connection and try again.';
  }

  const data = err.response.data;

  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error;
  }

  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }

  if (Array.isArray(data?.error) && data.error.length) {
    return data.error.join(', ');
  }

  if (data && typeof data === 'object') {
    const firstError = Object.values(data).flat()[0];
    if (typeof firstError === 'string' && firstError.trim()) {
      return firstError;
    }
  }

  return context === 'address'
    ? 'Unable to load your address right now. Please try again.'
    : 'Something went wrong. Please try again.';
}
