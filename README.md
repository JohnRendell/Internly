# Internly

Internly is an Expo/React Native app for tracking internship work hours, target completion, day offs, and accomplished tasks.

## Features

- Set a target OJT hour count.
- Track completed hours from individual calendar dates.
- Record accomplished tasks with worked hours in a date-specific modal.
- Select the internship start date and automatically estimate its finish date.
- Mark work schedules and day offs on a monthly calendar.
- Highlight projected workdays, start dates, and day offs.
- View all accomplished tasks in one history section.
- Switch between light and dark themes.
- Persist app data locally with AsyncStorage.

## Architecture

The app uses a single-screen React Native architecture.

- `App.tsx` contains the screen, UI state, schedule calculations, modal interactions, and persisted data logic.
- Expo configuration is managed through `app.json`.
- Android APK builds are configured through `eas.json`.
- App and adaptive icon assets live in `assets/`.
- AsyncStorage is used for tasks, schedule settings, and theme preferences.
- `Task` records include an ID, title, date key, display date, and worked hours.
- `Schedule` state includes target hours, working weekdays, day offs, and the internship start date.
- The completion estimate begins at the chosen start date and counts only selected workdays that are not marked as day offs.
- The progress total is calculated from the recorded hours across all accomplished tasks.

## Run Locally

```powers
npm install
npx expo start
```

For a bound Android session:

```powers
npx @expo/agent-cli dev --android
```

## Validation

```powers
npx @expo/agent-cli typecheck
npx @expo/agent-cli lint
npx @expo/agent-cli smoke --android
```

## Android APK Build

The `preview` EAS profile builds an installable APK:

```powers
npx eas-cli@latest build --platform android --profile preview
```

The production profile builds an Android App Bundle:

```powers
npx eas-cli@latest build --platform android --profile production
```

## How the App Was Built

This app was developed through iterative user-directed agent sessions rather than one large implementation.

1. Start with the existing Expo app and inspect the current screen and configuration.
2. Add one feature at a time: internship hours, schedule controls, day offs, start date, calendar tasks, task history, themes, and hour tracking.
3. Keep changes focused in `App.tsx` and use existing Expo and React Native patterns.
4. Use AsyncStorage for local persistence and add one-time reset logic only when migrating existing local demo data.
5. Validate each coherent change with Expo typecheck and lint.
6. Use Expo status and smoke commands to verify SDK compatibility and bundling.
7. Configure Expo app metadata and assets for standalone bundles.
8. Link the project to EAS and build an internal APK through the preview profile.

This workflow keeps each change testable and allows mobile UI details to be adjusted incrementally based on feedback.
