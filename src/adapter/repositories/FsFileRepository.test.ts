import fs from 'fs';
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

  test.each([
    [
      'an ASCII PDF header',
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]),
    ],
    ['a disallowed C0 control byte', new Uint8Array([0x61, 0x01, 0x62])],
    ['a PNG signature', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    ['a gzip signature', new Uint8Array([0x1f, 0x8b, 0x08])],
    ['a zip signature', new Uint8Array([0x50, 0x4b, 0x03, 0x04])],
    ['a JPEG signature', new Uint8Array([0xff, 0xd8, 0xff])],
    [
      'a GIF89a signature',
      new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
    ],
    ['an ELF signature', new Uint8Array([0x7f, 0x45, 0x4c, 0x46])],
    [
      'an OLE2 signature',
      new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
    ],
  ])('isUtf8TextFileSync rejects %s', (description, bytes) => {
    const directory = createDirectory();
    const filePath = path.join(directory, 'binary');
    fs.writeFileSync(filePath, bytes);

    expect(new FsFileRepository().isUtf8TextFileSync(filePath)).toBe(false);

    fs.rmSync(directory, { recursive: true });
  });

  test.each([
    ['plain ASCII text', new Uint8Array([0x70, 0x6c, 0x61, 0x69, 0x6e])],
    [
      'valid UTF-8 Japanese text',
      new Uint8Array([0xe6, 0x97, 0xa5, 0xe6, 0x9c, 0xac, 0xe8, 0xaa, 0x9e]),
    ],
  ])('isUtf8TextFileSync accepts %s', (description, bytes) => {
    const directory = createDirectory();
    const filePath = path.join(directory, 'text');
    fs.writeFileSync(filePath, bytes);

    expect(new FsFileRepository().isUtf8TextFileSync(filePath)).toBe(true);

    fs.rmSync(directory, { recursive: true });
  });

  test.each(['file', 'non-empty directory'])(
    'renameSync refuses to overwrite an existing %s',
    (destinationType) => {
      const directory = createDirectory();
      const sourcePath = path.join(directory, 'source');
      const destinationPath = path.join(directory, 'destination');
      fs.writeFileSync(sourcePath, 'source content');
      if (destinationType === 'file') {
        fs.writeFileSync(destinationPath, 'destination content');
      } else {
        fs.mkdirSync(destinationPath);
        fs.writeFileSync(path.join(destinationPath, 'child'), 'child content');
      }

      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('source content');
      if (destinationType === 'file') {
        expect(fs.readFileSync(destinationPath, 'utf-8')).toBe(
          'destination content',
        );
      } else {
        expect(
          fs.readFileSync(path.join(destinationPath, 'child'), 'utf-8'),
        ).toBe('child content');
      }

      fs.rmSync(directory, { recursive: true });
    },
  );

  test('renameSync moves an entry to a free name', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source');
    const destinationPath = path.join(directory, 'destination');
    fs.writeFileSync(sourcePath, 'source content');

    new FsFileRepository().renameSync(sourcePath, destinationPath);

    expect(fs.existsSync(sourcePath)).toBe(false);
    expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('source content');

    fs.rmSync(directory, { recursive: true });
  });

  test('renameSync moves a regular file when hard-link creation is refused', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('EPERM: operation not permitted'), {
        code: 'EPERM',
      });
    });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).not.toThrow();
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('source content');
      expect(fs.existsSync(sourcePath)).toBe(false);
    } finally {
      linkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync does not overwrite a destination that another writer creates while a file is linked', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realWriteFileSync = fs.writeFileSync;
    const realCopyFileSync = fs.copyFileSync;
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      realWriteFileSync(destinationPath, 'other writer content');
      throw Object.assign(new Error('EPERM: operation not permitted'), {
        code: 'EPERM',
      });
    });
    const copySpy = jest
      .spyOn(fs, 'copyFileSync')
      .mockImplementationOnce((...args) => {
        realWriteFileSync(destinationPath, 'other writer content');
        return realCopyFileSync(...args);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe(
        'other writer content',
      );
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('source content');
    } finally {
      linkSpy.mockRestore();
      copySpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps a foreign destination when the source cannot be unlinked', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realUnlinkSync = fs.unlinkSync;
    const realWriteFileSync = fs.writeFileSync;
    let sourceUnlinkCalls = 0;
    const unlinkSpy = jest
      .spyOn(fs, 'unlinkSync')
      .mockImplementation((entryPath) => {
        if (entryPath === sourcePath && sourceUnlinkCalls++ === 0) {
          realUnlinkSync(destinationPath);
          realWriteFileSync(destinationPath, 'foreign content');
          throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
        }
        return realUnlinkSync(entryPath);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow('EIO');
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('foreign content');
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('source content');
    } finally {
      unlinkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps the source file when hard links are refused and the copy is not exclusive', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    fs.chmodSync(sourcePath, 0o640);
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('EPERM: operation not permitted'), {
        code: 'EPERM',
      });
    });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).not.toThrow();
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('source content');
      expect(fs.statSync(destinationPath).mode & 0o777).toBe(0o640);
      expect(fs.existsSync(sourcePath)).toBe(false);
    } finally {
      linkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps the source directory intact when moving one of its files fails', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'inner.txt'), 'inner');
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
    });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow('EIO');
      expect(fs.existsSync(sourcePath)).toBe(true);
      expect(fs.readFileSync(path.join(sourcePath, 'inner.txt'), 'utf-8')).toBe(
        'inner',
      );
    } finally {
      linkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync moves a directory to a free name with its contents', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'inner.txt'), 'inner');

    expect(() =>
      new FsFileRepository().renameSync(sourcePath, destinationPath),
    ).not.toThrow();
    expect(
      fs.readFileSync(path.join(destinationPath, 'inner.txt'), 'utf-8'),
    ).toBe('inner');
    expect(fs.existsSync(sourcePath)).toBe(false);

    fs.rmSync(directory, { recursive: true });
  });

  test('renameSync moves a directory with nested files and symbolic links to a free name', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(path.join(sourcePath, 'sub'), { recursive: true });
    fs.writeFileSync(path.join(sourcePath, 'sub', 'inner.txt'), 'inner');
    fs.symlinkSync('sub/inner.txt', path.join(sourcePath, 'link.txt'));

    expect(() =>
      new FsFileRepository().renameSync(sourcePath, destinationPath),
    ).not.toThrow();
    expect(
      fs.readFileSync(path.join(destinationPath, 'sub', 'inner.txt'), 'utf-8'),
    ).toBe('inner');
    expect(fs.readlinkSync(path.join(destinationPath, 'link.txt'))).toBe(
      'sub/inner.txt',
    );
    expect(fs.existsSync(sourcePath)).toBe(false);

    fs.rmSync(directory, { recursive: true });
  });

  test('renameSync refuses a directory destination that another writer creates and keeps both', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'inner.txt'), 'inner');
    const realMkdirSync = fs.mkdirSync;
    const realWriteFileSync = fs.writeFileSync;
    const mkdirSpy = jest
      .spyOn(fs, 'mkdirSync')
      .mockImplementationOnce((...args) => {
        realWriteFileSync(destinationPath, 'foreign content');
        return realMkdirSync(...args);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.statSync(destinationPath).isFile()).toBe(true);
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('foreign content');
      expect(fs.readFileSync(path.join(sourcePath, 'inner.txt'), 'utf-8')).toBe(
        'inner',
      );
    } finally {
      mkdirSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps the destination when the source disappears during the move', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realLinkSync = fs.linkSync;
    const realUnlinkSync = fs.unlinkSync;
    const linkSpy = jest
      .spyOn(fs, 'linkSync')
      .mockImplementationOnce((from, to) => {
        realLinkSync(from, to);
        realUnlinkSync(from);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('source content');
    } finally {
      linkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps both entries when the source changes during a copy move', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realCopyFileSync = fs.copyFileSync;
    const realWriteFileSync = fs.writeFileSync;
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('EPERM: operation not permitted'), {
        code: 'EPERM',
      });
    });
    const copySpy = jest
      .spyOn(fs, 'copyFileSync')
      .mockImplementationOnce((from, to, mode) => {
        realCopyFileSync(from, to, mode);
        realWriteFileSync(from, 'changed');
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('changed');
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe('source content');
    } finally {
      linkSpy.mockRestore();
      copySpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync keeps a partial destination and the source when a copy fails part-way', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realWriteFileSync = fs.writeFileSync;
    const linkSpy = jest.spyOn(fs, 'linkSync').mockImplementationOnce(() => {
      throw Object.assign(new Error('EPERM: operation not permitted'), {
        code: 'EPERM',
      });
    });
    const copySpy = jest
      .spyOn(fs, 'copyFileSync')
      .mockImplementationOnce((from, to) => {
        realWriteFileSync(to, 'partial');
        throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow('EIO');
      expect(fs.existsSync(destinationPath)).toBe(true);
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('source content');
    } finally {
      linkSpy.mockRestore();
      copySpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync moves nothing when a directory in the tree is not writable', () => {
    if (process.getuid && process.getuid() === 0) {
      return;
    }

    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const lockedPath = path.join(sourcePath, 'locked');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(lockedPath, { recursive: true });
    fs.writeFileSync(path.join(lockedPath, 'inner.txt'), 'inner');
    fs.writeFileSync(path.join(sourcePath, 'top.txt'), 'top');
    fs.chmodSync(lockedPath, 0o555);

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.existsSync(destinationPath)).toBe(false);
      expect(fs.readFileSync(path.join(sourcePath, 'top.txt'), 'utf-8')).toBe(
        'top',
      );
      expect(fs.readFileSync(path.join(lockedPath, 'inner.txt'), 'utf-8')).toBe(
        'inner',
      );
    } finally {
      fs.chmodSync(lockedPath, 0o755);
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync moves nothing when the parent of the source directory is not writable', () => {
    if (process.getuid && process.getuid() === 0) {
      return;
    }

    const directory = createDirectory();
    const parentPath = path.join(directory, 'parent');
    const sourcePath = path.join(parentPath, 'source-dir');
    const destinationPath = path.join(
      directory,
      'destination-parent',
      'destination-dir',
    );
    fs.mkdirSync(sourcePath, { recursive: true });
    fs.writeFileSync(path.join(sourcePath, 'a.txt'), 'a');
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.chmodSync(parentPath, 0o555);

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.existsSync(destinationPath)).toBe(false);
      expect(fs.readFileSync(path.join(sourcePath, 'a.txt'), 'utf-8')).toBe(
        'a',
      );
    } finally {
      fs.chmodSync(parentPath, 0o755);
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync moves a directory back when moving one of its files fails', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'a.txt'), 'a');
    fs.writeFileSync(path.join(sourcePath, 'b.txt'), 'b');
    const realLinkSync = fs.linkSync;
    const linkSpy = jest
      .spyOn(fs, 'linkSync')
      .mockImplementation((from, to) => {
        if (linkSpy.mock.calls.length === 2) {
          throw Object.assign(new Error('EIO: i/o error'), { code: 'EIO' });
        }
        return realLinkSync(from, to);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow('EIO');
      expect(fs.existsSync(destinationPath)).toBe(false);
      expect(fs.readFileSync(path.join(sourcePath, 'a.txt'), 'utf-8')).toBe(
        'a',
      );
      expect(fs.readFileSync(path.join(sourcePath, 'b.txt'), 'utf-8')).toBe(
        'b',
      );
    } finally {
      linkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync restores a directory when setting its mode fails after the move', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source-dir');
    const destinationPath = path.join(directory, 'destination-dir');
    fs.mkdirSync(sourcePath);
    fs.writeFileSync(path.join(sourcePath, 'x.txt'), 'x');
    fs.writeFileSync(path.join(sourcePath, 'y.txt'), 'y');
    const realChmodSync = fs.chmodSync;
    const chmodSpy = jest
      .spyOn(fs, 'chmodSync')
      .mockImplementation((entryPath, mode) => {
        if (entryPath === destinationPath) {
          throw Object.assign(new Error('EIO: simulated chmod failure'), {
            code: 'EIO',
          });
        }
        return realChmodSync(entryPath, mode);
      });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow('EIO');
      expect(fs.existsSync(sourcePath)).toBe(true);
      expect(fs.readFileSync(path.join(sourcePath, 'x.txt'), 'utf-8')).toBe(
        'x',
      );
      expect(fs.readFileSync(path.join(sourcePath, 'y.txt'), 'utf-8')).toBe(
        'y',
      );
      expect(fs.existsSync(destinationPath)).toBe(false);
    } finally {
      chmodSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync does not replace a destination that another writer fills in during the rename', () => {
    const directory = createDirectory();
    const sourcePath = path.join(directory, 'source.txt');
    const destinationPath = path.join(directory, 'destination.txt');
    fs.writeFileSync(sourcePath, 'source content');
    const realRenameSync = fs.renameSync;
    const realLinkSync = fs.linkSync;
    const realSymlinkSync = fs.symlinkSync;
    const renameSpy = jest.spyOn(fs, 'renameSync');
    const linkSpy = jest.spyOn(fs, 'linkSync');
    const symlinkSpy = jest.spyOn(fs, 'symlinkSync');

    renameSpy.mockImplementation((oldPath, newPath) => {
      if (renameSpy.mock.calls.length === 1) {
        fs.writeFileSync(destinationPath, 'other writer content');
      }
      return realRenameSync(oldPath, newPath);
    });
    linkSpy.mockImplementation((existingPath, newPath) => {
      if (linkSpy.mock.calls.length === 1) {
        fs.writeFileSync(destinationPath, 'other writer content');
      }
      return realLinkSync(existingPath, newPath);
    });
    symlinkSpy.mockImplementation((target, path, type) => {
      if (symlinkSpy.mock.calls.length === 1) {
        fs.writeFileSync(destinationPath, 'other writer content');
      }
      return realSymlinkSync(target, path, type);
    });

    try {
      expect(() =>
        new FsFileRepository().renameSync(sourcePath, destinationPath),
      ).toThrow();
      expect(fs.readFileSync(destinationPath, 'utf-8')).toBe(
        'other writer content',
      );
      expect(fs.readFileSync(sourcePath, 'utf-8')).toBe('source content');
    } finally {
      renameSpy.mockRestore();
      linkSpy.mockRestore();
      symlinkSpy.mockRestore();
      fs.rmSync(directory, { recursive: true });
    }
  });

  test('renameSync moves a symbolic link to a free name and keeps it a symbolic link with the same target', () => {
    const directory = createDirectory();
    const targetPath = path.join(directory, 'target.txt');
    const linkPath = path.join(directory, 'link.txt');
    const movedLinkPath = path.join(directory, 'moved-link.txt');
    fs.writeFileSync(targetPath, 'target content');
    fs.symlinkSync('target.txt', linkPath);

    new FsFileRepository().renameSync(linkPath, movedLinkPath);

    expect(fs.lstatSync(movedLinkPath).isSymbolicLink()).toBe(true);
    expect(fs.readlinkSync(movedLinkPath)).toBe('target.txt');
    expect(fs.existsSync(linkPath)).toBe(false);

    fs.rmSync(directory, { recursive: true });
  });

  test('hardLinkCountSync reports both names of a hard-linked file', () => {
    const directory = createDirectory();
    const filePath = path.join(directory, 'original');
    const linkPath = path.join(directory, 'link');
    fs.writeFileSync(filePath, 'content');
    fs.linkSync(filePath, linkPath);

    expect(new FsFileRepository().hardLinkCountSync(filePath)).toBe(2);
    expect(new FsFileRepository().hardLinkCountSync(linkPath)).toBe(2);

    fs.rmSync(directory, { recursive: true });
  });
});
