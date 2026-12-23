# Smart Rehab App

Mobile app for the Smart Rehab knee brace (SDU, EXT E26 team project). The brace has sensors (IMUs, potentiometer, EMG, pressure film) and sends data over Bluetooth to this app.

Current status: connects to the brace over BLE (Live and Info characteristics), records exercise sessions on the phone (SQLite), and shows real progress with Duolingo-style points, streaks and unlocks. A simulated brace and a replay of a real brace recording are built in for demos.

Stack: Expo SDK 58, React Native 0.88, TypeScript, Expo Router (file-based routing in `src/app/`), expo-sqlite, react-native-ble-plx, Supabase auth.

## Dev container (no local Node.js needed)

The repo has a `.devcontainer`. In VS Code with Docker running, choose **Dev Containers: Reopen in Container**. It installs dependencies automatically. You can also run single commands with Docker:

```powershell
docker run --rm -v "${PWD}:/app" -v smart-rehab-node-modules:/app/node_modules -w /app node:22-bookworm npx jest
```

## Prerequisites (Windows)

Use Node.js 24 LTS (24.3 or later).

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

## Local demo on Android

The development build can run without a Supabase account. In PowerShell, with the Android emulator open, run:

```powershell
$env:EXPO_PUBLIC_SMART_REHAB_DEMO = "1"
npm.cmd run android
```

Choose **Enter demo** for a local profile. Under **Exercises**, open **Mini squats**, select **Use simulated brace**, then **Start exercise**. Demo data stays in a separate SQLite database on the device. **Preview exercises** shows the six illustrated movements without starting a session or unlocking exercises.

For normal sign-in, remove the demo flag with `Remove-Item Env:EXPO_PUBLIC_SMART_REHAB_DEMO`, supply the project URL and publishable key in `.env.local` as shown in `.env.example`, and restart Metro. Release builds ignore the demo flag.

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

For iPhone, use Expo Go for SDK 58 and sign in to the same Expo account on the phone and PC. To start the local demo in PowerShell, run

```powershell
npx expo login
$env:EXPO_PUBLIC_SMART_REHAB_DEMO = "1"
npx expo start --go --lan
```

Scan the QR code with the iPhone camera and choose **Enter demo**. Use **Simulated** or **Replay** for the brace.

## Android emulator (Windows)

1. Install Android Studio:

   ```powershell
   winget install Google.AndroidStudio
   ```

2. Open Android Studio. On first launch choose Standard setup and accept the licenses. For a native build, install **CMake 3.31.6** under **SDK Manager → SDK Tools → Show Package Details**. The Windows prebuild plugin selects this version to support long native build paths. If you already have a generated Android project, run `npx expo prebuild --platform android` to apply the updated settings.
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

No brace at hand? On the same screen choose **Simulated** (75 Hz data for the selected exercise) or **Replay** (the packets recorded from the real brace in `src/sensors/knee-brace-capture.ts`).

### Stored measurements (receive only)

If the brace exposes Sync, the app listens for stored records separately from Live. The expected format is `[0x02][chunk index, u16 LE][count, u8][1–18 records of 28 bytes]`. A single SQLite insert saves each chunk to `sd_records`. The app queues up to 64 chunks and drains pending writes on disconnect. Identical records are ignored on retransmission. Conflicting bytes for a sequence stop reception for that connection.

These are unverified records scoped to the signed-in user and device. They stay out of exercise history and scoring. The app cannot request or confirm a transfer yet. The Control commands, acknowledgements, checksum parameters, end-of-transfer messages and log identity still need firmware confirmation. A physical brace transfer has not been verified.

Run `npm test -- --runInBand sync-receiver` to exercise simulated notifications and SQLite storage. The Live replay in the app does not simulate SD transfers.

## Gamification

- Each exercise earns 10 points on its first successful completion per local day. Extra reps and repeat sessions earn no extra points. Pain entries do not affect scoring.
- A streak counts consecutive days with the full daily plan completed. Demo mode uses seated knee bends and mini squats. Standard mode uses the two initially unlocked movements. Other movements stay in the library.
- Existing unlock thresholds remain in `src/data/exercises.ts`. Movement previews are available at any time. The angles and animations are prototype examples pending clinical review.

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
