import { expect, test } from "@playwright/test";
import { orderBalance, requiredPaymentCaptured, assertSandboxPaymentTest } from "../../src/lib/orders";

test("a $750 deposit on a $1,500 package leaves $750", () => { expect(orderBalance(150_000,75_000)).toBe(75_000); });
test("a full $1,500 capture leaves no balance", () => { expect(orderBalance(150_000,150_000)).toBe(0); });
test("kickoff waits until the entire required deposit is captured", () => {
  expect(requiredPaymentCaptured(75_000,74_999)).toBe(false);
  expect(requiredPaymentCaptured(75_000,75_000)).toBe(true);
});
test("an unconfigured zero deposit never activates a project", () => { expect(requiredPaymentCaptured(0,0)).toBe(false); });
test("payment test safety refuses live or unknown environments", () => {
  expect(() => assertSandboxPaymentTest("live")).toThrow(/sandbox/);
  expect(() => assertSandboxPaymentTest("")).toThrow(/sandbox/);
  expect(() => assertSandboxPaymentTest("sandbox")).not.toThrow();
});
