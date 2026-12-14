import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { basename, extname, resolve } from 'node:path'

export interface PhotoStorage {
  put(reportId: string, extension: string, contents: Buffer): Promise<string>
  delete(key: string): Promise<void>
}

export class LocalPhotoStorage implements PhotoStorage {
  private readonly directory: string

  constructor(directory: string) {
    this.directory = resolve(directory)
  }

  async put(reportId: string, extension: string, contents: Buffer): Promise<string> {
    await mkdir(this.directory, { recursive: true })
    const key = `${reportId}${extname(`photo.${extension}`)}`
    await writeFile(resolve(this.directory, key), contents, { flag: 'wx', mode: 0o600 })
    return key
  }

  async delete(key: string): Promise<void> {
    if (basename(key) !== key) {
      throw new Error('Invalid photo storage key.')
    }
    await unlink(resolve(this.directory, key))
  }
}
