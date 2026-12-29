// The song database: PocketBase on the home server.
//
// The app was written against Supabase, so `db` answers the same small set of
// calls it makes — from(table).select/insert/update/delete with eq, order,
// limit and single, and storage.from('stems').upload/getPublicUrl/remove — and
// turns them into PocketBase requests. Results come back as { data, error }
// just as they did, so the code that reads songs did not have to change shape.

import PocketBase from 'pocketbase';

// In the browser Vite supplies the settings; the song fetcher runs under Node
const env = import.meta.env || globalThis.process?.env || {};

export const POCKETBASE_URL = (
  env.VITE_POCKETBASE_URL || env.POCKETBASE_URL || 'https://repertoire.mattyhutson.com'
).replace(/\/$/, '');

export const pb = new PocketBase(POCKETBASE_URL);
// Several parts of a page ask for the same list at once; let them all finish
pb.autoCancellation(false);

// PocketBase adds bookkeeping to every record that the app never asked for
const BOOKKEEPING = ['collectionId', 'collectionName', 'expand', 'created', 'updated'];
const clean = (record) => {
  const row = { ...record };
  BOOKKEEPING.forEach(key => delete row[key]);
  return row;
};

const asError = (error) => ({
  message: error?.response?.message || error?.message || String(error),
  code: error?.status ? String(error.status) : undefined,
  status: error?.status,
  details: error?.response?.data
});

const ALL_COLUMNS = (columns) => !columns || columns.trim() === '*';

class Query {
  constructor(table) {
    this.table = table;
    this.action = 'select';
    this.filters = [];
    this.sort = null;
    this.max = null;
    this.one = false;
    this.columns = null;
    this.payload = null;
  }

  select(columns) {
    // After insert/update this asks for the changed rows back, which they always are
    if (this.action === 'select') this.columns = columns;
    return this;
  }

  insert(rows) {
    this.action = 'insert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(values) {
    this.action = 'update';
    this.payload = values;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  eq(field, value) {
    this.filters.push([field, value]);
    return this;
  }

  order(field, { ascending = true } = {}) {
    this.sort = `${ascending ? '' : '-'}${field}`;
    return this;
  }

  limit(count) {
    this.max = count;
    return this;
  }

  single() {
    this.one = true;
    return this;
  }

  maybeSingle() {
    return this.single();
  }

  get filterText() {
    if (!this.filters.length) return '';
    const params = {};
    const parts = this.filters.map(([field, value], index) => {
      params[`v${index}`] = value;
      return `${field} = {:v${index}}`;
    });
    return pb.filter(parts.join(' && '), params);
  }

  async matching() {
    const collection = pb.collection(this.table);
    const options = {};
    if (this.filterText) options.filter = this.filterText;
    if (this.sort) options.sort = this.sort;
    if (!ALL_COLUMNS(this.columns)) options.fields = this.columns.replace(/\s/g, '');
    if (this.max) return (await collection.getList(1, this.max, { ...options, skipTotal: true })).items;
    return collection.getFullList({ batch: 1000, ...options });
  }

  async run() {
    const collection = pb.collection(this.table);
    let rows;
    switch (this.action) {
      case 'insert':
        rows = [];
        for (const row of this.payload) rows.push(await collection.create(row));
        break;
      case 'update': {
        const targets = await this.matching();
        rows = [];
        for (const target of targets) rows.push(await collection.update(target.id, this.payload));
        break;
      }
      case 'delete': {
        const targets = await this.matching();
        for (const target of targets) await collection.delete(target.id);
        rows = targets;
        break;
      }
      default:
        rows = await this.matching();
    }

    rows = rows.map(clean);
    if (!this.one) return { data: rows, error: null };
    if (rows.length === 1) return { data: rows[0], error: null };
    return {
      data: null,
      // The code Supabase gave when a single row was asked for and none came back
      error: { message: rows.length ? 'More than one row matched' : 'No row matched', code: 'PGRST116' }
    };
  }

  then(resolve, reject) {
    return this.run().catch(error => ({ data: null, error: asError(error) })).then(resolve, reject);
  }
}

// ---- Backing-track files ----
//
// Each file is a stem_files record found by the path it would have had in a
// storage bucket. /stems/<path> on the server leads to it, so an address can
// be given out the moment the path is chosen.

const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export const stemUrl = (path) => `${POCKETBASE_URL}/stems/${encodePath(path)}`;

/** A track address as stored: either a whole URL or a path on this server */
export const resolveTrackUrl = (src) =>
  typeof src === 'string' && src.startsWith('/stems/') ? `${POCKETBASE_URL}${src}` : src;

const findStemFile = (path) =>
  pb.collection('stem_files').getFirstListItem(pb.filter('path = {:path}', { path }));

const bucket = {
  async upload(path, file) {
    try {
      const form = new FormData();
      form.append('path', path);
      form.append('text_id', path.split('/')[0]);
      form.append('file', file, file?.name || path.split('/').pop());
      await pb.collection('stem_files').create(form);
      return { data: { path }, error: null };
    } catch (error) {
      return { data: null, error: asError(error) };
    }
  },

  getPublicUrl(path) {
    return { data: { publicUrl: stemUrl(path) } };
  },

  async remove(paths) {
    try {
      for (const path of paths) {
        const record = await findStemFile(path).catch(() => null);
        if (record) await pb.collection('stem_files').delete(record.id);
      }
      return { data: paths, error: null };
    } catch (error) {
      return { data: null, error: asError(error) };
    }
  }
};

export const db = {
  from: (table) => new Query(table),
  storage: { from: () => bucket }
};

// ---- Signing in ----

export const isSignedIn = () => pb.authStore.isValid;

export const signIn = async (username, password) => {
  await pb.collection('users').authWithPassword(username.trim(), password);
};

export const signOut = () => pb.authStore.clear();

// Remember me: a sign-in lasts a year, and each visit starts the year over,
// so a browser in use never asks again. Only a sign-in the server rejects is
// forgotten; being offline or the Pi being down keeps you signed in.
if (typeof window !== 'undefined' && pb.authStore.isValid) {
  pb.collection('users').authRefresh().catch(error => {
    if (error?.status === 401 || error?.status === 403) pb.authStore.clear();
  });
}

/** Calls back whenever someone signs in or out, including a token that runs out */
export const onAuthChange = (callback) => pb.authStore.onChange(() => callback(pb.authStore.isValid));
