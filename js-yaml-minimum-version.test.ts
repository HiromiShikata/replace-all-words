import fs from 'fs';
import path from 'path';

type Version = [number, number, number];

const minimumJsYamlVersionByMajor: Record<number, Version> = {
  3: [3, 15, 3],
  4: [4, 3, 3],
};

const parseVersion = (version: string): Version => {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) {
    throw new Error(`not a semver version: ${version}`);
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

const isAtLeast = (version: Version, minimum: Version): boolean => {
  for (let index = 0; index < 3; index++) {
    if (version[index] !== minimum[index]) {
      return version[index] > minimum[index];
    }
  }
  return true;
};

const readJsYamlCopies = (): { key: string; version: string }[] => {
  const lockfilePath = path.join(__dirname, 'package-lock.json');
  const parsedLockfile = JSON.parse(fs.readFileSync(lockfilePath, 'utf8'));
  const packages: Record<string, { version?: string }> =
    parsedLockfile.packages;
  return Object.entries(packages)
    .filter(([key]) => key.endsWith('node_modules/js-yaml'))
    .map(([key, entry]) => ({ key, version: entry.version ?? '' }));
};

describe('js-yaml versions recorded in package-lock.json', () => {
  test('every js-yaml 3.x copy is patched (>= 3.15.3) and every 4.x copy is patched (>= 4.3.3)', () => {
    const inScopeCopies = readJsYamlCopies().filter(({ version }) =>
      /^[34]\./.test(version),
    );
    expect(inScopeCopies.length).toBeGreaterThan(0);

    const unpatchedCopies = inScopeCopies.filter(({ version }) => {
      const major = parseVersion(version)[0];
      return !isAtLeast(
        parseVersion(version),
        minimumJsYamlVersionByMajor[major],
      );
    });

    expect(unpatchedCopies).toEqual([]);
  });
});
