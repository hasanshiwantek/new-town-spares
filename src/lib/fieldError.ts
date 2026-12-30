// Ties a form field to its error text for screen readers:
//   <Input id="city" {...fieldErrorProps("city", errors.city)} />
//   {errors.city && <p id={fieldErrorId("city")}>…</p>}
export const fieldErrorId = (fieldId: string) => `${fieldId}-error`;

export const fieldErrorProps = (fieldId: string, error: unknown) =>
  error
    ? { "aria-invalid": true, "aria-describedby": fieldErrorId(fieldId) }
    : {};
