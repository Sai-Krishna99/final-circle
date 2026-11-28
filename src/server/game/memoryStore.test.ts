import { MemoryStore } from './memoryStore';
import { describeStore } from './storeContract';

describeStore('MemoryStore', () => new MemoryStore());
