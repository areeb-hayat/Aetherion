import { writeFileSync } from 'node:fs';
import { combatDictionaryMarkdown, difficultyMarkdown } from './combatDoc';
import { diplomacyDictionaryMarkdown } from './diplomacyDoc';
import { dealsDictionaryMarkdown } from './dealsDoc';
import { armsDictionaryMarkdown } from './armsDoc';
// node scripts/combat-dict.mjs [out]: rewrites docs/COMBAT_DICTIONARY.md from config/combatDictionary
writeFileSync(process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md', combatDictionaryMarkdown());
writeFileSync('../docs/DIFFICULTY.md', difficultyMarkdown());
console.log('wrote', process.argv[2] ?? '../docs/COMBAT_DICTIONARY.md');
writeFileSync('../docs/DIPLOMACY_DICTIONARY.md', diplomacyDictionaryMarkdown());
writeFileSync('../docs/DEALS_DICTIONARY.md', dealsDictionaryMarkdown());
writeFileSync('../docs/ARMS_DICTIONARY.md', armsDictionaryMarkdown());
