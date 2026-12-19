export interface FileRepository {
  readdirSync: (path: string) => string[];
  renameSync: (oldPath: string, newPath: string) => void;
  entryExistsSync: (path: string) => boolean;
  lstatSync: (path: string) => { isDirectory: () => boolean };
  isSameEntrySync: (pathA: string, pathB: string) => boolean;
  isSymbolicLinkSync: (path: string) => boolean;
  isUtf8TextFileSync: (path: string) => boolean;
  statSync: (path: string) => { isFile: () => boolean };
  readFileSync: (path: string, encoding: string) => string;
  writeFileSync: (path: string, content: string, encoding: string) => void;
  hardLinkCountSync: (path: string) => number;
}
