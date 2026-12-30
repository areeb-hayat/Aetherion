/**
 * Crises and stories (docs/SPEC_SHIP.md 9): twelve chains of three to six questions. Each answer decides what is asked next, each story has an end that is remembered,
 * and each is set off by the real state of the world (store/stories `ripe`). Prices are shares of a year's output; stocks are turns of use.
 * No code names, no dead ends: the check walks every way through every story.
 */
import type { SlotId } from '@/config/people';
import type { StockId } from '@/config/stockpiles';
import type { PaintedName } from '@/ui/icons/Painted';
import { HOME_STORIES } from '@/config/storiesHome';
import { WAR_STORIES } from '@/config/storiesWar';

export type LongId = 'drought' | 'flood' | 'strike' | 'sickness' | 'refugees' | 'scandal' | 'plot' | 'hunger' | 'blackout' | 'hacking' | 'bank' | 'leak';
/** The short ones (docs/SPEC_DOMINATION.md 14): two to four questions, each out of something that has really happened. */
export type ShortId = keyof typeof WAR_STORIES | keyof typeof HOME_STORIES;
export type StoryId = LongId | ShortId;
/** What an answer does at once. */
export interface StoryFx {
  /** Share of a year's output paid (below 0: received). */ pay?: number;
  unrest?: number; support?: number; fame?: number;
  /** Growth a year, and for how many years. */ growth?: [number, number];
  /** Turns of use added to a stock (below 0: taken). */ stock?: [StockId, number];
  /** What the other country of the story thinks of us. */ other?: number;
  /** The third country of the story. */ third?: number;
  /** What {place} thinks of us, from -1 (they will not forget it) to 1. */ here?: number;
  /** The two others step back from their war. */ cool?: true;
  /** Not forgotten: it may come back years later (store/storyCauses). */ mark?: string;
  /** An official goes. */ sack?: SlotId;
}
/** The next question, or an end; or a chance: [the good way, how likely, the other way]. */
export type Next = string | readonly [string, number, string];
export interface StoryOption { id: string; label: string; says: string; fx?: StoryFx; to: Next }
export interface StoryStep { title: string; body: string; from: SlotId; options: readonly StoryOption[]; /** The answer if we say nothing. */ quiet: string }
export type Tone = 'good' | 'mixed' | 'bad';
export interface StoryEnd { tone: Tone; title: string; says: string; fx: StoryFx }
export interface Story { label: string; icon: PaintedName; first: string; steps: Record<string, StoryStep>; ends: Record<Tone, StoryEnd> }

const o = (id: string, label: string, says: string, to: Next, fx?: StoryFx): StoryOption => ({ id, label, says, to, fx });
/** {place} a province of ours, {capital}, {other} another country, {us} our country; {third}, {people} and {lost} in some of the short ones. */
const LONG: Record<LongId, Story> = {
  drought: {
    label: 'The drought', icon: 'drought', first: 'dry',
    steps: {
      dry: { title: 'The rain does not come', body: 'The fields around {place} are cracking. A third of the harvest may be lost.', from: 'interior', quiet: 'wait', options: [
        o('wells', 'Drill wells', 'Slow and dear, but the water stays ours.', ['relief', 0.7, 'bread'], { pay: 0.0008 }),
        o('buy', 'Buy grain abroad', 'Ships come before the shelves are empty.', 'bread', { pay: 0.0005, stock: ['FOOD', 2] }),
        o('wait', 'Wait for rain', 'It has always come so far.', 'queues', { stock: ['FOOD', -2] })] },
      relief: { title: 'The wells hold', body: 'There is water, but not for everybody. The big farms offer to pay for theirs.', from: 'finance', quiet: 'share', options: [
        o('share', 'Share it by the head', 'Small farms live. The big ones complain.', 'lesson', { unrest: -1, support: 1 }),
        o('sell', 'Sell it to the big farms', 'Money for the treasury, dry wells for the villages.', 'farmers', { pay: -0.0004, unrest: 1.5 })] },
      bread: { title: 'Bread costs a third more', body: 'Bakers in {capital} blame the millers, the millers blame the farmers.', from: 'finance', quiet: 'cap', options: [
        o('cap', 'Cap the price', 'The towns are calm. The farmers pay for it.', 'farmers', { unrest: -1, growth: [-0.002, 1] }),
        o('cards', 'Hand out bread cards', 'The poor eat. The treasury pays.', 'lesson', { pay: 0.001, support: 1.5 }),
        o('market', 'Let prices run', 'It costs us nothing today.', 'march', { unrest: 2.5 })] },
      queues: { title: 'Queues before dawn', body: 'People stand for bread from four in the morning. Somebody films every queue.', from: 'interior', quiet: 'ration', options: [
        o('army', 'Let the army bake', 'Ovens in every barracks, and soldiers handing out loaves.', ['lesson', 0.6, 'march'], { pay: 0.0006, unrest: -1 }),
        o('ration', 'Ration it', 'Fair, and hated.', 'march', { unrest: 2 })] },
      farmers: { title: 'Tractors on the motorway', body: 'The farmers want what we took from them. They have parked across every road into {capital}.', from: 'interior', quiet: 'refuse', options: [
        o('pay', 'Pay them what they lost', 'They go home, and they remember it.', 'lesson', { pay: 0.0006, support: 1 }),
        o('refuse', 'Wait them out', 'They have time. The shops do not.', 'march', { unrest: 1, support: -1 })] },
      march: { title: 'Bread marches', body: 'A hundred thousand people walk past the ministry with empty bags.', from: 'interior', quiet: 'police', options: [
        o('speak', 'Go out and speak', 'It can turn a crowd. It can also go wrong.', ['lesson', 0.55, 'square'], { support: 1 }),
        o('stores', 'Open the state stores', 'Everything we have, now.', 'lesson', { stock: ['FOOD', -2], unrest: -2 }),
        o('police', 'Send the police', 'The street is empty by night. Nobody forgets it.', 'square', { unrest: 2, fame: -1 })] },
      square: { title: 'The square stays full', body: 'They sleep there now. They want a minister\'s head.', from: 'spyChief', quiet: 'hold', options: [
        o('sack', 'Give them the minister', 'Somebody has to go.', 'end:mixed', { sack: 'finance', unrest: -2 }),
        o('hold', 'Hold on', 'Winter will send them home.', 'end:bad', { unrest: 2 })] },
      lesson: { title: 'After the dry year', body: 'It rained at last. The question is whether the next dry year finds us ready.', from: 'finance', quiet: 'forget', options: [
        o('stores', 'Build great granaries', 'Never again.', 'end:good', { pay: 0.0008, stock: ['FOOD', 3] }),
        o('forget', 'Be glad it is over', 'The money is needed elsewhere.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The dry year, and nobody starved', says: 'People still talk about the granaries.', fx: { support: 3, fame: 2 } },
      mixed: { tone: 'mixed', title: 'The dry year passed', says: 'It rained in the end. That is what most remember.', fx: { support: 0.5 } },
      bad: { tone: 'bad', title: 'The bread years', says: 'Mothers still tell of the queues, and of who sent the police.', fx: { support: -4, growth: [-0.004, 1] } },
    },
  },
  flood: {
    label: 'The flood', icon: 'flood', first: 'rising',
    steps: {
      rising: { title: 'The river is rising', body: 'The gauge at {place} stands higher than ever measured. The engineers give it two days.', from: 'interior', quiet: 'watch', options: [
        o('move', 'Move everybody out', 'Hundreds of thousands on the roads, perhaps for nothing.', 'camps', { pay: 0.0006, unrest: 0.5 }),
        o('dyke', 'Send the army to the dykes', 'Sandbags all night.', ['mud', 0.55, 'broken'], { pay: 0.0003 }),
        o('watch', 'Watch the gauge', 'Most floods stop short.', ['mud', 0.25, 'broken'])] },
      broken: { title: 'The dyke has broken', body: '{place} is under water. People are on their roofs.', from: 'defence', quiet: 'own', options: [
        o('all', 'Every helicopter we have', 'Nothing else flies this week.', 'camps', { pay: 0.0008, support: 1, stock: ['OIL', -0.5] }),
        o('help', 'Ask the neighbours for help', 'They come at once. It does not look strong.', 'camps', { fame: -1, other: 4 }),
        o('own', 'Leave it to the town', 'It has a fire brigade.', 'anger', { unrest: 3, support: -2 })] },
      camps: { title: 'A town in tents', body: 'The schools are full of beds. People ask when they can go home.', from: 'interior', quiet: 'tents', options: [
        o('homes', 'Build them new homes', 'On higher ground, before winter.', 'blame', { pay: 0.0012, support: 2 }),
        o('tents', 'Leave them in the tents', 'It costs nothing, and winter is coming.', 'anger', { unrest: 1.5 })] },
      mud: { title: 'Mud to the knees', body: 'The water stopped a hand below the top. The cellars are full, the houses stand.', from: 'interior', quiet: 'thanks', options: [
        o('thanks', 'Thank the helpers', 'A medal costs little.', 'blame', { support: 0.5 }),
        o('clean', 'Pay for the cleaning', 'Fast, and nobody has to beg.', 'blame', { pay: 0.0003, support: 1 })] },
      anger: { title: 'Where was the government?', body: 'The picture of a child on a roof is on every front page.', from: 'foreign', quiet: 'silence', options: [
        o('go', 'Go there in rubber boots', 'They may shout. They may also shake your hand.', ['blame', 0.6, 'court'], { support: 1 }),
        o('silence', 'Say nothing', 'The news moves on.', 'court', { support: -2 })] },
      blame: { title: 'Who built the dykes?', body: 'The report says the money for them was spent on something else.', from: 'intel', quiet: 'shelve', options: [
        o('new', 'Build new ones', 'Higher, wider, and with somebody watching.', 'end:good', { pay: 0.001 }),
        o('shelve', 'File the report', 'Nobody reads four hundred pages.', 'end:mixed')] },
      court: { title: 'The families go to court', body: 'They want names, and money for what they lost.', from: 'interior', quiet: 'fight', options: [
        o('settle', 'Settle with them', 'Dear, and it ends.', 'end:mixed', { pay: 0.0008 }),
        o('fight', 'Fight every case', 'It takes years, and all of it is on the news.', 'end:bad', { unrest: 1 })] },
    },
    ends: {
      good: { tone: 'good', title: 'The river stays in its bed', says: 'Families picnic on the new dykes.', fx: { support: 3, growth: [0.001, 3] } },
      mixed: { tone: 'mixed', title: 'The flood went down', says: 'A line on the walls shows how high it stood.', fx: { support: 0.5 } },
      bad: { tone: 'bad', title: 'The town that was left alone', says: '{place} has not forgiven us.', fx: { support: -4, unrest: 1 } },
    },
  },
  strike: {
    label: 'The great strike', icon: 'strikeAction', first: 'gate',
    steps: {
      gate: { title: 'The gates are shut', body: 'Ten thousand workers in {place} have put down their tools. They want a tenth more pay.', from: 'finance', quiet: 'wait', options: [
        o('talk', 'Bring both sides to a table', 'We pay for the coffee, and for part of the deal.', ['terms', 0.6, 'spread'], { pay: 0.0002 }),
        o('law', 'Declare it unlawful', 'The owners cheer.', 'spread', { unrest: 2 }),
        o('wait', 'It is not our quarrel', 'Sooner or later they will be hungry.', 'spread', { growth: [-0.002, 1] })] },
      terms: { title: 'Four in the morning', body: 'They have talked for nineteen hours. One of them has thrown a chair.', from: 'interior', quiet: 'leave', options: [
        o('stay', 'Stay at the table', 'Somebody has to order the sandwiches.', 'deal', { support: 1 }),
        o('leave', 'Leave them to it', 'They are grown up.', ['deal', 0.5, 'spread'])] },
      spread: { title: 'Trains, ports, and now the schools', body: 'It is a general strike in all but name. Every day costs a day\'s work.', from: 'finance', quiet: 'sit', options: [
        o('raise', 'Raise the lowest wage', 'It helps those who have least. The firms groan.', 'deal', { support: 2, growth: [-0.002, 2] }),
        o('army', 'Soldiers drive the trains', 'Things move again. So do the crowds.', 'clash', { unrest: 2, support: -1 }),
        o('sit', 'Sit it out', 'Somebody will blink.', ['deal', 0.4, 'clash'], { growth: [-0.005, 1] })] },
      clash: { title: 'Stones at the depot', body: 'One man is dead. Each side says the other threw first.', from: 'interior', quiet: 'order', options: [
        o('mourn', 'Go to the funeral', 'The owners will not like it.', 'deal', { support: 2, unrest: -1 }),
        o('order', 'Restore order', 'Arrest whoever is nearest.', 'winter', { unrest: 2, fame: -2 })] },
      deal: { title: 'A paper with two signatures missing', body: 'More pay now, or a share of the profits later. The unions would take either.', from: 'finance', quiet: 'wait', options: [
        o('share', 'A share of the profits', 'New here, and it may last.', 'end:good', { growth: [0.002, 3] }),
        o('pay', 'More pay now', 'Everybody understands it.', 'end:mixed', { pay: 0.0008, unrest: -2 }),
        o('wait', 'Sign nothing', 'It costs nothing. They go back to work, and they remember.', 'end:bad', { unrest: 1 })] },
      winter: { title: 'Fires in oil drums', body: 'They stand at the gates day and night. Other towns send them soup.', from: 'interior', quiet: 'break', options: [
        o('yield', 'Give them what they asked', 'It would have been cheaper in the first week.', 'end:mixed', { pay: 0.0012, support: -1 }),
        o('break', 'Break the strike', 'They go back to work, and they do not look up.', 'end:bad', { unrest: 1 })] },
    },
    ends: {
      good: { tone: 'good', title: 'The bargain of {place}', says: 'Other countries send people to see how it is done.', fx: { support: 3, fame: 2 } },
      mixed: { tone: 'mixed', title: 'Back to work', says: 'The gates are open. The banners were kept.', fx: { support: 1 } },
      bad: { tone: 'bad', title: 'The broken strike', says: 'The unions have a new song, and we are in it.', fx: { support: -4, unrest: 2 } },
    },
  },
  sickness: {
    label: 'The fever', icon: 'sickness', first: 'first',
    steps: {
      first: { title: 'Forty people with the same fever', body: 'All of them in {place}, all in one week. The doctors have no name for it.', from: 'interior', quiet: 'quiet', options: [
        o('close', 'Close the town', 'Hard on forty thousand, to spare the rest.', ['small', 0.65, 'wave'], { unrest: 1.5, growth: [-0.001, 1] }),
        o('tell', 'Tell everybody', 'Some will panic. All will wash their hands.', 'wave', { support: 1, unrest: 0.5 }),
        o('quiet', 'Keep it quiet', 'It may be nothing.', 'late', {})] },
      small: { title: 'It did not get out', body: 'Three hundred sick, no more this week. The town has been shut for a month.', from: 'interior', quiet: 'open', options: [
        o('test', 'Keep testing', 'Dull work that nobody will thank us for.', 'after', { pay: 0.0003 }),
        o('open', 'Open the gates', 'They have earned it.', ['after', 0.7, 'wave'], { unrest: -1 })] },
      late: { title: 'A doctor has talked', body: 'It has been five weeks, and it is in six cities. She says she was told to be silent.', from: 'foreign', quiet: 'deny', options: [
        o('sorry', 'Admit it', 'It hurts today.', 'wave', { support: -2, fame: 1 }),
        o('deny', 'Call it a rumour', 'The wards are full of rumours.', 'wards', { unrest: 2, support: -2, fame: -2 })] },
      wave: { title: 'The hospitals are filling', body: 'Beds in {capital} will run out within the month.', from: 'interior', quiet: 'course', options: [
        o('home', 'Everybody stays at home', 'The streets are empty, and so are the tills.', 'vaccine', { growth: [-0.006, 1], unrest: 1 }),
        o('halls', 'Beds in every sports hall', 'Dear, and life goes on.', ['vaccine', 0.6, 'wards'], { pay: 0.0012 }),
        o('course', 'Let it run its course', 'It costs nothing. People die who need not have.', 'wards', { support: -2, unrest: 1 })] },
      wards: { title: 'Beds in the corridors', body: 'Nurses sleep in their cars. They ask us for one honest sentence.', from: 'interior', quiet: 'later', options: [
        o('pay', 'Pay them double', 'And say why.', 'vaccine', { pay: 0.0008, support: 1.5 }),
        o('later', 'Thank them on television', 'They turn it off.', 'end:bad', { support: -2 })] },
      vaccine: { title: 'There is a vaccine', body: 'Enough for one in three by spring. Who comes first?', from: 'foreign', quiet: 'old', options: [
        o('old', 'The old and the nurses', 'It saves the most lives.', 'after', { support: 1 }),
        o('work', 'Those who keep things running', 'The economy breathes again.', 'after', { growth: [0.003, 1], unrest: 1 }),
        o('buy', 'Buy enough for all', 'At any price.', 'after', { pay: 0.001, support: 2 })] },
      after: { title: 'The last mask', body: 'It is over. The next fever is somewhere, waiting.', from: 'finance', quiet: 'cut', options: [
        o('keep', 'Keep the wards open', 'Empty beds cost money. So do full ones.', 'end:good', { pay: 0.0006 }),
        o('cut', 'Back to how it was', 'Nobody wants to think of it.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The fever that was beaten', says: 'Doctors from abroad come here to learn.', fx: { support: 3, fame: 3 } },
      mixed: { tone: 'mixed', title: 'The fever went away', says: 'There is a small stone for the dead in {place}.', fx: { support: 0.5 } },
      bad: { tone: 'bad', title: 'The winter of the corridors', says: 'One nurse\'s letter is read in schools. It is about us.', fx: { support: -4.5, fame: -2 } },
    },
  },
  refugees: {
    label: 'People at the border', icon: 'refugees', first: 'bridge',
    steps: {
      bridge: { title: 'Forty thousand on the bridge', body: 'They come from {other}, with what they could carry. More are behind them.', from: 'interior', quiet: 'count', options: [
        o('open', 'Let them in', 'It is what we would want for ourselves.', 'camp', { pay: 0.0004, fame: 2, unrest: 1 }),
        o('count', 'Let in the children and the sick', 'The rest wait on the bridge.', 'fence', { fame: 0.5 }),
        o('shut', 'Shut the bridge', 'It is somebody else\'s war.', 'fence', { fame: -2, support: 1 })] },
      fence: { title: 'Snow on the bridge', body: 'Eleven people froze last night. The cameras are there, and so are the smugglers.', from: 'foreign', quiet: 'wire', options: [
        o('buses', 'Send buses', 'Late, but in time for most.', 'camp', { pay: 0.0004, support: -0.5 }),
        o('wire', 'Leave the wire up', 'They find another way.', 'smugglers', { fame: -2 })] },
      camp: { title: 'A second town grows', body: 'It has streets, a school and a barber. {place} is not sure what to think of it.', from: 'interior', quiet: 'camp', options: [
        o('work', 'Let them work', 'They pay for themselves, and somebody shouts about wages.', ['neighbours', 0.7, 'fire'], { growth: [0.002, 2], unrest: 1 }),
        o('camp', 'Keep them in the camp', 'Quiet, for as long as it lasts.', 'fire'),
        o('spread', 'Spread them over the country', 'A few in every town.', 'neighbours', { pay: 0.0006, unrest: 0.5 })] },
      smugglers: { title: 'A lorry by the road', body: 'Thirty people inside, and nobody opened it in time.', from: 'intel', quiet: 'hunt', options: [
        o('hunt', 'Leave it to the police', 'They catch some. The way stays open.', 'home'),
        o('legal', 'Open a lawful way', 'Fewer lorries, more papers.', 'neighbours', { support: -1, fame: 2 })] },
      fire: { title: 'The camp burned', body: 'Somebody lit it. Half the town came to help, the other half to watch.', from: 'interior', quiet: 'quiet', options: [
        o('justice', 'Find who did it', 'Whoever it was.', 'neighbours', { support: 1, unrest: 1 }),
        o('quiet', 'Call it an accident', 'It is quicker.', 'home', { support: -2, fame: -2 })] },
      neighbours: { title: 'A football team', body: 'Half of the {place} eleven came over the bridge. They are top of the table.', from: 'foreign', quiet: 'guest', options: [
        o('stay', 'Let them become citizens', 'They have been here for a while.', 'end:good', { support: -0.5, growth: [0.002, 4] }),
        o('guest', 'They remain guests', 'Nobody has to decide anything.', 'end:mixed')] },
      home: { title: 'It is quiet in {other}', body: 'Their government says they may come home. Not all of them believe it.', from: 'foreign', quiet: 'push', options: [
        o('choose', 'Let them choose', 'Some go, some stay.', 'end:mixed', { fame: 1 }),
        o('push', 'Send them back', 'The buses leave at night.', 'end:bad', { fame: -3, support: 1, other: 3 })] },
    },
    ends: {
      good: { tone: 'good', title: 'Those who came over the bridge', says: 'One of them runs the hospital in {place} now.', fx: { support: 2, fame: 4, other: 8 } },
      mixed: { tone: 'mixed', title: 'The bridge is open again', says: 'There is a market on it.', fx: { fame: 1 } },
      bad: { tone: 'bad', title: 'The winter bridge', says: 'Everybody abroad has seen that photograph.', fx: { support: -2, fame: -4, other: -8 } },
    },
  },
  scandal: {
    label: 'The missing money', icon: 'scandal', first: 'paper',
    steps: {
      paper: { title: 'A newspaper has the accounts', body: 'A road was paid for three times and never built. The minister\'s cousin has a new house.', from: 'spyChief', quiet: 'wait', options: [
        o('inquiry', 'Open an inquiry', 'With a judge who owes us nothing.', 'judge', { support: 1 }),
        o('call', 'Ring the owner of the paper', 'He has a favour to ask as well.', ['buried', 0.4, 'leak'], { pay: 0.0002 }),
        o('wait', 'Say nothing', 'It is a small paper.', 'leak', { support: -1.5 })] },
      buried: { title: 'The story does not appear', body: 'The owner would like the harbour contract now.', from: 'finance', quiet: 'refuse', options: [
        o('give', 'Give it to him', 'He will ask again.', 'web', { growth: [-0.002, 2] }),
        o('refuse', 'Refuse', 'Then he prints it, with your call in it.', 'web', { support: -2 })] },
      leak: { title: 'Now all of them have it', body: 'Six papers, one front page. Somebody in the ministry is talking.', from: 'interior', quiet: 'shield', options: [
        o('sack', 'Dismiss the minister', 'Today, before lunch.', 'judge', { sack: 'finance', support: 1 }),
        o('shield', 'Stand by the minister', 'Loyalty is worth something.', 'web', { support: -2 }),
        o('hunt', 'Find who talked', 'Then the next one will not dare.', 'web', { unrest: 1, fame: -1 })] },
      web: { title: 'It goes higher', body: 'The cousin has talked. There is a list, and the list has our friends on it.', from: 'spyChief', quiet: 'burn', options: [
        o('hand', 'Hand over the list', 'All of it.', 'judge', { support: 1, unrest: 1 }),
        o('burn', 'Lose the list', 'Papers get lost.', 'street', { support: -2 })] },
      judge: { title: 'The judge asks for everything', body: 'Bank accounts, letters, and an hour with you.', from: 'interior', quiet: 'some', options: [
        o('all', 'Give everything', 'Then nobody can say we hid it.', 'law', { support: 2 }),
        o('some', 'Give most of it', 'She will notice.', ['law', 0.4, 'street'])] },
      street: { title: 'Brooms in the square', body: 'A hundred thousand people have come with brooms. It is a good picture.', from: 'interior', quiet: 'lights', options: [
        o('early', 'Offer a clean start', 'New faces in half the ministries.', 'law', { unrest: -2, sack: 'interior' }),
        o('lights', 'Put out the lights', 'The square is dark. The telephones are not.', 'end:bad', { unrest: 2, fame: -2 })] },
      law: { title: 'A law with teeth', body: 'Every contract in the open, every gift written down. Our own people hate it.', from: 'finance', quiet: 'soft', options: [
        o('pass', 'Pass it as it is', 'It will hurt friends.', 'end:good', { support: -0.5, growth: [0.002, 3] }),
        o('soft', 'Soften it a little', 'It will hurt nobody.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The clean-hands law', says: 'Students learn the date.', fx: { support: 4, fame: 2 } },
      mixed: { tone: 'mixed', title: 'The minister\'s cousin', says: 'It is a joke now, told at weddings.', fx: { support: -0.5 } },
      bad: { tone: 'bad', title: 'The year of the brooms', says: 'There is still a broom on many a balcony.', fx: { support: -5 } },
    },
  },
  plot: {
    label: 'The officers', icon: 'coup', first: 'dinner',
    steps: {
      dinner: { title: 'A dinner with nine generals', body: 'They met at a farm near {place}. Their drivers were sent away.', from: 'spyChief', quiet: 'listen', options: [
        o('invite', 'Invite them to dinner here', 'And let them talk.', 'wants', { support: 0.5 }),
        o('arrest', 'Arrest them tonight', 'If we are right, it is over. If not, it begins.', ['trial', 0.55, 'tanks'], { unrest: 1 }),
        o('listen', 'Put an ear in the wall', 'We will know more, and later.', 'plan')] },
      wants: { title: 'What the army wants', body: 'New boots, back pay, and somebody who listens. One of them wants more than that.', from: 'defence', quiet: 'none', options: [
        o('pay', 'Pay what is owed', 'Eight of nine are content.', 'ninth', { pay: 0.0008 }),
        o('part', 'Pay some of it', 'Six of nine are content.', 'plan', { pay: 0.0003 }),
        o('none', 'Pay nothing', 'None of the nine is content.', 'plan', { unrest: 1 })] },
      plan: { title: 'A map with the radio station on it', body: 'It has a date as well. It is soon.', from: 'intel', quiet: 'move', options: [
        o('move', 'Move first', 'Loyal troops, before dawn.', ['trial', 0.7, 'tanks']),
        o('press', 'Print the map', 'A plan everybody knows is no plan.', 'ninth', { support: 1, fame: -1 })] },
      tanks: { title: 'Tanks at the bridge', body: 'They have stopped at a red light. Nobody has fired yet.', from: 'defence', quiet: 'fire', options: [
        o('walk', 'Walk out to them', 'With the cameras running.', ['trial', 0.65, 'long'], { support: 3 }),
        o('call', 'Call the people out', 'They stand between the tanks and us.', 'trial', { unrest: 2, support: 1 }),
        o('fire', 'Order the guard to fire', 'They are our soldiers, too.', 'long', { unrest: 3, support: -2 })] },
      ninth: { title: 'The ninth general', body: 'The others tell us everything. He is alone now, and he knows it.', from: 'spyChief', quiet: 'retire', options: [
        o('retire', 'Give him a pension', 'Far from here.', 'trust'),
        o('charge', 'Put him on trial', 'In the open.', 'trial', { unrest: 0.5 })] },
      trial: { title: 'In the dock', body: 'He says he did it for the country. A part of the room believes him.', from: 'interior', quiet: 'long', options: [
        o('fair', 'A fair trial', 'With all it brings to light.', 'trust', { fame: 1.5, support: 1 }),
        o('long', 'Lock them all up', 'Two hundred officers, no trial.', 'long', { fame: -2, unrest: 1 })] },
      long: { title: 'Lists', body: 'The service has six hundred more names. It always has more names.', from: 'spyChief', quiet: 'go', options: [
        o('stop', 'Stop here', 'It has been enough.', 'end:mixed', { unrest: -1 }),
        o('go', 'Go through the list', 'We sleep better. Nobody else does.', 'end:bad', { unrest: 2, fame: -2 })] },
      trust: { title: 'Who commands the army?', body: 'A new law could put it under parliament and people, for good.', from: 'defence', quiet: 'leave', options: [
        o('law', 'Pass it', 'The next general will read it.', 'end:good', { support: 1 }),
        o('leave', 'Leave it as it is', 'They have learned their lesson.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The army went back to barracks', says: 'It has stayed there.', fx: { support: 3, unrest: -2, fame: 1 } },
      mixed: { tone: 'mixed', title: 'The night of the generals', says: 'Nobody says how near it was.', fx: { support: 1 } },
      bad: { tone: 'bad', title: 'The lists', says: 'In every town there is a family that waits.', fx: { support: -4, fame: -2 } },
    },
  },
  hunger: {
    label: 'Hunger next door', icon: 'hunger', first: 'letter',
    steps: {
      letter: { title: 'A letter from {other}', body: 'Their harvest has failed. They ask for grain, and it was not easy for them to ask.', from: 'foreign', quiet: 'some', options: [
        o('ships', 'Send all we can spare', 'The first ships sail this week.', 'port', { stock: ['FOOD', -2], fame: 2, other: 8 }),
        o('some', 'Send a little', 'Enough for a photograph.', 'road', { stock: ['FOOD', -0.5], other: 2 }),
        o('price', 'Offer it for sale', 'At a good price. Ours.', 'road', { pay: -0.0003, other: -5, fame: -1 })] },
      port: { title: 'Sacks on the wrong market', body: 'Our grain is for sale in their capital. Somebody is getting rich.', from: 'intel', quiet: 'on', options: [
        o('own', 'Hand it out ourselves', 'Our people, our lorries, our risk.', 'road', { pay: 0.0004, fame: 1 }),
        o('stop', 'Stop the ships', 'Until they find the thief.', 'grave', { other: -6, support: 0.5 }),
        o('on', 'Look away', 'Half of it arrives. Half is a lot.', 'thanks', { fame: -0.5 })] },
      road: { title: 'The road to the hills', body: 'The worst of it is where no lorry goes. There are bandits, and a bridge is down.', from: 'defence', quiet: 'stop', options: [
        o('air', 'Drop it from the air', 'It is mad, and it works.', 'thanks', { pay: 0.0006, stock: ['OIL', -0.5], fame: 2 }),
        o('escort', 'Send soldiers with the lorries', 'They may have to shoot.', ['thanks', 0.65, 'shots'], { pay: 0.0003 }),
        o('stop', 'Leave it at the bridge', 'Somebody will fetch it.', 'grave')] },
      shots: { title: 'Shots at the ford', body: 'Three of our drivers are dead. At home they ask what we are doing there.', from: 'defence', quiet: 'home', options: [
        o('stay', 'Stay', 'They died for something.', 'thanks', { support: -1, fame: 2 }),
        o('home', 'Bring them home', 'Nobody can blame us.', 'grave', { support: 0.5, fame: -1 })] },
      grave: { title: 'It is quiet in the hills', body: 'The reports have stopped. The reporters have not.', from: 'foreign', quiet: 'wait', options: [
        o('late', 'Send everything now', 'Too late for many. Not for all.', 'thanks', { stock: ['FOOD', -1.5], pay: 0.0004 }),
        o('wait', 'It is not our country', 'True.', 'end:bad', { fame: -2 })] },
      thanks: { title: 'Rain in {other}', body: 'The fields are green. They would like to sign something with us.', from: 'foreign', quiet: 'nothing', options: [
        o('treaty', 'Sign as equals', 'Grain one way, ore the other.', 'end:good', { growth: [0.001, 3] }),
        o('bill', 'Send them the bill', 'A little at a time.', 'end:mixed', { pay: -0.0005, other: -6 }),
        o('nothing', 'Ask for nothing', 'It was grain, not a loan.', 'end:good', { fame: 1 })] },
    },
    ends: {
      good: { tone: 'good', title: 'The grain ships', says: 'There is a street with our name in the capital of {other}.', fx: { fame: 4, support: 1, other: 15 } },
      mixed: { tone: 'mixed', title: 'The bill for the grain', says: 'They are paying it back, politely.', fx: { fame: 0.5 } },
      bad: { tone: 'bad', title: 'The silence in the hills', says: '{other} remembers who asked, and who did not answer.', fx: { fame: -4, support: -1.5, other: -15 } },
    },
  },
  blackout: {
    label: 'The dark winter', icon: 'blackout', first: 'cable',
    steps: {
      cable: { title: 'The lights go out in {place}', body: 'An old line burned through. The engineers say the rest is just as old.', from: 'finance', quiet: 'patch', options: [
        o('mend', 'Renew the lines', 'All of them, starting tomorrow.', 'cold', { pay: 0.001 }),
        o('patch', 'Patch it', 'Wire and hope.', ['cold', 0.35, 'dark'])] },
      dark: { title: 'Dark from coast to hills', body: 'Lifts have stopped between floors. The hospitals run on diesel.', from: 'interior', quiet: 'hours', options: [
        o('hours', 'Power by the hour', 'Four hours for each quarter.', 'cold', { unrest: 2, growth: [-0.003, 1] }),
        o('fuel', 'Give the plants our fuel', 'The forces will drive less.', 'cold', { stock: ['POWER', -2], unrest: 0.5 }),
        o('homes', 'Homes first, factories later', 'The kettles boil, the furnaces go cold.', 'idle', { growth: [-0.005, 1], support: 1 })] },
      idle: { title: 'The furnaces are cold', body: 'Relighting them takes weeks. The owners send us their losses.', from: 'finance', quiet: 'no', options: [
        o('pay', 'Pay for the idle weeks', 'So that nobody is dismissed.', 'cold', { pay: 0.0007 }),
        o('no', 'They will manage', 'Some of them.', 'fires', { unrest: 1.5 })] },
      cold: { title: 'The coldest week in fifty years', body: 'Everybody turns the heating up at the same minute.', from: 'interior', quiet: 'ask', options: [
        o('ask', 'Ask people to save', 'One jumper more, one lamp less.', ['spring', 0.55, 'fires'], { support: 0.5 }),
        o('buy', 'Buy power abroad', 'They know we have no choice.', 'spring', { pay: 0.0008 }),
        o('cut', 'Cut off whoever does not pay', 'The bills are met. The rooms are cold.', 'fires', { support: -2 })] },
      fires: { title: 'Fires in stairwells', body: 'People burn what they have. A house in {capital} went up last night.', from: 'interior', quiet: 'wait', options: [
        o('halls', 'Open warm halls', 'Soup, blankets, and a stove.', 'spring', { pay: 0.0004, support: 1.5 }),
        o('wait', 'It will be March soon', 'In seven weeks.', 'end:bad', { unrest: 2 })] },
      spring: { title: 'What do we build now?', body: 'The snow is gone. The plans are on the table.', from: 'finance', quiet: 'old', options: [
        o('new', 'Sun, wind and new lines', 'Dear now, cheap for thirty years.', 'end:good', { pay: 0.001, growth: [0.003, 4] }),
        o('coal', 'Two more of the old plants', 'Quick and dirty.', 'end:mixed', { pay: 0.0004, stock: ['POWER', 2] }),
        o('old', 'Nothing', 'It was a rare winter.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The lights stay on', says: 'Children do not know what a candle is for.', fx: { support: 3 } },
      mixed: { tone: 'mixed', title: 'The dark winter', says: 'Everybody kept a candle.', fx: { support: 0.5 } },
      bad: { tone: 'bad', title: 'The winter of the stairwells', says: 'They call it by our name.', fx: { support: -4.5 } },
    },
  },
  hacking: {
    label: 'The silent attack', icon: 'hacking', first: 'screens',
    steps: {
      screens: { title: 'Every screen shows the same sentence', body: 'The banks are down, and the airport. The sentence is not polite.', from: 'intel', quiet: 'unplug', options: [
        o('mend', 'First get things running', 'Whoever it was can wait.', 'trail', { pay: 0.0005 }),
        o('ransom', 'Pay what they ask', 'It is quick. They will know we pay.', ['trail', 0.5, 'again'], { pay: 0.0004 }),
        o('unplug', 'Wait until it passes', 'A country without screens for a week.', 'trail', { growth: [-0.002, 1], unrest: 1 })] },
      again: { title: 'They want more', body: 'Of course they do.', from: 'intel', quiet: 'no', options: [
        o('no', 'Not a penny', 'A dark week follows.', 'trail', { growth: [-0.003, 1], support: 1 }),
        o('trap', 'Pay with marked money', 'And watch where it goes.', 'proof', { pay: 0.0003 })] },
      trail: { title: 'A trail to {other}', body: 'It is a good trail. Perhaps too good.', from: 'spyChief', quiet: 'check', options: [
        o('accuse', 'Accuse them', 'In front of everybody.', ['proof', 0.55, 'wrong'], { support: 1, other: -10 }),
        o('check', 'Check it twice', 'It takes time. They laugh meanwhile.', 'proof', { support: -0.5 }),
        o('drop', 'Let it lie', 'Better locks, no quarrel.', 'locks', { support: -1.5 })] },
      wrong: { title: 'It was not them', body: 'Two students in a cellar, one of them ours. {other} is waiting for a word.', from: 'foreign', quiet: 'stand', options: [
        o('sorry', 'Say sorry', 'It takes a big country to do that.', 'locks', { fame: 1, support: -1, other: 9 }),
        o('stand', 'Stand by it', 'It could have been them.', 'end:bad', { fame: -3, other: -8 })] },
      proof: { title: 'We know the room, and the chair', body: 'A grey house in {other}. We could switch off its street.', from: 'spyChief', quiet: 'show', options: [
        o('strike', 'Strike back in silence', 'Their lights go out for a night. They know why.', ['locks', 0.6, 'spiral'], { support: 1, other: -8 }),
        o('show', 'Show the proof to the world', 'With the photograph of the chair.', 'locks', { fame: 2, other: -5 })] },
      spiral: { title: 'And back again', body: 'Now it is our waterworks. Neither of us has said a word in public.', from: 'intel', quiet: 'more', options: [
        o('call', 'Pick up the telephone', 'They were waiting for it.', 'locks', { other: 8 }),
        o('more', 'Hit harder', 'Somebody has to be last.', 'end:bad', { other: -12, unrest: 2, growth: [-0.003, 1] })] },
      locks: { title: 'Better locks', body: 'A thousand young people could do this for us instead of for them.', from: 'finance', quiet: 'later', options: [
        o('school', 'Found a school for it', 'They choose the name themselves.', 'end:good', { pay: 0.0005, growth: [0.002, 3] }),
        o('later', 'New passwords', 'Everybody writes them on a note.', 'end:mixed')] },
    },
    ends: {
      good: { tone: 'good', title: 'The shield makers', says: 'Other countries ask us to look at their locks.', fx: { support: 2, fame: 2 } },
      mixed: { tone: 'mixed', title: 'The week without screens', says: 'Some say it was rather nice.', fx: {} },
      bad: { tone: 'bad', title: 'The quarrel nobody could see', says: 'It still costs us, a little every night.', fx: { support: -2.5, growth: [-0.003, 2] } },
    },
  },
  bank: {
    label: 'The run on the banks', icon: 'crash', first: 'line',
    steps: {
      line: { title: 'A line in front of one bank', body: 'It is only one bank, and only one line. By noon there are three.', from: 'finance', quiet: 'calm', options: [
        o('swear', 'Guarantee every account', 'If they believe us, it costs nothing.', ['calm', 0.6, 'run'], { support: 1 }),
        o('close', 'Close the banks for a week', 'Nobody can run to a shut door.', 'run', { unrest: 2, growth: [-0.003, 1] }),
        o('calm', 'Tell them to go home', 'They look at each other.', 'run', { support: -1 })] },
      calm: { title: 'The line is gone', body: 'It worked. The books of that bank are still what they are.', from: 'finance', quiet: 'leave', options: [
        o('open', 'Open the books', 'All banks, all pages.', 'rules', { growth: [-0.001, 1] }),
        o('leave', 'Leave it at that', 'Why wake them?', ['rules', 0.5, 'fall'])] },
      run: { title: 'Everybody wants their money', body: 'The machines are empty in {capital}. The biggest bank has until Friday.', from: 'finance', quiet: 'fall', options: [
        o('save', 'Save the bank', 'With everybody\'s money.', 'bonus', { pay: 0.003 }),
        o('savers', 'Save the savers, not the bank', 'The owners lose it all.', 'fall', { pay: 0.0015, support: 1.5 }),
        o('fall', 'Let it fall', 'It had it coming. So had nobody else.', 'fall', { growth: [-0.01, 1], unrest: 2 })] },
      bonus: { title: 'They have paid themselves a bonus', body: 'From our money, in the same week.', from: 'interior', quiet: 'law', options: [
        o('take', 'Take it back', 'By a law made for eleven people.', 'rules', { support: 3 }),
        o('law', 'It is their contract', 'It is. That is what the crowd shouts.', 'fall', { support: -3, unrest: 1 })] },
      fall: { title: 'Shutters down', body: 'Small firms cannot pay wages. The shop on the corner has gone.', from: 'finance', quiet: 'save', options: [
        o('works', 'Public works for everybody', 'Roads and schools, and a wage on Friday.', 'rules', { pay: 0.002, growth: [0.003, 2], unrest: -1 }),
        o('save', 'Tighten our belt', 'The books come first.', 'bitter', { growth: [-0.004, 1], unrest: 1.5 }),
        o('loan', 'Borrow abroad, with conditions', 'Money now, and somebody else\'s rules.', 'bitter', { pay: -0.002, fame: -2 })] },
      bitter: { title: 'Two winters with less', body: 'A good teacher drives a taxi now. She tells everybody who gets in.', from: 'interior', quiet: 'on', options: [
        o('turn', 'Change course', 'And say it was wrong.', 'rules', { support: 1, pay: 0.0006 }),
        o('on', 'Hold the course', 'It works on paper.', 'end:bad', { unrest: 1 })] },
      rules: { title: 'Rules for the next time', body: 'Banks that save up for bad days, and earn less on good ones.', from: 'finance', quiet: 'light', options: [
        o('hard', 'Hard rules', 'They threaten to move. They do not.', 'end:good', { growth: [0.002, 4] }),
        o('light', 'Light rules', 'They wrote them for us.', 'end:mixed', { growth: [0.003, 1] })] },
    },
    ends: {
      good: { tone: 'good', title: 'The banks that held', says: 'When it came back elsewhere, it passed us by.', fx: { support: 3, fame: 1 } },
      mixed: { tone: 'mixed', title: 'The week of the empty machines', says: 'Many keep a little under the mattress.', fx: {} },
      bad: { tone: 'bad', title: 'The lost years', says: 'A whole class of school leavers never found its feet.', fx: { support: -4, growth: [-0.004, 2] } },
    },
  },
  leak: {
    label: 'The cloud', icon: 'leak', first: 'siren',
    steps: {
      siren: { title: 'A siren at the works in {place}', body: 'A yellow cloud is over the river. The wind is from the west.', from: 'interior', quiet: 'ask', options: [
        o('out', 'Clear the town', 'Now, and in what they stand in.', 'empty', { pay: 0.0004, unrest: 0.5 }),
        o('ask', 'Ask the works', 'They say there is no danger.', 'lie'),
        o('indoors', 'Everybody indoors', 'Windows shut, radio on.', ['empty', 0.5, 'lie'], { unrest: 0.5 })] },
      lie: { title: 'There was a danger', body: 'Two hundred in hospital. The works knew it on the first evening.', from: 'intel', quiet: 'fine', options: [
        o('arrest', 'Arrest the managers', 'The owners know people. So do we.', 'owner', { support: 1.5 }),
        o('fine', 'Fine the works', 'It is less than a day\'s profit.', 'mothers', { pay: -0.0001, support: -2 })] },
      empty: { title: 'An empty town', body: 'Washing on the lines, and nobody there. They ask what is in the ground.', from: 'interior', quiet: 'home', options: [
        o('dig', 'Dig it all out', 'A metre deep, over forty streets.', 'owner', { pay: 0.001, support: 1 }),
        o('home', 'Send them home', 'The tests are nearly good.', 'mothers', { support: -1.5 })] },
      mothers: { title: 'The mothers of {place}', body: 'They stand in front of the ministry every Thursday, each with a photograph.', from: 'foreign', quiet: 'past', options: [
        o('in', 'Ask them in', 'They have better files than we do.', 'owner', { support: 2 }),
        o('past', 'Use the other door', 'There is one.', 'end:bad', { support: -2 })] },
      owner: { title: 'The owner makes an offer', body: 'New filters, a new school, and silence. Or he takes the works abroad, and four thousand jobs with it.', from: 'finance', quiet: 'take', options: [
        o('state', 'Take over the works', 'Then it is our cloud, next time.', 'end:good', { pay: 0.0008, unrest: -1 }),
        o('take', 'Take the offer', 'The filters are real.', 'end:mixed', { support: -0.5 }),
        o('let', 'Let him go', 'The river will be clean.', 'end:good', { growth: [-0.002, 1] })] },
    },
    ends: {
      good: { tone: 'good', title: 'The clean river', says: 'Children swim below the old works.', fx: { support: 3, fame: 1 } },
      mixed: { tone: 'mixed', title: 'The new school in {place}', says: 'Nobody asks who paid for it.', fx: {} },
      bad: { tone: 'bad', title: 'The Thursday mothers', says: 'They still come, every week.', fx: { support: -4, fame: -1 } },
    },
  },
};
export const STORIES: Record<StoryId, Story> = { ...LONG, ...WAR_STORIES, ...HOME_STORIES };
export const STORY_IDS = Object.keys(STORIES) as StoryId[];
export const LONG_IDS = Object.keys(LONG) as LongId[];

export const STORY = {
  /** The first story comes this many turns after the first week, so by turn 5; after a beginning, this many turns until the next one; the same story not again for this long. At the normal pace. */
  first: 3, rest: [4, 7], again: 156, /** Stories that run side by side. */ live: 2, /** Points of anger in a place for a whole `here`. */ here: 14,
  /** Turns between an answer and the next question. */
  gap: [2, 5],
  /** Points of support for how it ended last time are remembered in the words of the next one. */
  keep: 24,
} as const;
