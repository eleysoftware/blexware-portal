import type { ServicePackage } from "@/lib/packages";
/** Pure order accounting; all money is integer cents. */
export function orderBalance(totalCents: number, capturedCents: number): number {
  return Math.max(0, totalCents - capturedCents);
}
export function requiredPaymentCaptured(requiredCents: number, capturedCents: number): boolean {
  return requiredCents > 0 && capturedCents >= requiredCents;
}
export function assertSandboxPaymentTest(environment: string): void {
  if (environment !== "sandbox") throw new Error("Payment tests must use PayPal sandbox, never live settings.");
}
export type PackageOrder = {
  id: string; order_number: string; quote_id: string; package_snapshot: ServicePackage;
  total_cents: number; required_payment_cents: number; amount_paid_cents: number;
  payment_status: string; status: string; activated_at: string | null; activation_error: string | null;
  activation_attempts: number; created_at: string; payment_option: string;
};
