// Optional read-only check. Do not print notes, paths or queries from a real library.
import { searchItems, statsOf } from '../lib/store.mjs';

const base = process.argv[2] || undefined;
const { total } = await statsOf(base);
const search = await searchItems({ query: '实习' }, base);
console.log(JSON.stringify({ total, matchingInternships: search.total }));
