/**
 * Read-only index audit. Prints every collection and its indexes so stale
 * legacy unique indexes (for example `theater_name_1`) can be found before a
 * seed or migration fails on E11000.
 *
 * Usage: node scripts/checkIndexes.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const run = async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;
  console.log(`Database: ${db.databaseName}\n`);

  const collections = await db.listCollections().toArray();
  if (collections.length === 0) {
    console.log('No collections yet.');
  }

  for (const collection of collections) {
    const indexes = await db.collection(collection.name).indexes();
    console.log(collection.name);
    for (const index of indexes) {
      const flags = [index.unique ? 'unique' : null, index.sparse ? 'sparse' : null]
        .filter(Boolean)
        .join(', ');
      console.log(`  ${index.name}${flags ? ` [${flags}]` : ''} ${JSON.stringify(index.key)}`);
    }
    console.log('');
  }

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error('Index audit failed:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
