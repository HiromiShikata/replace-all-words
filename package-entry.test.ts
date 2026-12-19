import * as childProcess from 'child_process';
import * as path from 'path';

test('the package root resolves to an entry exporting hello', () => {
  const repositoryRoot = path.resolve(__dirname);
  const code = `process.stdout.write(typeof require(${JSON.stringify(
    repositoryRoot,
  )}).hello)`;

  const stdout = childProcess
    .execFileSync(process.execPath, ['-e', code], {
      cwd: repositoryRoot,
      encoding: 'utf-8',
    })
    .trim();

  expect(stdout).toBe('function');
});
