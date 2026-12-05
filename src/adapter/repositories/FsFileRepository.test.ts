import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FsFileRepository } from './FsFileRepository';

describe('FsFileRepository', () => {
  const createDirectory = () =>
    fs.mkdtempSync(path.join(os.tmpdir(), 'fs-file-repository-test-'));

  test('entryExistsSync reports a missing path as absent and a dangling symbolic link as present', () => {
    const directory = createDirectory();
    fs.symlinkSync(
      path.join(directory, 'missing'),
      path.join(directory, 'dangling'),
    );
    const repository = new FsFileRepository();

    expect(repository.entryExistsSync(path.join(directory, 'none'))).toBe(
      false,
    );
    expect(repository.entryExistsSync(path.join(directory, 'dangling'))).toBe(
      true,
    );
    fs.rmSync(directory, { recursive: true });
  });

  test('entryExistsSync rethrows an error other than ENOENT', () => {
    const directory = createDirectory();
    fs.writeFileSync(path.join(directory, 'file'), 'x');

    expect(() =>
      new FsFileRepository().entryExistsSync(
        path.join(directory, 'file', 'child'),
      ),
    ).toThrow('ENOTDIR');
    fs.rmSync(directory, { recursive: true });
  });

  test('isSameEntrySync is true for one entry and false for two different entries', () => {
    const directory = createDirectory();
    fs.writeFileSync(path.join(directory, 'a'), 'x');
    fs.writeFileSync(path.join(directory, 'b'), 'x');
    const repository = new FsFileRepository();

    expect(
      repository.isSameEntrySync(
        path.join(directory, 'a'),
        path.join(directory, 'a'),
      ),
    ).toBe(true);
    expect(
      repository.isSameEntrySync(
        path.join(directory, 'a'),
        path.join(directory, 'b'),
      ),
    ).toBe(false);
    fs.rmSync(directory, { recursive: true });
  });

  test('isSymbolicLinkSync is true only for a symbolic link', () => {
    const directory = createDirectory();
    fs.writeFileSync(path.join(directory, 'file'), 'x');
    fs.symlinkSync(path.join(directory, 'file'), path.join(directory, 'link'));
    const repository = new FsFileRepository();

    expect(repository.isSymbolicLinkSync(path.join(directory, 'link'))).toBe(
      true,
    );
    expect(repository.isSymbolicLinkSync(path.join(directory, 'file'))).toBe(
      false,
    );
    fs.rmSync(directory, { recursive: true });
  });

  test('isUtf8TextFileSync rejects NUL bytes and invalid UTF-8 and accepts text', () => {
    const directory = createDirectory();
    fs.writeFileSync(path.join(directory, 'text'), 'hello 日本語');
    fs.writeFileSync(path.join(directory, 'nul'), new Uint8Array([0x61, 0]));
    fs.writeFileSync(path.join(directory, 'bad'), new Uint8Array([0xc3, 0x28]));
    const repository = new FsFileRepository();

    expect(repository.isUtf8TextFileSync(path.join(directory, 'text'))).toBe(
      true,
    );
    expect(repository.isUtf8TextFileSync(path.join(directory, 'nul'))).toBe(
      false,
    );
    expect(repository.isUtf8TextFileSync(path.join(directory, 'bad'))).toBe(
      false,
    );
    fs.rmSync(directory, { recursive: true });
  });
});
