import fs from 'fs';
import path from 'path';

type InstalledMinimatch = {
  lockfileKey: string;
  version: string;
};

const MINIMATCH_PACKAGE_NAME = 'minimatch';
const AFFECTED_MAJOR_VERSION = 11;
const MINIMUM_VERSION_OF_AFFECTED_MAJOR = '11.0.10';

const parseNumericVersionParts = (version: string): number[] =>
  version
    .split('-')[0]
    .split('.')
    .map((part) => Number(part));

const compareVersions = (left: string, right: string): number => {
  const leftParts = parseNumericVersionParts(left);
  const rightParts = parseNumericVersionParts(right);
  const partCount = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < partCount; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }
  return 0;
};

const readInstalledMinimatches = (): InstalledMinimatch[] => {
  const packageLockPath = path.join(__dirname, 'package-lock.json');
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf-8')) as {
    packages: Record<string, { version?: string }>;
  };
  const ownEntryKey = `node_modules/${MINIMATCH_PACKAGE_NAME}`;
  const nestedEntryKeySuffix = `/node_modules/${MINIMATCH_PACKAGE_NAME}`;
  return Object.entries(packageLock.packages)
    .filter(
      ([key]) => key === ownEntryKey || key.endsWith(nestedEntryKeySuffix),
    )
    .map(([key, entry]) => {
      if (typeof entry.version !== 'string') {
        throw new Error(
          `package-lock.json entry "${key}" has no string "version" field`,
        );
      }
      return { lockfileKey: key, version: entry.version };
    });
};

describe('minimatch versions recorded in package-lock.json', () => {
  it('every installed minimatch entry of the affected major is at or above the patched version', () => {
    const installedOfAffectedMajor = readInstalledMinimatches().filter(
      ({ version }) =>
        parseNumericVersionParts(version)[0] === AFFECTED_MAJOR_VERSION,
    );
    expect(installedOfAffectedMajor.length).toBeGreaterThan(0);

    const violations = installedOfAffectedMajor.flatMap(
      ({ lockfileKey, version }) => {
        if (compareVersions(version, MINIMUM_VERSION_OF_AFFECTED_MAJOR) < 0) {
          return [
            `${lockfileKey} ${version} is below the patched version ${MINIMUM_VERSION_OF_AFFECTED_MAJOR}`,
          ];
        }
        return [];
      },
    );

    expect(violations).toEqual([]);
  });
});
