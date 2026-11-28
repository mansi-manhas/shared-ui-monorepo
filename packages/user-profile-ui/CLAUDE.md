# @mansi-manhas/user-profile-ui

Components for user profiles and settings: `UserProfileCard`, `UserAvatar`, `UserDetails`, `ProfileHeader`, `ProfileForm` and `AccountSettings`.

- The shared `UserProfile` type is in `src/types.ts` and is exported publicly. Adding a required field to it breaks consumers. Add new fields as optional, or use a major changeset.
- `UserAvatar` wraps the components-ui `Avatar` and adds presence status (`UserPresenceStatus`). Put generic avatar changes in components-ui, not here.
- `ProfileFormData` and `NotificationPreferences` are what consumers pass back on submit or change. Treat their shapes as public API.
