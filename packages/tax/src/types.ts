export class TaxError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'TaxError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type TaxPricingMode = 'exclusive' | 'inclusive';
export type SupplyType = 'intra_state' | 'inter_state';

export interface TaxLineInput {
  itemKey: string;
  description: string;
  quantity: number;
  unitPricePaise: number;
  discountPaise: number;
  hsnSacCode: string;
  taxClassificationCode: string;
  gstRateBps: number;
  pricingMode: TaxPricingMode;
  isExempt?: boolean;
  isZeroRated?: boolean;
}

export interface TaxLineResult {
  itemKey: string;
  description: string;
  hsnSacCode: string;
  taxClassificationCode: string;
  pricingMode: TaxPricingMode;
  gstRateBps: number;
  isExempt: boolean;
  isZeroRated: boolean;
  quantity: number;
  grossAmountPaise: number;
  discountPaise: number;
  netAmountPaise: number;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  totalAmountPaise: number;
}

export interface SuborderTaxInput {
  merchantId: string;
  sellerStateCode: string;
  customerStateCode: string;
  registrationType?: 'regular' | 'composition' | 'unregistered';
  shippingPaise?: number;
  shippingGstRateBps?: number;
  lines: TaxLineInput[];
}

export interface SuborderTaxResult {
  merchantId: string;
  sellerStateCode: string;
  placeOfSupplyStateCode: string;
  supplyType: SupplyType;
  taxableAmountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  totalTaxPaise: number;
  shippingPaise: number;
  shippingTaxablePaise: number;
  shippingCgstPaise: number;
  shippingSgstPaise: number;
  shippingIgstPaise: number;
  shippingTaxPaise: number;
  customerPayableTaxPaise: number;
  totalAmountPaise: number;
  lines: TaxLineResult[];
}
