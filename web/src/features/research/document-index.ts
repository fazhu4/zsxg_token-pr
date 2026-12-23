/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

export type StoredIndex = {
  version: string
  offsets: [number, number, number, number][]
  vectors: number[][]
}
export type DocumentCache = {
  get: (id: number) => Promise<StoredIndex | undefined>
  put: (id: number, value: StoredIndex) => Promise<void>
}

// A single atomic record per document and embedding configuration.
// Never store the source, credential, query or answer.
async function access<T>(
  mode: IDBTransactionMode,
  request: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('knowledge-vectors-v1', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('documents')
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('documents', mode)
      const op = request(tx.objectStore('documents'))
      tx.oncomplete = () => resolve(op.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export function documentCache(
  owner: number,
  model: string,
  credential: string
): DocumentCache {
  const key = (id: number) => [owner, id, model.trim(), credential]
  return {
    get: (id) =>
      access<StoredIndex | undefined>('readonly', (store) =>
        store.get(key(id))
      ),
    put: async (id, value) => {
      await access('readwrite', (store) => store.put(value, key(id)))
    },
  }
}

export async function clearDocumentIndexes(owner: number, id?: number) {
  if (typeof indexedDB === 'undefined') return
  const prefix = id === undefined ? [owner] : [owner, id]
  await access('readwrite', (store) =>
    store.delete(IDBKeyRange.bound(prefix, [...prefix, []]))
  )
}
