import { test } from "node:test";
import assert from "node:assert/strict";
import { ageOn, isAdult } from "./age.js";
import { RegisterRequest } from "./auth.js";

test("věk se počítá až od narozenin", () => {
  assert.equal(ageOn("2008-12-13", "2026-12-12"), 17);
  assert.equal(ageOn("2008-12-12", "2026-12-12"), 18);
  assert.equal(isAdult("2008-12-13", "2026-12-12"), false);
});

test("registrace odmítne nezletilého", () => {
  const base = { email: "a@b.cz", password: "dlouhe-heslo-123", country: "CZ", locale: "cs", acceptedTermsVersion: "1", acceptedPrivacyVersion: "1" };
  assert.equal(RegisterRequest.safeParse({ ...base, birthDate: "2015-01-01" }).success, false);
  assert.equal(RegisterRequest.safeParse({ ...base, birthDate: "1990-01-01" }).success, true);
});
