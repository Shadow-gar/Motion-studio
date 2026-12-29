import type { MediaAsset, ProjectDocument } from '../../types/project';

const DB_NAME = 'astra-motion-studio-local';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const MEDIA = 'media';
const SETTINGS = 'settings';

interface StoredMedia { id: string; blob: Blob; updatedAt: string; }
interface StoredSetting { key: string; value: string; }
let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB is not available in this browser.')); return; }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(MEDIA)) db.createObjectStore(MEDIA, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { databasePromise = undefined; reject(request.error ?? new Error('Could not open local project storage.')); };
    request.onblocked = () => { databasePromise = undefined; reject(new Error('Local project storage is blocked by another Astra tab. Close older tabs and retry.')); };
  });
  return databasePromise;
}

async function requestResult<T>(storeName: string, mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const request = action(transaction.objectStore(storeName));
    let result!: T;
    let requestSucceeded = false;
    request.onsuccess = () => { result = request.result; requestSucceeded = true; };
    request.onerror = () => reject(request.error ?? new Error(`IndexedDB request failed: ${storeName}`));
    transaction.oncomplete = () => {
      if (requestSucceeded) resolve(result);
      else reject(new Error(`IndexedDB transaction completed without a result: ${storeName}`));
    };
    transaction.onerror = () => reject(transaction.error ?? new Error(`IndexedDB transaction failed: ${storeName}`));
    transaction.onabort = () => reject(transaction.error ?? new Error(`IndexedDB transaction aborted: ${storeName}`));
  });
}

export const localProjectStorage = {
  async saveProject(project: ProjectDocument): Promise<void> {
    await requestResult(PROJECTS, 'readwrite', (store) => store.put(project));
    await requestResult(SETTINGS, 'readwrite', (store) => store.put({ key: 'lastProjectId', value: project.id } satisfies StoredSetting));
  },
  /** Saves a project that is not the one being edited, without changing what reopens on launch. */
  async putProject(project: ProjectDocument): Promise<void> { await requestResult(PROJECTS, 'readwrite', (store) => store.put(project)); },
  getProject(id: string) { return requestResult<ProjectDocument | undefined>(PROJECTS, 'readonly', (store) => store.get(id)); },
  async getLastProject(): Promise<ProjectDocument | undefined> {
    const setting = await requestResult<StoredSetting | undefined>(SETTINGS, 'readonly', (store) => store.get('lastProjectId'));
    if (setting?.value) { const project = await this.getProject(setting.value); if (project) return project; }
    const all = await requestResult<ProjectDocument[]>(PROJECTS, 'readonly', (store) => store.getAll());
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  },
  listProjects() { return requestResult<ProjectDocument[]>(PROJECTS, 'readonly', (store) => store.getAll()); },
  async deleteProject(id: string): Promise<void> { await requestResult(PROJECTS, 'readwrite', (store) => store.delete(id)); },
  async saveMedia(asset: MediaAsset, blob: Blob): Promise<void> {
    const stored: StoredMedia = { id: asset.id, blob, updatedAt: new Date().toISOString() };
    await requestResult(MEDIA, 'readwrite', (store) => store.put(stored));
  },
  async getMediaBlob(id: string): Promise<Blob | undefined> { const item = await requestResult<StoredMedia | undefined>(MEDIA, 'readonly', (store) => store.get(id)); return item?.blob; },
  async deleteMedia(id: string): Promise<void> { await requestResult(MEDIA, 'readwrite', (store) => store.delete(id)); },
};
