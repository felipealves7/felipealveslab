// A local SQLite copy of what D1 holds for Ask the Lab, behind D1's prepare/bind/all interface.
// The tests and the test run read governed.sql into it, so they run the Worker's own queries and the
// approved calculations' SQL on exactly the rows D1 will serve (node:sqlite, built into Node 22).

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export const GOVERNED = new URL('./governed.sql', import.meta.url);

/** D1's interface over a node:sqlite database: prepare(sql).bind(...params).all() and .first(). */
export function asD1(db) {
  return {
    prepare(sql) {
      let params = [];
      const statement = {
        bind(...p) {
          params = p;
          return statement;
        },
        async all() {
          return { results: db.prepare(sql).all(...params) };
        },
        async first() {
          return db.prepare(sql).get(...params) ?? null;
        },
      };
      return statement;
    },
  };
}

/** governed.sql in memory, view included, as D1 will hold it once loaded. */
export function openGoverned(path = GOVERNED) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(path, 'utf8'));
  return asD1(db);
}
