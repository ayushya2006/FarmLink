export const listingStatuses = ["draft", "active", "paused", "sold"] as const;
export type ListingStatus = (typeof listingStatuses)[number];

export function parseListingPayload(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("A listing payload is required.");
  const value = input as Record<string, unknown>;
  const crop = String(value.crop ?? "").trim();
  const quantity = Number(value.quantity);
  const price = Number(value.price_per_unit);
  const unit = String(value.unit ?? "").trim();
  const location = String(value.location ?? "").trim();
  const status = String(value.status ?? "draft") as ListingStatus;
  if (crop.length < 2 || crop.length > 100) throw new Error("Crop name must be between 2 and 100 characters.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than zero.");
  if (!Number.isFinite(price) || price < 0) throw new Error("Price must be zero or greater.");
  if (!unit || unit.length > 20) throw new Error("A valid unit is required.");
  if (!location || location.length > 160) throw new Error("Location is required.");
  if (!listingStatuses.includes(status)) throw new Error("Invalid listing status.");
  const availableFrom = value.available_from ? String(value.available_from) : null;
  const availableUntil = value.available_until ? String(value.available_until) : null;
  if (availableFrom && availableUntil && availableFrom > availableUntil) throw new Error("Available until must be after available from.");
  return { crop, variety: String(value.variety ?? "").trim() || null, quality_grade: String(value.quality_grade ?? "").trim() || null, quantity, unit, price_per_unit: price, location, available_from: availableFrom, available_until: availableUntil, status };
}

export function jsonError(message: string, status = 400) { return Response.json({ error: message }, { status }); }
