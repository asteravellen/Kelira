# Kelira Android

Native Android app foundation using Kotlin and Jetpack Compose. Open `apps/android` in Android Studio and sync Gradle. The emulator API base URL defaults to `http://10.0.2.2:4000/`; use an HTTPS URL for production builds.

Implemented: Compose sign-in and registration UI wired to `POST /v1/auth/login` and `POST /v1/auth/register`.

Not implemented yet: secure token persistence/refresh, video feed and player, creator upload, offline downloads, Shorts, Live, and Creator Studio screens. The manifest currently permits cleartext HTTP for local emulator development; remove that permission and configure HTTPS before release.
