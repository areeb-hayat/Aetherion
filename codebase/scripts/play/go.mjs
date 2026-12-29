// node go.mjs CHN : a new campaign for this country at once (dev build), past the menus and the first steps.
import { page } from './cdp.mjs';
const { js, sleep, close } = await page(), n = process.argv[2] ?? 'IND', until = async (what, ms) => { for (let t = 0; t < ms; t += 200) { if ((await js(what)) === true) return true; await sleep(200); } return false; };
await until('!!window.__globe', 60000);
await js(`(async()=>{(await import('/src/store/settingsStore.ts')).useSettingsStore.setState({showTutorial:false});(await import('/src/features/menu/startCampaign.ts')).startCampaign('${n}');(await import('/src/store/firstSteps.ts')).useFirstSteps.setState({at:null})})()`);
console.log((await until('window.__globe.mode === "play" && window.__globe.names.mesh.visible', 60000)) ? `playing ${n}` : 'NO MAP'); close();
