# Smart Rehab App

Mobile app for the Smart Rehab knee brace (SDU, EXT E26 team project). The brace has sensors (IMUs, potentiometer, EMG, pressure film) and sends data over Bluetooth to this app.

Current status: connects to the brace over BLE (Live and Info characteristics), records exercise sessions on the phone (SQLite), and shows real progress with Duolingo-style points, streaks and unlocks. A simulated brace and a replay of a real brace recording are built in for demos.

Stack: Expo SDK 57, React Native, TypeScript, Expo Router (file-based routing in `src/app/`), expo-sqlite, react-native-ble-plx, Supabase auth.

## Dev container (no local Node.js needed)

The repo has a `.devcontainer`. In VS Code with Docker running, choose **Dev Containers: Reopen in Container**. It installs dependencies automatically. You can also run single commands with Docker:

```powershell
docker run --rm -v "${PWD}:/app" -v smart-rehab-node-modules:/app/node_modules -w /app node:22-bookworm npx jest
```

## Prerequisites (Windows)

Install Node.js LTS:

```powershell
winget install OpenJS.NodeJS.LTS
```

Close and reopen PowerShell, then check:

```powershell
node -v
```

Android Studio is optional. You only need it to run an Android emulator (see [Android emulator](#android-emulator-windows)).

### PowerShell execution policy

If `npm` or `npx` fails with "running scripts is disabled on this system", run once:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

Or use `npm.cmd` and `npx.cmd` instead of `npm` and `npx`.

## Setup

Clone with SSH:

```powershell
git clone git@github.com:Smart-Rehab-E26/smart-rehab-app.git
```

Or with HTTPS:

```powershell
git clone https://github.com/Smart-Rehab-E26/smart-rehab-app.git
```

Install dependencies:

```powershell
cd smart-rehab-app
npm install
```

## Run

```powershell
npx expo start
```

Then:

- Press `a` to open the Android emulator.
- Press `w` to open in a web browser.
- Or scan the QR code with the Expo Go app on your phone.

### Expo Go on a phone

- Phone and PC must be on the same Wi-Fi.
- If Windows Firewall asks, allow Node.js on private networks.
- If the network blocks the connection (for example university Wi-Fi), use a tunnel:

```powershell
npx expo start --tunnel
```

Expo Go may ask you to sign in. Create a free account at https://expo.dev, then:

```powershell
npx expo login
```

Sign in to the same account in Expo Go.

## Android emulator (Windows)

1. Install Android Studio:

   ```powershell
   winget install Google.AndroidStudio
   ```

2. Open Android Studio. On first launch choose Standard setup and accept the licenses.
3. Create a virtual device: More Actions > Virtual Device Manager > +. Pick a Pixel device with the latest Google Play image.
4. Set `ANDROID_HOME` and `PATH`:

   ```powershell
   [Environment]::SetEnvironmentVariable("ANDROID_HOME", "$env:LOCALAPPDATA\Android\Sdk", "User")
   [Environment]::SetEnvironmentVariable("Path", [Environment]::GetEnvironmentVariable("Path","User") + ";$env:LOCALAPPDATA\Android\Sdk\platform-tools;$env:LOCALAPPDATA\Android\Sdk\emulator", "User")
   ```

5. Close and reopen the terminal.
6. Start the emulator from the Virtual Device Manager, then check that it is detected:

   ```powershell
   adb devices
   ```

If the emulator complains about hardware acceleration, enable "Windows Hypervisor Platform" in Windows Features (search "Turn Windows features on or off") and restart.

## iOS

iOS apps cannot be built on Windows. Windows users test on an iPhone with Expo Go only (see [Expo Go on a phone](#expo-go-on-a-phone)).

### Mac (Victor only)

Install Xcode from the App Store, connect the iPhone, then:

```bash
npx expo run:ios --device
```

Builds signed with a free Apple ID expire after 7 days and must be reinstalled.

## Bluetooth

The app uses `react-native-ble-plx`, so **Expo Go cannot connect to the brace**. Use a development build: `npx expo run:android` on Windows, or the Mac for iOS. In Expo Go and on web the app still runs; pick the demo brace instead.

Connect the brace from **Profile → Smart brace → Connect brace**. The app scans for the brace service UUID, raises the MTU on Android, reads Info and subscribes to Live. The brace is remembered and reconnects automatically.

No brace at hand? On the same screen choose **Simulated** (75 Hz knee bends) or **Replay** (the packets recorded from the real brace in `src/sensors/knee-brace-capture.ts`).

## Gamification

- +10 points for every exercise completed successfully (all reps, target angle reached, at least 70 % clean reps). Otherwise a sad face shows what went wrong.
- Daily streak: consecutive days with at least one completed exercise.
- A new exercise unlocks every 50 points (`UNLOCK_STEP` in `src/data/exercises.ts`).

## Before pushing

```powershell
npx tsc --noEmit
npx expo lint
npm test
```

To add a dependency, use `npx expo install <package>` instead of `npm install <package>`. It picks versions compatible with the Expo SDK.

## Project structure

```
src/
  app/                       Screens (Expo Router, file-based routing)
    _layout.tsx              Root layout, auth guard
    (auth)/                  Sign in / sign up
    (app)/_layout.tsx        SQLite + brace providers, tabs
    (app)/index.tsx          Summary
    (app)/exercises/         Exercise list and the live session screen ([exerciseId].tsx)
    (app)/progress.tsx       Progress
    (app)/profile/           Profile, rehab profile form (edit.tsx), brace connection (brace.tsx)
  ble/
    protocol.ts              28-byte brace record parser/encoder (+ tests)
    transport.ts             react-native-ble-plx connection (transport.web.ts stub for web)
    brace-context.tsx        BraceProvider: one shared connection, reconnect, simulators
  db/
    schema.ts                SQLite migrations
    repository.ts            Profile, sessions and raw sample chunks
    recorder.ts              Saves an exercise attempt once per second
    recovery.ts              Rebuilds sessions interrupted by a crash
  stats/                     Pure logic with tests: rep counting, gamification, summaries, treatment dates
  sensors/                   Simulated and replayed brace sources
  data/exercises.ts          Exercise catalogue with unlock thresholds
  components/                UI components
  hooks/                     Data hooks (sessions, profile, progress)
  constants/theme.ts         Colors and theme
```