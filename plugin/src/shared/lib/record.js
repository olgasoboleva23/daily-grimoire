// Read-only access to one stored record, its external ID and its plain JSON value.
export class Record {
  constructor(record, id) {
    this._record = record;
    this._id = id;
  }

  get id() { return this._id; }
  get record() { return this._record; }
  toJSON() { return this.record; }
}
