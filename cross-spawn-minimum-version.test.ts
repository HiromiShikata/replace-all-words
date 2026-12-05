import fs from 'fs';
import path from 'path';

type InstalledCrossSpawn = {
  lockfileKey: string;
  version: string;
};

const CROSS_SPAWN_PACKAGE_NAME = 'cross-spawn';
const MINIMUM_CROSS_SPAWN_VERSION = '7.1.1';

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

const readInstalledCrossSpawns = (): InstalledCrossSpawn[] => {
  const packageLockPath = path.join(__dirname, 'package-lock.json');
  const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf-8')) as {
    packages: Record<string, { version?: string }>;
  };
  const ownEntryKey = `node_modules/${CROSS_SPAWN_PACKAGE_NAME}`;
  const nestedEntryKeySuffix = `/node_modules/${CROSS_SPAWN_PACKAGE_NAME}`;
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

describe('cross-spawn versions recorded in package-lock.json', () => {
  it('every installed cross-spawn entry is at or above the patched version', () => {
    const installed = readInstalledCrossSpawns();
    expect(installed.length).toBeGreaterThan(0);

    const violations = installed.flatMap(({ lockfileKey, version }) => {
      if (compareVersions(version, MINIMUM_CROSS_SPAWN_VERSION) < 0) {
        return [
          `${lockfileKey} ${version} is below the patched version ${MINIMUM_CROSS_SPAWN_VERSION}`,
        ];
      }
      return [];
    });

    expect(violations).toEqual([]);
  });
});
