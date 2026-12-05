// The shopper's location from /api/detect-country, fetched once per page load.
// That route calls an IP-geolocation service, and the storefront asks for it
// from several places (currency on first visit, cart, checkout, signup), so
// every caller shares one request.

// The route always returns these four (falling back to US and empty strings)
export type DetectedCountry = {
  country_code: string;
  state: string;
  city: string;
  zip: string;
  state_name?: string;
  ip?: string;
};

let pending: Promise<DetectedCountry> | null = null;

export function getDetectedCountry(): Promise<DetectedCountry> {
  if (!pending) {
    pending = fetch("/api/detect-country")
      .then((res) => {
        if (!res.ok) throw new Error(`detect-country failed: ${res.status}`);
        return res.json();
      })
      .catch((err) => {
        // Don't cache a failure: the next caller tries again
        pending = null;
        throw err;
      });
  }
  return pending;
}
