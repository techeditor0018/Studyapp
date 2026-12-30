import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CAMERA',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
];

const features = [
  'android.hardware.camera',
  'android.hardware.camera.autofocus',
  'android.hardware.microphone',
];

const additions = [];
for (const perm of permissions) {
  if (!xml.includes(`android:name="${perm}"`)) {
    additions.push(`    <uses-permission android:name="${perm}" />`);
  }
}

for (const feature of features) {
  if (!xml.includes(`android:name="${feature}"`)) {
    additions.push(`    <uses-feature android:name="${feature}" android:required="false" />`);
  }
}

if (additions.length > 0) {
  xml = xml.replace('</manifest>', `${additions.join('\n')}\n</manifest>`);
}

// Enforce HTTPS-only network traffic and ensure application label is StudyDesk
xml = xml.replace(/<application\b([^>]*)>/, (match, attrs) => {
  let updated = attrs;
  if (/android:usesCleartextTraffic="[^"]*"/.test(updated)) {
    updated = updated.replace(/android:usesCleartextTraffic="[^"]*"/, 'android:usesCleartextTraffic="false"');
  } else {
    updated += ' android:usesCleartextTraffic="false"';
  }
  if (/android:label="[^"]*"/.test(updated)) {
    updated = updated.replace(/android:label="[^"]*"/, 'android:label="StudyDesk"');
  }
  return `<application${updated}>`;
});

// Ensure MainActivity resizes cleanly above the Android soft keyboard
xml = xml.replace(/<activity\b([^>]*android:name="[^"]*MainActivity"[^>]*)>/, (match, attrs) => {
  let updated = attrs;
  if (/android:windowSoftInputMode="[^"]*"/.test(updated)) {
    updated = updated.replace(
      /android:windowSoftInputMode="[^"]*"/,
      'android:windowSoftInputMode="adjustResize"'
    );
  } else {
    updated += ' android:windowSoftInputMode="adjustResize"';
  }
  if (/android:label="[^"]*"/.test(updated)) {
    updated = updated.replace(/android:label="[^"]*"/, 'android:label="StudyDesk"');
  }
  return `<activity${updated}>`;
});

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log('Successfully configured AndroidManifest.xml permissions, keyboard resize, and HTTPS policy.');
