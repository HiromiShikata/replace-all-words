import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { ReplaceAllWords } from '../../domain/usecases/ReplaceAllWords';
import { ChangeCaseStringConvertor } from './ChangeCaseStringConvertor';
import { FsFileRepository } from './FsFileRepository';

describe('ReplaceAllWords on a real directory through FsFileRepository', () => {
  const createRealUseCase = () =>
    new ReplaceAllWords(
      new FsFileRepository(),
      new ChangeCaseStringConvertor(),
    );
  const createWorkDirectories = () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'raw-test-'));
    const target = path.join(root, 'target');
    const outside = path.join(root, 'outside');
    fs.mkdirSync(target);
    fs.mkdirSync(outside);
    return { root, target, outside };
  };

  test('throws and keeps both files when the renamed destination already exists', async () => {
    const { root, target } = createWorkDirectories();
    fs.writeFileSync(path.join(target, 'oldFile.txt'), 'source');
    fs.writeFileSync(path.join(target, 'newFile.txt'), 'existing');

    await expect(createRealUseCase().run(target, 'old', 'new')).rejects.toThrow(
      'the destination already exists',
    );

    expect(fs.readFileSync(path.join(target, 'newFile.txt'), 'utf-8')).toBe(
      'existing',
    );
    expect(fs.readFileSync(path.join(target, 'oldFile.txt'), 'utf-8')).toBe(
      'source',
    );
    fs.rmSync(root, { recursive: true });
  });

  test('throws and keeps a dangling symbolic link at the renamed destination', async () => {
    const { root, target } = createWorkDirectories();
    fs.writeFileSync(path.join(target, 'oldFile.txt'), 'source');
    fs.symlinkSync(
      path.join(root, 'missing-target'),
      path.join(target, 'newFile.txt'),
    );

    await expect(createRealUseCase().run(target, 'old', 'new')).rejects.toThrow(
      'the destination already exists',
    );

    expect(
      fs.lstatSync(path.join(target, 'newFile.txt')).isSymbolicLink(),
    ).toBe(true);
    expect(fs.readFileSync(path.join(target, 'oldFile.txt'), 'utf-8')).toBe(
      'source',
    );
    fs.rmSync(root, { recursive: true });
  });

  test('throws and keeps both names when the destination is a hard link to the source', async () => {
    const { root, target } = createWorkDirectories();
    fs.writeFileSync(path.join(target, 'oldFile.txt'), 'source');
    fs.linkSync(
      path.join(target, 'oldFile.txt'),
      path.join(target, 'newFile.txt'),
    );

    await expect(createRealUseCase().run(target, 'old', 'new')).rejects.toThrow(
      'the destination already exists',
    );

    expect(fs.readdirSync(target).sort()).toEqual([
      'newFile.txt',
      'oldFile.txt',
    ]);
    fs.rmSync(root, { recursive: true });
  });

  test('leaves a file that is not valid UTF-8 byte for byte unchanged', async () => {
    const { root, target } = createWorkDirectories();
    const binaryBytes = [
      0x6f, 0x6c, 0x64, 0xff, 0xfe, 0x80, 0x00, 0xc3, 0x28, 0x6f, 0x6c, 0x64,
    ];
    fs.writeFileSync(
      path.join(target, 'data.bin'),
      new Uint8Array(binaryBytes),
    );
    fs.writeFileSync(path.join(target, 'text.txt'), 'old text');

    await createRealUseCase().run(target, 'old', 'new');

    expect(Array.from(fs.readFileSync(path.join(target, 'data.bin')))).toEqual(
      binaryBytes,
    );
    expect(fs.readFileSync(path.join(target, 'text.txt'), 'utf-8')).toBe(
      'new text',
    );
    fs.rmSync(root, { recursive: true });
  });

  test('does not modify a file outside the directory reached through a symbolic link', async () => {
    const { root, target, outside } = createWorkDirectories();
    const outsideFile = path.join(outside, 'secret.txt');
    fs.writeFileSync(outsideFile, 'old outside');
    fs.symlinkSync(outsideFile, path.join(target, 'link.txt'));
    fs.writeFileSync(path.join(target, 'inside.txt'), 'old inside');

    await createRealUseCase().run(target, 'old', 'new');

    expect(fs.readFileSync(outsideFile, 'utf-8')).toBe('old outside');
    expect(fs.readFileSync(path.join(target, 'inside.txt'), 'utf-8')).toBe(
      'new inside',
    );
    fs.rmSync(root, { recursive: true });
  });
});
