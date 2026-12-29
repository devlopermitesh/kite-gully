# CI and Android releases

## Continuous integration

`.github/workflows/ci.yml` runs for pushes to `main`, pull requests targeting `main`, and as a reusable workflow in the Android release pipeline. It installs the npm workspaces with `npm ci`, then runs typecheck, lint, tests, and build. The root build runs typecheck first and then builds the Vite client; `shared` is consumed from TypeScript source and has no separate build output.

Lint tooling is not currently configured in this repository. The workflow reports this and fails the lint check instead of claiming success. A suitable next step is ESLint with `typescript-eslint` and a root `npm run lint` script covering `client`, `server`, and `shared`. This requires adding development dependencies, so no lint dependency was added as part of this setup. CI and Android release runs will remain blocked until lint tooling is configured.

## GitHub configuration

Add these Actions repository secrets:

| Secret | Purpose |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 encoded Android upload keystore |
| `ANDROID_KEYSTORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Upload key alias |
| `ANDROID_KEY_PASSWORD` | Upload key password |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Google Play service account JSON text (only needed for Play upload) |
| `DISCORD_WEBHOOK_URL` | Discord webhook URL (optional; reporting errors never fail a pipeline) |

Add these Actions repository variables:

| Variable | Purpose |
| --- | --- |
| `ANDROID_PACKAGE_NAME` | Google Play package name; defaults to `com.kitegully.app` |
| `ANDROID_UPLOAD_CERT_SHA256` | SHA-256 fingerprint of the upload certificate, with or without colons |
| `VITE_SERVER_URL` | Online game server URL embedded into the web build; empty keeps online play disabled |

Create the upload keystore and service account outside this repository. Store the keystore as a single-line Base64 secret. Never commit the original keystore or service account JSON. The Google Play service account must have access to the app and the Android Publisher API must be enabled. Google Play requires an initial manual app upload before API publishing can work.

## Release workflow

The Android release workflow is manual and accepts runs only from `main`. It runs the reusable CI workflow first. Then it builds the web client with `VITE_SERVER_URL`, syncs Capacitor, builds a signed release AAB with JDK 21, and compares the AAB certificate SHA-256 with `ANDROID_UPLOAD_CERT_SHA256`. The decoded keystore exists only in the runner temporary directory during the build and is deleted when that step ends. The AAB artifact is retained for seven days. Play upload is optional and uses the selected `internal` or `alpha` testing track; alpha is closed testing.

The Gradle version defaults remain `versionCode 1` and `versionName 1.0` for local builds. CI passes release values through `-PversionCode` and `-PversionName`. Android version codes must be positive, unique, and greater than every previously uploaded code.

## First release run

1. Add the secrets and variables above. For a bundle-only run, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` can be omitted.
2. Ensure the lint check is configured and the `main` CI workflow succeeds. Until lint is configured, CI intentionally fails and the release workflow stops before Android packaging.
3. In GitHub, open **Actions → Android release → Run workflow**, select `main`, and enter a new version name and unused version code.
4. Keep **upload_to_play** disabled to create and inspect an AAB artifact first. Set release notes if you intend to upload in the same run.
5. For Play upload, select `internal` or `alpha`, enable **upload_to_play**, and ensure the service account secret is present. The workflow uploads to the chosen testing track.

The CI and release workflows post Discord embeds for pushes to `main` and release runs when `DISCORD_WEBHOOK_URL` exists. Each report includes job results and a link to the run; notifications are disabled in the payload.

## Scope

The server remains manually deployed on Railway. This pipeline has no Railway deployment step or Railway token. The Socket.IO client and server both specify WebSocket transport.
