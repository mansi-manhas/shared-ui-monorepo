# Bugs

Known bugs found while working on the libraries that aren't fixed yet and aren't covered by an `it.fails` test.

## user-profile-ui

### ProfileForm doesn't handle an `onSave` that rejects

`packages/user-profile-ui/src/components/ProfileForm.tsx:64-67`

`handleSubmit` awaits `onSave` inside `try { ... } finally { ... }` with no `catch`. If the consumer's `onSave` returns a rejected promise, the `finally` resets the busy state, but the rejection escapes the submit handler as an unhandled promise rejection. The form shows nothing to the user, and the consumer gets no error callback.

No test covers this: Vitest reports the unhandled rejection as an error, so a test would fail the suite rather than document the bug with `it.fails`.
