import { describe, expect, it } from "vitest";
import { isValidPushEndpoint } from "@/lib/pushEndpoint";

describe("isValidPushEndpoint", () => {
  it("acepta endpoints habituales de Web Push", () => {
    expect(isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc1234567890123456789")).toBe(true);
    expect(isValidPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/abc1234567890123456789")).toBe(true);
    expect(isValidPushEndpoint("https://web.push.apple.com/Qwerty12345678901234567890")).toBe(true);
    expect(isValidPushEndpoint("https://example.notify.windows.com/w/?token=abc12345678901234567890")).toBe(true);
  });

  it("rechaza destinos arbitrarios, credenciales, puertos no estándar y URLs con query/hash", () => {
    expect(isValidPushEndpoint("https://127.0.0.1/admin/endpoint-12345678901234567890")).toBe(false);
    expect(isValidPushEndpoint("https://attacker.example/fcm/send/abc1234567890123456789")).toBe(false);
    expect(isValidPushEndpoint("https://user:pass@fcm.googleapis.com/fcm/send/abc1234567890123456789")).toBe(false);
    expect(isValidPushEndpoint("https://fcm.googleapis.com:8443/fcm/send/abc1234567890123456789")).toBe(false);
    expect(isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc1234567890123456789?x=1")).toBe(false);
    expect(isValidPushEndpoint("javascript:alert(1)")).toBe(false);
    expect(isValidPushEndpoint("https://fcm.googleapis.com/x")).toBe(false);
    expect(isValidPushEndpoint(null)).toBe(false);
  });
});
