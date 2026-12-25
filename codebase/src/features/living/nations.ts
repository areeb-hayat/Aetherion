/** Which nations the living map paints things for: a thing carries the number of its nation in this list, 0 for nobody. The mock-up has its own few; the game says its list before it loads the rest of the living map. */
export interface Nation { id: string; /** The picture in public/data/flags. */ flag: string; /** Its colour on the map. */ colour?: string }
let list: Nation[] = [{ id: '', flag: '' }, { id: 'PAK', flag: 'pk' }, { id: 'IRN', flag: 'ir' }, { id: 'IND', flag: 'in' }, { id: 'USA', flag: 'us' }, { id: 'CHN', flag: 'cn' }, { id: 'RUS', flag: 'ru' }, { id: 'GBR', flag: 'gb' }, { id: 'FRA', flag: 'fr' }, { id: 'TUR', flag: 'tr' }, { id: 'SAU', flag: 'sa' }, { id: 'JPN', flag: 'jp' }, { id: 'EGY', flag: 'eg' }], game = false;
export const setNations = (l: Nation[]) => { list = [{ id: '', flag: '' }, ...l]; game = true; };
export const nations = () => list;
/** The whole world's list: smaller pictures, so that they stay light. */
export const manyNations = () => game;
