import { writeFileSync } from 'node:fs';
import { combatDictionaryMarkdown, difficultyMarkdown } from './combatDoc';
// node scripts/combat-dict.mjs [out]: rewrites docs/COMBAT_DICTIONARY.md from config/combatDictionary
writeFileSync(process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md', combatDictionaryMarkdown());
writeFileSync('../docs/DIFFICULTY.md', difficultyMarkdown());
console.log('wrote', process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md');
