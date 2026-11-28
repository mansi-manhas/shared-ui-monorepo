# @mansi-manhas/auth-ui

These are authentication forms: login, signup, forgot/reset password, `PasswordInput` and `SocialLoginButtons`.

- Build form fields from `@mansi-manhas/components-ui` primitives instead of using raw MUI directly where a primitive exists. If you need a new primitive, add it to components-ui first and rebuild that package.
- Shared validation lives in `src/utils/validation.ts`. Reuse it rather than writing validation inline in each form.
- Each form exports a `<Name>Props` and a `<Name>Data` type, the shape passed to `onSubmit`. Both are part of the public API, so changing a `Data` shape is a breaking change.
- These are presentational components. They never call an auth backend themselves. The consumer passes in submit handlers.
