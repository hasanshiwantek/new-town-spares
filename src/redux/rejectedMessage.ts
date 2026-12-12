// The message to show for a rejected thunk. rejectWithValue puts the backend's
// message in `payload` (a string, or an object with `message`); RTK then sets
// `error.message` to the generic "Rejected", which should never reach the UI.
export function rejectedMessage(
  action: { payload?: unknown; error?: { message?: string } },
  fallback: string,
): string {
  const { payload } = action;
  if (typeof payload === "string" && payload.trim()) return payload;
  if (payload && typeof payload === "object") {
    const message = (payload as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  // A thrown error (not rejectWithValue) keeps its own message
  const thrown = action.error?.message;
  if (thrown && thrown !== "Rejected") return thrown;
  return fallback;
}
