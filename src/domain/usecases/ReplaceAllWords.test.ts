import { ReplaceAllWords } from './ReplaceAllWords';
import { FileRepository } from './adapter-interfaces/FileRepository';
import { FsFileRepository } from '../../adapter/repositories/FsFileRepository';
import { ChangeCaseStringConvertor } from '../../adapter/repositories/ChangeCaseStringConvertor';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { StringConvertor } from './adapter-interfaces/StringConvertor';
type Mocked<T> = jest.Mocked<T> & jest.MockedObject<T>;

describe('ReplaceAllWords', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  test('run replaces all words in directories, files, and contents', async () => {
    const files = ['oldFile1.txt', 'oldFile2.txt', 'oldDir'];
    const oldContent = `This is an old content with the old word.`;

    const { useCase, fileRepository } = createUseCaseAndMockRepositories();

    fileRepository.readdirSync.mockReturnValue(files);
    fileRepository.lstatSync.mockImplementation((dirPath) => ({
      isDirectory: () => dirPath === 'oldDir',
      isSymbolicLink: () => false,
    }));
    fileRepository.statSync.mockReturnValue({
      isFile: () => true,
    });
    fileRepository.readFileSync.mockReturnValue(oldContent);
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);

    await useCase.run('targetDirectory', 'old', 'new');

    expect(fileRepository.readdirSync).toHaveBeenCalledWith('targetDirectory');
    expect(fileRepository.lstatSync).toHaveBeenCalledTimes(files.length * 2);
    expect(fileRepository.readFileSync.mock.calls).toEqual([
      ['targetDirectory/newFile1.txt', 'utf-8'],
      ['targetDirectory/newFile2.txt', 'utf-8'],
      ['targetDirectory/newDir', 'utf-8'],
    ]);
    expect(fileRepository.writeFileSync.mock.calls).toEqual([
      [
        'targetDirectory/newFile1.txt',
        'This is an new content with the new word.',
        'utf-8',
      ],
      [
        'targetDirectory/newFile2.txt',
        'This is an new content with the new word.',
        'utf-8',
      ],
      [
        'targetDirectory/newDir',
        'This is an new content with the new word.',
        'utf-8',
      ],
    ]);

    expect(fileRepository.renameSync.mock.calls).toEqual([
      ['targetDirectory/oldFile1.txt', 'targetDirectory/newFile1.txt'],
      ['targetDirectory/oldFile2.txt', 'targetDirectory/newFile2.txt'],
      ['targetDirectory/oldDir', 'targetDirectory/newDir'],
    ]);
  });

  test('run replaces all words in directories, files, and contents', async () => {
    const targetDirectoryPath = 'some/directory';
    const beforeWord = 'oldWord';
    const afterWord = 'newWord';
    const fileNames = ['oldWordFile', 'newWordFile'];
    const fileContent = 'This is some content with the oldWord in it.';
    const { fileRepository, stringConvertor, useCase } =
      createUseCaseAndMockRepositories();

    fileRepository.readdirSync.mockReturnValue(fileNames);
    fileRepository.lstatSync.mockReturnValue({
      isDirectory: () => false,
      isSymbolicLink: () => false,
    });
    fileRepository.statSync.mockReturnValue({ isFile: () => true });
    fileRepository.readFileSync.mockReturnValue(fileContent);
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);
    stringConvertor.camelCase.mockImplementation((word: string) => word);

    await useCase.run(targetDirectoryPath, beforeWord, afterWord);

    expect(fileRepository.renameSync.mock.calls).toEqual([
      ['some/directory/oldWordFile', 'some/directory/newWordFile'],
    ]);
    expect(fileRepository.writeFileSync.mock.calls).toEqual([
      [
        'some/directory/newWordFile',
        'This is some content with the newWord in it.',
        'utf-8',
      ],
      [
        'some/directory/newWordFile',
        'This is some content with the newWord in it.',
        'utf-8',
      ],
    ]);
  });

  describe('convert', () => {
    it.each`
      inputString                         | beforeWord | afterWord    | expected
      ${'oldWord'}                        | ${'old'}   | ${'new'}     | ${'newWord'}
      ${'OldWord'}                        | ${'old'}   | ${'new'}     | ${'NewWord'}
      ${'old_word'}                       | ${'old'}   | ${'new'}     | ${'new_word'}
      ${'OLD_WORD'}                       | ${'old'}   | ${'new'}     | ${'NEW_WORD'}
      ${'old-word'}                       | ${'old'}   | ${'new'}     | ${'new-word'}
      ${'MixedOldWord'}                   | ${'old'}   | ${'new'}     | ${'MixedNewWord'}
      ${'Mixed_old_word'}                 | ${'old'}   | ${'new'}     | ${'Mixed_new_word'}
      ${'MIXED_OLD_WORD'}                 | ${'old'}   | ${'new'}     | ${'MIXED_NEW_WORD'}
      ${'Mixed-old-word'}                 | ${'old'}   | ${'new'}     | ${'Mixed-new-word'}
      ${'oldWord oldWord'}                | ${'old'}   | ${'new'}     | ${'newWord newWord'}
      ${'OldWord OldWord'}                | ${'old'}   | ${'new'}     | ${'NewWord NewWord'}
      ${'old_word old_word'}              | ${'old'}   | ${'new'}     | ${'new_word new_word'}
      ${'OLD_WORD OLD_WORD'}              | ${'old'}   | ${'new'}     | ${'NEW_WORD NEW_WORD'}
      ${'old-word old-word'}              | ${'old'}   | ${'new'}     | ${'new-word new-word'}
      ${'MixedOldWord OldWord'}           | ${'old'}   | ${'new'}     | ${'MixedNewWord NewWord'}
      ${'Mixed_old_word old_word'}        | ${'old'}   | ${'new'}     | ${'Mixed_new_word new_word'}
      ${'MIXED_OLD_WORD OLD_WORD'}        | ${'old'}   | ${'new'}     | ${'MIXED_NEW_WORD NEW_WORD'}
      ${'Mixed-old-word old-word'}        | ${'old'}   | ${'new'}     | ${'Mixed-new-word new-word'}
      ${'Includes-old-word old-word'}     | ${'old'}   | ${'old-new'} | ${'Includes-old-new-word old-new-word'}
      ${'Includes-old-new-word old-word'} | ${'old'}   | ${'old-new'} | ${'Includes-old-new-word old-new-word'}
    `(
      'converts $inputString from $beforeWord to $afterWord, result should be $expected',
      ({
        inputString,
        beforeWord,
        afterWord,
        expected,
      }: {
        inputString: string;
        beforeWord: string;
        afterWord: string;
        expected: string;
      }) => {
        const { useCase } = createUseCaseAndMockRepositories();
        const result = useCase.convert(inputString, beforeWord, afterWord);

        expect(result).toEqual(expected);
      },
    );

    test('converts only the literal beforeWord substring, not a regex metacharacter pattern match', () => {
      const { useCase } = createUseCaseAndMockRepositories();

      const result = useCase.convert(
        'start a.c middle aXc end',
        'a.c',
        'NEWWORD',
      );

      expect(result).toEqual('start NEWWORD middle aXc end');
    });

    test('does not hang when beforeWord contains a catastrophic-backtracking regex pattern', () => {
      const { useCase } = createUseCaseAndMockRepositories();
      const str = 'a'.repeat(26) + '!';
      const beforeWord = '^(a+)+$';
      const afterWord = 'NEWWORD';

      const startTime = Date.now();
      useCase.convert(str, beforeWord, afterWord);
      const elapsedMilliseconds = Date.now() - startTime;

      expect(elapsedMilliseconds).toBeLessThan(1000);
    }, 10000);
  });

  describe('run against a real directory', () => {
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

      await expect(
        createRealUseCase().run(target, 'old', 'new'),
      ).rejects.toThrow('the destination already exists');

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

      await expect(
        createRealUseCase().run(target, 'old', 'new'),
      ).rejects.toThrow('the destination already exists');

      expect(
        fs.lstatSync(path.join(target, 'newFile.txt')).isSymbolicLink(),
      ).toBe(true);
      expect(fs.readFileSync(path.join(target, 'oldFile.txt'), 'utf-8')).toBe(
        'source',
      );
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

      expect(
        Array.from(fs.readFileSync(path.join(target, 'data.bin'))),
      ).toEqual(binaryBytes);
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

  const createUseCaseAndMockRepositories = () => {
    const fileRepository: Mocked<FileRepository> = {
      readdirSync: jest.fn(),
      renameSync: jest.fn(),
      entryExistsSync: jest.fn(),
      isUtf8TextFileSync: jest.fn(),
      lstatSync: jest.fn(),
      statSync: jest.fn(),
      readFileSync: jest.fn(),
      writeFileSync: jest.fn(),
    };

    const stringConvertor: Mocked<StringConvertor> = {
      camelCase: jest.fn(),
      snakeCase: jest.fn(),
      pascalCase: jest.fn(),
      kebabCase: jest.fn(),
      paramCase: jest.fn(),
      screamSnakeCase: jest.fn(),
    };

    jest.resetAllMocks();
    stringConvertor.camelCase.mockImplementation((word: string) => word);
    stringConvertor.snakeCase.mockImplementation((word: string) =>
      word.toLowerCase(),
    );
    stringConvertor.pascalCase.mockImplementation(
      (word: string) => word[0].toUpperCase() + word.substr(1),
    );
    stringConvertor.paramCase.mockImplementation((word: string) =>
      word.toLowerCase(),
    );
    stringConvertor.kebabCase.mockImplementation((word: string) =>
      word.toLowerCase(),
    );
    stringConvertor.screamSnakeCase.mockImplementation((word: string) =>
      word.toUpperCase(),
    );
    const useCase = new ReplaceAllWords(fileRepository, stringConvertor);
    return {
      fileRepository,
      stringConvertor,
      useCase,
    };
  };
});
