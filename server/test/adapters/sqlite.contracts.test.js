// Runs every contract suite against SQLite with each available driver (WORKPLAN §7 task 6).
import { runContentContract } from '../contracts/content.contract.js';
import { runKvContract, runUnitOfWorkContract } from '../contracts/kv.contract.js';
import { availableDrivers } from './drivers.js';
import { sqliteMakeAdapters } from './harness.js';

const drivers = await availableDrivers();

for (const driver of drivers) {
  const makeAdapters = await sqliteMakeAdapters(driver);
  const label = `sqlite (${driver})`;
  runKvContract(label, makeAdapters);
  runUnitOfWorkContract(label, makeAdapters);
  runContentContract(label, makeAdapters);
}
