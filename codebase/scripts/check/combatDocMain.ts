import { writeFileSync } from 'node:fs';
import { combatDictionaryMarkdown } from './combatDoc';
// node scripts/combat-dict.mjs [out]: rewrites docs/COMBAT_DICTIONARY.md from config/combatDictionary
writeFileSync(process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md', combatDictionaryMarkdown());
console.log('wrote', process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md');
