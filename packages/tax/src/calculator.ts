import { resolvePlaceOfSupply } from './place-of-supply';
import {
  SuborderTaxInput,
  SuborderTaxResult,
  SupplyType,
  TaxError,
  TaxLineInput,
  TaxLineResult,
} from './types';

function splitTaxBySupplyType(
  totalTaxPaise: number,
  supplyType: SupplyType,
): { cgstPaise: number; sgstPaise: number; igstPaise: number } {
  if (totalTaxPaise <= 0) {
    return { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 };
  }
  if (supplyType === 'inter_state') {
    return { cgstPaise: 0, sgstPaise: 0, igstPaise: totalTaxPaise };
  }
  const cgstPaise = Math.trunc(totalTaxPaise / 2);
  const sgstPaise = totalTaxPaise - cgstPaise;
  return { cgstPaise, sgstPaise, igstPaise: 0 };
}

export function calculateLineGst(
  line: TaxLineInput,
  supplyType: SupplyType,
  canChargeGst = true,
): TaxLineResult {
  if (!Number.isInteger(line.quantity) || line.quantity < 0) {
    throw new TaxError('INVALID_QUANTITY', `Invalid quantity for ${line.itemKey}`, 400);
  }
  if (!Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
    throw new TaxError('INVALID_PRICE', `Invalid unit price for ${line.itemKey}`, 400);
  }
  if (!Number.isInteger(line.discountPaise) || line.discountPaise < 0) {
    throw new TaxError('INVALID_DISCOUNT', `Invalid discount for ${line.itemKey}`, 400);
  }

  const grossAmountPaise = line.unitPricePaise * line.quantity;
  const discountPaise = Math.min(line.discountPaise, grossAmountPaise);
  const netAmountPaise = Math.max(0, grossAmountPaise - discountPaise);

  const isExempt = Boolean(line.isExempt);
  const isZeroRated = Boolean(line.isZeroRated);
  const effectiveRateBps =
    !canChargeGst || isExempt || isZeroRated || line.gstRateBps <= 0 ? 0 : line.gstRateBps;

  let taxableAmountPaise = netAmountPaise;
  let totalTaxPaise = 0;
  let totalAmountPaise = netAmountPaise;

  if (effectiveRateBps > 0 && netAmountPaise > 0) {
    if (line.pricingMode === 'inclusive') {
      taxableAmountPaise = Math.round((netAmountPaise * 10_000) / (10_000 + effectiveRateBps));
      totalTaxPaise = netAmountPaise - taxableAmountPaise;
      totalAmountPaise = netAmountPaise;
    } else {
      taxableAmountPaise = netAmountPaise;
      totalTaxPaise = Math.round((taxableAmountPaise * effectiveRateBps) / 10_000);
      totalAmountPaise = taxableAmountPaise + totalTaxPaise;
    }
  }

  const split = splitTaxBySupplyType(totalTaxPaise, supplyType);

  return {
    itemKey: line.itemKey,
    description: line.description,
    hsnSacCode: line.hsnSacCode,
    taxClassificationCode: line.taxClassificationCode,
    pricingMode: line.pricingMode,
    gstRateBps: effectiveRateBps,
    isExempt,
    isZeroRated,
    quantity: line.quantity,
    grossAmountPaise,
    discountPaise,
    netAmountPaise,
    taxableAmountPaise,
    cgstPaise: split.cgstPaise,
    sgstPaise: split.sgstPaise,
    igstPaise: split.igstPaise,
    totalTaxPaise,
    totalAmountPaise,
  };
}

export function calculateSuborderTax(input: SuborderTaxInput): SuborderTaxResult {
  const { sellerStateCode, placeOfSupplyStateCode, supplyType } = resolvePlaceOfSupply({
    sellerStateCode: input.sellerStateCode,
    shippingStateOrCode: input.customerStateCode,
  });

  const canChargeGst =
    input.registrationType === undefined || input.registrationType === 'regular';

  const lines = input.lines.map((line) => calculateLineGst(line, supplyType, canChargeGst));

  let taxableAmountPaise = 0;
  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  let totalTaxPaise = 0;
  let customerPayableTaxPaise = 0;
  let itemsTotalPaise = 0;

  for (const line of lines) {
    taxableAmountPaise += line.taxableAmountPaise;
    cgstPaise += line.cgstPaise;
    sgstPaise += line.sgstPaise;
    igstPaise += line.igstPaise;
    totalTaxPaise += line.totalTaxPaise;
    if (line.pricingMode === 'exclusive') {
      customerPayableTaxPaise += line.totalTaxPaise;
    }
    itemsTotalPaise += line.totalAmountPaise;
  }

  const shippingPaise = input.shippingPaise ?? 0;
  const shippingRateBps = canChargeGst
    ? (input.shippingGstRateBps ??
      lines.reduce((max, l) => (l.gstRateBps > max ? l.gstRateBps : max), 0))
    : 0;

  const shippingTaxablePaise = shippingPaise;
  const shippingTaxPaise =
    shippingPaise > 0 && shippingRateBps > 0
      ? Math.round((shippingPaise * shippingRateBps) / 10_000)
      : 0;
  const shippingSplit = splitTaxBySupplyType(shippingTaxPaise, supplyType);

  taxableAmountPaise += shippingTaxablePaise;
  cgstPaise += shippingSplit.cgstPaise;
  sgstPaise += shippingSplit.sgstPaise;
  igstPaise += shippingSplit.igstPaise;
  totalTaxPaise += shippingTaxPaise;
  customerPayableTaxPaise += shippingTaxPaise;

  return {
    merchantId: input.merchantId,
    sellerStateCode,
    placeOfSupplyStateCode,
    supplyType,
    taxableAmountPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    totalTaxPaise,
    shippingPaise,
    shippingTaxablePaise,
    shippingCgstPaise: shippingSplit.cgstPaise,
    shippingSgstPaise: shippingSplit.sgstPaise,
    shippingIgstPaise: shippingSplit.igstPaise,
    shippingTaxPaise,
    customerPayableTaxPaise,
    totalAmountPaise: itemsTotalPaise + shippingPaise + shippingTaxPaise,
    lines,
  };
}
