import { expect, Page } from '@playwright/test';

export const FIRESTORE_EMULATOR_URL =
  'http://127.0.0.1:8080/v1/projects/bite-tribe/databases/(default)/documents';

export const seedFirestoreDocument = async (
  page: Page,
  documentPath: string,
  fields: Record<string, unknown>,
): Promise<void> => {
  const response = await page.request.patch(
    `${FIRESTORE_EMULATOR_URL}/${documentPath}`,
    {
      headers: { Authorization: 'Bearer owner' },
      data: { fields },
    },
  );

  expect(response.ok(), await response.text()).toBeTruthy();
};

/**
 * Writes only the named fields. `seedFirestoreDocument` replaces the whole
 * document, which would strip the shared default profile every other journey
 * reads; an update mask leaves the rest alone, and a masked field missing from
 * `fields` is deleted.
 */
export const patchFirestoreFields = async (
  page: Page,
  documentPath: string,
  fields: Record<string, unknown>,
  mask: string[] = Object.keys(fields),
): Promise<void> => {
  const query = mask
    .map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`)
    .join('&');
  const response = await page.request.patch(
    `${FIRESTORE_EMULATOR_URL}/${documentPath}?${query}`,
    { headers: { Authorization: 'Bearer owner' }, data: { fields } },
  );

  expect(response.ok(), await response.text()).toBeTruthy();
};

/**
 * Removes a seeded document again. The emulator keeps every write for the whole
 * run, so a spec whose fixtures would otherwise stay visible to later specs
 * (a Bite in the shared nearby feed, say) can hand them back here.
 */
export const deleteFirestoreDocument = async (
  page: Page,
  documentPath: string,
): Promise<void> => {
  const response = await page.request.delete(
    `${FIRESTORE_EMULATOR_URL}/${documentPath}`,
    { headers: { Authorization: 'Bearer owner' } },
  );

  expect(response.ok(), await response.text()).toBeTruthy();
};

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

const decodeValue = (value: FirestoreValue): unknown => {
  if (value.stringValue !== undefined) return value.stringValue;
  if (value.integerValue !== undefined) return Number(value.integerValue);
  if (value.doubleValue !== undefined) return value.doubleValue;
  if (value.booleanValue !== undefined) return value.booleanValue;
  if (value.nullValue !== undefined) return null;
  if (value.arrayValue !== undefined) {
    return (value.arrayValue.values ?? []).map(decodeValue);
  }
  if (value.mapValue !== undefined) {
    return decodeFields(value.mapValue.fields ?? {});
  }
  return undefined;
};

const decodeFields = (
  fields: Record<string, FirestoreValue>,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]),
  );

/** A queried document together with the path needed to read or delete it again. */
export interface QueriedDocument {
  path: string;
  fields: Record<string, unknown>;
}

/**
 * Every document of a collection matching one string field, with its path.
 *
 * Used where the assertion is about how many documents match — "the Bite landed
 * in exactly one list" — or where the matches have to be cleared to establish a
 * precondition, neither of which a single-document lookup can express.
 */
export const queryDocumentsByStringField = async (
  page: Page,
  collectionId: string,
  fieldPath: string,
  value: string,
  limit?: number,
): Promise<QueriedDocument[]> => {
  const response = await page.request.post(
    `${FIRESTORE_EMULATOR_URL}:runQuery`,
    {
      headers: { Authorization: 'Bearer owner' },
      data: {
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath },
              op: 'EQUAL',
              value: { stringValue: value },
            },
          },
          ...(limit === undefined ? {} : { limit }),
        },
      },
    },
  );

  if (!response.ok()) throw new Error(await response.text());

  const results = (await response.json()) as Array<{
    document?: FirestoreDocument;
  }>;

  return results
    .map((result) => result.document)
    .filter((document): document is FirestoreDocument => !!document)
    .map((document) => ({
      // `name` is the absolute resource name; the helpers here take the path
      // relative to the documents root.
      path: document.name.split('/documents/')[1],
      fields: decodeFields(document.fields ?? {}),
    }));
};

export const getDocumentByStringField = async (
  page: Page,
  collectionId: string,
  fieldPath: string,
  value: string,
): Promise<Record<string, unknown> | undefined> => {
  const [document] = await queryDocumentsByStringField(
    page,
    collectionId,
    fieldPath,
    value,
    1,
  );

  return document?.fields;
};

export const getBiteByName = (
  page: Page,
  biteName: string,
): Promise<Record<string, unknown> | undefined> =>
  getDocumentByStringField(page, 'bites', 'name', biteName);

/**
 * Every document of a collection or subcollection, decoded. Used where the
 * assertion is about how many documents a flow wrote (a BiteTrail's `sells`
 * entries, say) rather than about one known document path.
 */
export const listFirestoreCollection = async (
  page: Page,
  collectionPath: string,
): Promise<Array<Record<string, unknown>>> => {
  const response = await page.request.get(
    `${FIRESTORE_EMULATOR_URL}/${collectionPath}`,
    { headers: { Authorization: 'Bearer owner' } },
  );

  if (!response.ok()) throw new Error(await response.text());

  const { documents } = (await response.json()) as {
    documents?: FirestoreDocument[];
  };

  return (documents ?? []).map((document) =>
    decodeFields(document.fields ?? {}),
  );
};

/**
 * Empties a collection, document by document.
 *
 * Deleting a document does **not** delete its subcollections - Firestore keeps
 * them, and the emulator keeps everything for the whole run - so a fixture that
 * only deletes the parent leaves the children behind for the next spec. The
 * orders under a table visit are exactly that: the next run seeds the same
 * visit id and finds the previous run's dinner already under it.
 */
export const deleteFirestoreCollection = async (
  page: Page,
  collectionPath: string,
): Promise<void> => {
  const response = await page.request.get(
    `${FIRESTORE_EMULATOR_URL}/${collectionPath}`,
    { headers: { Authorization: 'Bearer owner' } },
  );

  if (!response.ok()) return;

  const { documents } = (await response.json()) as {
    documents?: FirestoreDocument[];
  };

  for (const document of documents ?? []) {
    const path = document.name.slice(document.name.indexOf('/documents/') + 11);

    await deleteFirestoreDocument(page, path);
  }
};

export const getFirestoreDocument = async (
  page: Page,
  documentPath: string,
): Promise<Record<string, unknown> | undefined> => {
  const response = await page.request.get(
    `${FIRESTORE_EMULATOR_URL}/${documentPath}`,
    { headers: { Authorization: 'Bearer owner' } },
  );

  if (response.status() === 404) return undefined;
  if (!response.ok()) throw new Error(await response.text());

  const document = (await response.json()) as FirestoreDocument;
  return decodeFields(document.fields ?? {});
};

export const expectBiteFields = async (
  page: Page,
  biteName: string,
  fields: Record<string, unknown>,
): Promise<void> => {
  await expect
    .poll(() => getBiteByName(page, biteName), { timeout: 15_000 })
    .toMatchObject(fields);
};

export const expectFirestoreDocument = async (
  page: Page,
  documentPath: string,
  fields: Record<string, unknown>,
): Promise<void> => {
  await expect
    .poll(() => getFirestoreDocument(page, documentPath), { timeout: 15_000 })
    .toMatchObject(fields);
};
