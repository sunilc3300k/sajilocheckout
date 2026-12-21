"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

function isValidFee(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 100000;
}

export default function RegisterForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [storeName, setStoreName] = useState("");
  const [storeSlug, setStoreSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  function updateStoreName(value: string) {
    setStoreName(value);
    if (!slugEdited) {
      setStoreSlug(value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const valleyFeeNpr = Number(form.get("valleyFeeNpr"));
    const outsideValleyDefaultNpr = Number(form.get("outsideValleyDefaultNpr"));
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.get("fullName"),
          email: form.get("email"),
          phone: form.get("phone"),
          password: form.get("password"),
          storeName,
          storeSlug,
          valleyFeeNpr,
          outsideValleyDefaultNpr,
        }),
      });
      let result: unknown;
      try {
        result = await response.json();
      } catch (parseError) {
        if (!(parseError instanceof SyntaxError)) throw parseError;
        if (!response.ok) {
          throw new Error(`Could not create your account (server error ${response.status}). Please try again.`);
        }
        throw new Error("The server returned an invalid response. Please try again.");
      }
      if (!response.ok) {
        const message =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : `Could not create your account (server error ${response.status}). Please try again.`;
        throw new Error(message);
      }
      router.replace("/dashboard");
    } catch (registerError) {
      setError(registerError instanceof Error ? registerError.message : "Could not create your account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="signin-form register-form" onSubmit={submit}>
      <label htmlFor="full-name">Your name</label>
      <input id="full-name" name="fullName" autoComplete="name" required maxLength={100} />
      <label htmlFor="register-email">Email address</label>
      <input id="register-email" name="email" type="email" autoComplete="email" required maxLength={254} />
      <label htmlFor="register-phone">Phone number <span>10 digits</span></label>
      <input id="register-phone" name="phone" type="tel" autoComplete="tel-national" inputMode="numeric" pattern="[0-9]{10}" required maxLength={10} placeholder="98XXXXXXXX" title="Enter a 10-digit Nepali phone number" />
      <label htmlFor="new-password">Password <span>At least 8 characters</span></label>
      <input id="new-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} />

      <div className="register-divider"><span>Your store</span></div>
      <label htmlFor="store-name">Store name</label>
      <input id="store-name" value={storeName} onChange={(event) => updateStoreName(event.target.value)} required maxLength={100} />
      <label htmlFor="store-slug">Checkout link</label>
      <div className="slug-input"><span>hamrocheckout.np/</span><input id="store-slug" value={storeSlug} onChange={(event) => { setSlugEdited(true); setStoreSlug(event.target.value.toLowerCase()); }} required minLength={3} maxLength={50} pattern="[a-z0-9](?:[a-z0-9]|-)*[a-z0-9]" /></div>
      <div className="register-fees">
        <label htmlFor="valley-fee">Inside Valley delivery (NPR)<input id="valley-fee" name="valleyFeeNpr" type="number" min={0} max={100000} defaultValue={150} required /></label>
        <label htmlFor="outside-fee">Outside Valley default (NPR)<input id="outside-fee" name="outsideValleyDefaultNpr" type="number" min={0} max={100000} defaultValue={250} required /></label>
      </div>
      <button className="advance-order" type="submit" disabled={submitting}>
        {submitting ? "Creating account…" : "Create seller account"}
      </button>
      {error && <p className="dashboard-alert" role="alert">{error}</p>}
    </form>
  );
}
