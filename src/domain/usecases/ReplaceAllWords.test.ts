import { ReplaceAllWords } from './ReplaceAllWords';
import { FileRepository } from './adapter-interfaces/FileRepository';
import { StringConvertor } from './adapter-interfaces/StringConvertor';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { FsFileRepository } from '../../adapter/repositories/FsFileRepository';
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
    }));
    fileRepository.statSync.mockReturnValue({
      isFile: () => true,
    });
    fileRepository.readFileSync.mockReturnValue(oldContent);
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);

    await useCase.run('targetDirectory', 'old', 'new');

    expect(fileRepository.readdirSync).toHaveBeenCalledWith('targetDirectory');
    expect(fileRepository.lstatSync).toHaveBeenCalledTimes(files.length);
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
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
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

  test('run throws without renaming when the destination already exists', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['oldFile.txt']);
    fileRepository.entryExistsSync.mockReturnValue(true);

    await expect(useCase.run('dir', 'old', 'new')).rejects.toThrow(
      'the destination already exists',
    );
    expect(fileRepository.renameSync).not.toHaveBeenCalled();
  });

  test('run renames when the existing destination is the same entry as the source', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['user.txt']);
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
    fileRepository.entryExistsSync.mockReturnValue(true);
    fileRepository.isSameEntrySync.mockReturnValue(true);
    fileRepository.statSync.mockReturnValue({ isFile: () => false });

    await useCase.run('dir', 'user', 'User');

    expect(fileRepository.renameSync.mock.calls).toEqual([
      ['dir/user.txt', 'dir/User.txt'],
    ]);
  });

  test('run throws when the destination is the same entry under a name that differs by more than case', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['oldFile.txt']);
    fileRepository.entryExistsSync.mockReturnValue(true);
    fileRepository.isSameEntrySync.mockReturnValue(true);

    await expect(useCase.run('dir', 'old', 'new')).rejects.toThrow(
      'the destination already exists',
    );
    expect(fileRepository.renameSync).not.toHaveBeenCalled();
  });

  test('run throws when two names differing only by case are both listed as separate entries', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['user.txt', 'User.txt']);
    fileRepository.entryExistsSync.mockReturnValue(true);
    fileRepository.isSameEntrySync.mockReturnValue(true);

    await expect(useCase.run('dir', 'user', 'User')).rejects.toThrow(
      'the destination already exists',
    );
    expect(fileRepository.renameSync).not.toHaveBeenCalled();
  });

  test('run neither reads nor writes symbolic links or non UTF-8 files', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['link.txt', 'data.bin']);
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
    fileRepository.statSync.mockReturnValue({ isFile: () => true });
    fileRepository.isSymbolicLinkSync.mockImplementation(
      (filePath) => filePath === 'dir/link.txt',
    );
    fileRepository.isUtf8TextFileSync.mockReturnValue(false);

    await useCase.run('dir', 'old', 'new');

    expect(fileRepository.readFileSync).not.toHaveBeenCalled();
    expect(fileRepository.writeFileSync).not.toHaveBeenCalled();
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

  test('run refuses to write changed content with multiple hard links', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['document.txt']);
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
    fileRepository.statSync.mockReturnValue({ isFile: () => true });
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);
    fileRepository.readFileSync.mockReturnValue('old content');
    fileRepository.hardLinkCountSync.mockReturnValue(2);

    await expect(useCase.run('dir', 'old', 'new')).rejects.toThrow('hard link');

    expect(fileRepository.writeFileSync).not.toHaveBeenCalled();
  });

  test('run does not refuse unchanged content with multiple hard links', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['document.txt']);
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
    fileRepository.statSync.mockReturnValue({ isFile: () => true });
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);
    fileRepository.readFileSync.mockReturnValue('unchanged content');
    fileRepository.hardLinkCountSync.mockReturnValue(2);

    await useCase.run('dir', 'old', 'new');

    expect(fileRepository.writeFileSync).not.toHaveBeenCalled();
  });

  test('run leaves the other hard link unchanged when refusing a rewrite', async () => {
    const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), 'replace-all-words-test-'),
    );
    const originalPath = path.join(directory, 'original.txt');
    const otherLinkPath = path.join(directory, 'other-link.txt');
    fs.writeFileSync(originalPath, 'old content');
    fs.linkSync(originalPath, otherLinkPath);
    const stringConvertor: StringConvertor = {
      camelCase: (word) => word,
      snakeCase: (word) => word,
      pascalCase: (word) => word,
      kebabCase: (word) => word,
      paramCase: (word) => word,
      screamSnakeCase: (word) => word,
    };

    await expect(
      new ReplaceAllWords(new FsFileRepository(), stringConvertor).run(
        directory,
        'old',
        'new',
      ),
    ).rejects.toThrow('hard link');
    expect(fs.readFileSync(originalPath, 'utf-8')).toBe('old content');
    expect(fs.readFileSync(otherLinkPath, 'utf-8')).toBe('old content');

    fs.rmSync(directory, { recursive: true });
  });

  test('run writes changed content when a file has one hard link', async () => {
    const { useCase, fileRepository } = createUseCaseAndMockRepositories();
    fileRepository.readdirSync.mockReturnValue(['document.txt']);
    fileRepository.lstatSync.mockReturnValue({ isDirectory: () => false });
    fileRepository.statSync.mockReturnValue({ isFile: () => true });
    fileRepository.isUtf8TextFileSync.mockReturnValue(true);
    fileRepository.readFileSync.mockReturnValue('old content');
    fileRepository.hardLinkCountSync.mockReturnValue(1);

    await useCase.run('dir', 'old', 'new');

    expect(fileRepository.writeFileSync).toHaveBeenCalledWith(
      'dir/document.txt',
      'new content',
      'utf-8',
    );
  });

  const createUseCaseAndMockRepositories = () => {
    const fileRepository: Mocked<FileRepository> = {
      readdirSync: jest.fn(),
      renameSync: jest.fn(),
      entryExistsSync: jest.fn(),
      isUtf8TextFileSync: jest.fn(),
      isSymbolicLinkSync: jest.fn(),
      isSameEntrySync: jest.fn(),
      lstatSync: jest.fn(),
      statSync: jest.fn(),
      readFileSync: jest.fn(),
      writeFileSync: jest.fn(),
      hardLinkCountSync: jest.fn(),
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
