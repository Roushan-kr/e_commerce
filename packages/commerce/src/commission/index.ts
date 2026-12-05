import { CommerceError } from '../errors';

export interface CommissionCalculation {
  subtotalEligiblePaise: number;
  commissionRateBps: number;
  commissionPaise: number;
  merchantAmountPaise: number;
}

/**
 * Calculates platform commission and merchant payable in integer paise.
 * Uses half-up integer rounding: floor((subtotal * bps + 5000) / 10000).
 * Never uses floating-point arithmetic.
 */
export function calculateCommissionPaise(
  subtotalEligiblePaise: number,
  commissionRateBps: number,
): CommissionCalculation {
  if (!Number.isSafeInteger(subtotalEligiblePaise) || subtotalEligiblePaise < 0) {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Eligible subtotal must be non-negative integer paise');
  }
  if (!Number.isSafeInteger(commissionRateBps) || commissionRateBps < 0 || commissionRateBps > 10000) {
    throw new CommerceError('VALIDATION_ERROR', 400, 'Commission bps must be between 0 and 10000');
  }

  const commissionPaise = Math.floor((subtotalEligiblePaise * commissionRateBps + 5000) / 10000);
  const merchantAmountPaise = subtotalEligiblePaise - commissionPaise;

  return {
    subtotalEligiblePaise,
    commissionRateBps,
    commissionPaise,
    merchantAmountPaise,
  };
}
