#!/usr/bin/env python3
"""
Codemagic iOS signing for Lumigram (run on the build machine, after `ios_signing` installed the files).

Sets manual signing on the App target's Release configuration only, then writes /tmp/ExportOptions.plist.
Not `xcode-project use-profiles`: it applies the profile to every target, which breaks the Swift packages
(lesson from pronoVelo's codemagic.yaml). Nothing is created or deleted on the Apple account.
"""
import glob
import os
import plistlib
import re
import subprocess
import sys

BUNDLE_ID = 'app.lumigram.game'
PBXPROJ = 'ios/App/App.xcodeproj/project.pbxproj'
RELEASE_CONFIG = '504EC3181FED79650016851F'  # App target, Release
PROFILE_DIRS = [
    '~/Library/MobileDevice/Provisioning Profiles',
    '~/Library/Developer/Xcode/UserData/Provisioning Profiles',
]


def read_profile(path):
    out = subprocess.run(['security', 'cms', '-D', '-i', path], check=True, capture_output=True).stdout
    return plistlib.loads(out)


def is_app_store(profile):
    # App Store profiles list no device and are not enterprise profiles.
    return 'ProvisionedDevices' not in profile and not profile.get('ProvisionsAllDevices')


def find_profile():
    found = []
    for folder in PROFILE_DIRS:
        for path in glob.glob(os.path.join(os.path.expanduser(folder), '*.mobileprovision')):
            p = read_profile(path)
            app_id = p['Entitlements'].get('application-identifier', '')
            if app_id.split('.', 1)[-1] == BUNDLE_ID and is_app_store(p):
                found.append(p)
    if not found:
        sys.exit(f'No App Store provisioning profile for {BUNDLE_ID}. Create it in the Apple Developer portal, '
                 'then "Fetch profiles" in Codemagic (Code signing identities).')
    return max(found, key=lambda p: p['CreationDate'])


def patch_project(text, uuid, team):
    start = text.index(RELEASE_CONFIG + ' /* Release */ = {')
    end = text.index('name = Release;', start)
    block = text[start:end]
    block, n = re.subn(
        r'CODE_SIGN_STYLE = Automatic;',
        'CODE_SIGN_IDENTITY = "Apple Distribution";\n'
        '\t\t\t\tCODE_SIGN_STYLE = Manual;\n'
        f'\t\t\t\tDEVELOPMENT_TEAM = {team};\n'
        f'\t\t\t\tPROVISIONING_PROFILE_SPECIFIER = "{uuid}";',
        block,
    )
    if n != 1:
        sys.exit('CODE_SIGN_STYLE = Automatic not found in the App Release configuration')
    return text[:start] + block + text[end:]


def main():
    profile = find_profile()
    uuid, team = profile['UUID'], profile['TeamIdentifier'][0]
    print(f'Profile "{profile["Name"]}" ({uuid}), team {team}')
    if not profile['Entitlements'].get('com.apple.developer.game-center'):
        sys.exit('The profile has no Game Center. Enable Game Center on the App ID, regenerate the profile, '
                 'then fetch it again in Codemagic.')

    with open(PBXPROJ) as f:
        text = f.read()
    with open(PBXPROJ, 'w') as f:
        f.write(patch_project(text, uuid, team))

    with open('/tmp/ExportOptions.plist', 'wb') as f:
        plistlib.dump({
            'method': 'app-store-connect',
            'teamID': team,
            'uploadSymbols': True,
            'signingStyle': 'manual',
            'signingCertificate': 'Apple Distribution',
            'provisioningProfiles': {BUNDLE_ID: uuid},
        }, f)


if __name__ == '__main__':
    main()
