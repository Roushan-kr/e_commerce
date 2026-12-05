import { SupplyType, TaxError } from './types';

export const INDIAN_STATE_CODES: Record<string, string> = {
  '01': 'Jammu and Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra and Nagar Haveli and Daman and Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

const STATE_NAME_TO_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(INDIAN_STATE_CODES).map(([code, name]) => [name.toLowerCase(), code]),
);

STATE_NAME_TO_CODE['ka'] = '29';
STATE_NAME_TO_CODE['mh'] = '27';
STATE_NAME_TO_CODE['dl'] = '07';
STATE_NAME_TO_CODE['hr'] = '06';
STATE_NAME_TO_CODE['tn'] = '33';
STATE_NAME_TO_CODE['gj'] = '24';
STATE_NAME_TO_CODE['up'] = '09';
STATE_NAME_TO_CODE['wb'] = '19';
STATE_NAME_TO_CODE['ts'] = '36';
STATE_NAME_TO_CODE['ap'] = '37';
STATE_NAME_TO_CODE['kl'] = '32';
STATE_NAME_TO_CODE['rj'] = '08';
STATE_NAME_TO_CODE['pb'] = '03';

export function normalizeStateCode(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new TaxError('INVALID_STATE_CODE', 'State code or state name is required', 400);
  }

  if (/^\d{2}$/.test(trimmed) && INDIAN_STATE_CODES[trimmed]) {
    return trimmed;
  }

  const mapped = STATE_NAME_TO_CODE[trimmed.toLowerCase()];
  if (mapped) {
    return mapped;
  }

  throw new TaxError('INVALID_STATE_CODE', `Unsupported Indian state code/name: ${input}`, 400);
}

export function resolvePlaceOfSupply(params: {
  sellerStateCode: string;
  shippingStateOrCode: string;
}): {
  sellerStateCode: string;
  placeOfSupplyStateCode: string;
  supplyType: SupplyType;
} {
  const sellerStateCode = normalizeStateCode(params.sellerStateCode);
  const placeOfSupplyStateCode = normalizeStateCode(params.shippingStateOrCode);
  const supplyType: SupplyType =
    sellerStateCode === placeOfSupplyStateCode ? 'intra_state' : 'inter_state';

  return {
    sellerStateCode,
    placeOfSupplyStateCode,
    supplyType,
  };
}
