/** A small in-memory GlideRecord, for testing ServiceNow scripts outside ServiceNow. */
export function createGlideRecord(tables) {
  return class GlideRecord {
    constructor(table) {
      this.rows = tables[table] ?? [];
      this.filters = [];
      this.position = -1;
    }

    addQuery(field, value) { this.filters.push([field, value]); }
    orderByDesc(field) { this.sortField = field; }
    setLimit(limit) { this.limit = limit; }

    query() {
      this.found = this.rows.filter((row) => this.filters.every(([field, value]) => row[field] === value));
      if (this.sortField) this.found.sort((a, b) => b[this.sortField].localeCompare(a[this.sortField]));
      this.found = this.found.slice(0, this.limit);
    }

    next() {
      this.position += 1;
      this.row = this.found[this.position];
      return Boolean(this.row);
    }

    get(...args) {
      const [field, value] = args.length === 2 ? args : ['sys_id', args[0]];
      this.row = this.rows.find((row) => row[field] === value);
      return Boolean(this.row);
    }

    getValue(field) { return this.row[field] ?? null; }
    getDisplayValue(field) { return this.row[field] ?? ''; }
  };
}
