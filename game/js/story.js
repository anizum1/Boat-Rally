// Story, rivals and rewards. Twelve races in four chapters of three. Edit freely.
export const PLAYER = 'Remy';
// look: skin, hair colour, hair style, jacket, extra
export const CAST = {
  remy: { name: 'Remy', look: ['#c98d62', '#2a1b16', 'wave', '#0a8f8f', ''] },
  juno: { name: 'Juno', role: 'Mechanic', look: ['#7a4a30', '#141010', 'bun', '#f5b301', 'goggles'] },
  odile: { name: 'Odile', role: 'Your grandmother', look: ['#e2b592', '#e9e6e0', 'bob', '#0d3b66', 'scarf'] },
  vex: { name: 'Vex Calloway', role: 'Three-time champion', look: ['#efc7a6', '#d9d2c0', 'slick', '#16181b', 'shades'] },
  marrow: { name: 'Commodore Marrow', role: 'Race director', look: ['#d9a27c', '#8c8a86', 'cap', '#6d2466', 'beard'] },
};
// AI racers. skill 0-1, hull and livery. The first ones join from race one.
export const RIVALS = [
  { id: 'vex', name: 'Vex', skill: 0.97, hull: 'hydro', paint: '#16181b', accent: '#ee3d12', decal: 'flame', finish: 'pearl', wing: 'race', light: 'ember', number: 1 },
  { id: 'coco', name: 'Coco Reyes', skill: 0.8, hull: 'viper', paint: '#f5b301', accent: '#0d3b66', decal: 'wave', finish: 'gloss', wing: 'none', light: 'none', number: 22 },
  { id: 'bram', name: 'Bram', skill: 0.74, hull: 'skiff', paint: '#48702c', accent: '#f1eadb', decal: 'stripe', finish: 'satin', wing: 'none', light: 'none', number: 64 },
  { id: 'ines', name: 'Inês Mar', skill: 0.86, hull: 'cat', paint: '#3aa0e0', accent: '#f1eadb', decal: 'split', finish: 'gloss', wing: 'low', light: 'ice', number: 10 },
  { id: 'tuck', name: 'Tuck', skill: 0.7, hull: 'skiff', paint: '#b0602c', accent: '#16181b', decal: 'camo', finish: 'satin', wing: 'none', light: 'none', number: 88 },
  { id: 'sora', name: 'Sora Ito', skill: 0.9, hull: 'cat', paint: '#f1eadb', accent: '#e8839b', decal: 'scale', finish: 'pearl', wing: 'race', light: 'violet', number: 3 },
  { id: 'dagny', name: 'Dagny', skill: 0.88, hull: 'viper', paint: '#0d3b66', accent: '#3aa0e0', decal: 'check', finish: 'metal', wing: 'low', light: 'ice', number: 71 },
  { id: 'otis', name: 'Otis Bell', skill: 0.83, hull: 'viper', paint: '#6d2466', accent: '#f5b301', decal: 'flame', finish: 'metal', wing: 'low', light: 'violet', number: 45 },
  { id: 'pike', name: 'Pike', skill: 0.92, hull: 'hydro', paint: '#b6d63a', accent: '#16181b', decal: 'check', finish: 'gloss', wing: 'twin', light: 'teal', number: 9 },
];
export const CHAPTERS = ['Rookie', 'Contender', 'Pro', 'Champion'];
// Race order. goal = finishing position needed to move on. purse = credits for first place.
export const CAMPAIGN = [
  { map: 'beach', goal: 4, purse: 1800, before: [['odile', 'She’s been under that tarp nine years. I won the Meridian in her once. Nobody writes that down any more.'], ['remy', 'Grandma, the hull is held together with varnish.'], ['odile', 'So was I. Twelve races, Remy. Start with the beach and don’t lift off in the corners.']], after: [['juno', 'You drove that antique like you meant it. I’m Juno. I fix boats. Yours needs me badly.']] },
  { map: 'colorado', goal: 4, purse: 2100, before: [['juno', 'The river moves under you here. Stay in the fast water and hop the rapids, don’t fight them.'], ['remy', 'And the rocks?'], ['juno', 'Miss those.']], after: [['marrow', 'Your grandmother’s boat, back in my regatta. How sentimental. I do hope it stays afloat.'], ['remy', 'He knew the boat before I said a word.']] },
  { map: 'alpine', goal: 3, purse: 2500, before: [['vex', 'Second Wind. I had a poster of that boat. Now it’s a slow thing I have to steer around.'], ['remy', 'Then steer around it.'], ['juno', 'Podium here and they have to let you into the Contender rounds. No pressure.']], after: [['vex', 'You cornered like Odile Marchetti. That’s not a compliment yet.']] },
  { map: 'city', goal: 4, purse: 2900, before: [['juno', 'Downtown at dusk. Tight walls, tall buildings, no runoff. Hold the drift, let the nitro fill, then go.'], ['odile', 'I found my old logbook. There’s a page torn out. The last race I ever ran.']], after: [['juno', 'That win paid for real parts. Also, someone went through my toolbox. Nothing stolen. Just looked at.']] },
  { map: 'amazon', goal: 4, purse: 3200, before: [['marrow', 'A word of advice. The river keeps what it takes. So does the committee.'], ['juno', 'Was that a threat or a brochure?']], after: [['odile', 'The torn page. It was the scrutineer’s report. They said my boat was illegal. It wasn’t. Marrow signed it.']] },
  { map: 'sakura', goal: 3, purse: 3700, before: [['remy', 'He took your title.'], ['odile', 'He took my name off a cup. You’re thinking of taking yours back angry. Look at that lake first. Then race.']], after: [['vex', 'I heard about the report. If my first title came out of the same drawer, I want to know.']] },
  { map: 'canyon', goal: 4, purse: 4200, before: [['juno', 'Stone on both sides and the current is quick. If you touch the wall, straighten, breathe, throttle.'], ['vex', 'I’ll be the one in front.']], after: [['juno', 'Vex slowed down at the finish to look at our hull number. I think we have a friend. A very smug friend.']] },
  { map: 'bayou', goal: 4, purse: 4700, before: [['odile', 'The old scrutineer retired out here. Lives past the second bridge, hates visitors, keeps everything.'], ['remy', 'So we win, then we knock.']], after: [['remy', 'He kept the original. Signed, stamped, legal. Second Wind won fair.'], ['odile', 'Forty years. Well. Now we know. Finish the season.']] },
  { map: 'ruins', goal: 3, purse: 5300, before: [['marrow', 'I’m told you have a document. Papers get wet so easily at sea.'], ['remy', 'We made copies.'], ['marrow', 'Then you’ll need to be standing on a podium for anyone to read them.']], after: [['vex', 'Champion rounds. You, me, and nowhere to hide. I want it clean.']] },
  { map: 'arctic', goal: 4, purse: 6000, before: [['juno', 'Water’s two degrees. The ice moves. The lights are pretty. Please don’t look at the lights.']], after: [['marrow', 'I could still have your entry reviewed.'], ['vex', 'Then review mine as well. I’ll wait.']] },
  { map: 'volcano', goal: 3, purse: 7000, before: [['juno', 'The race map says “minor activity”. The mountain is on fire, Remy.'], ['vex', 'Scared?'], ['remy', 'Warm.']], after: [['odile', 'One left. I never got to run the harbor final as champion. Do me a favour and don’t be careful.']] },
  { map: 'storm', goal: 1, purse: 12000, before: [['marrow', 'Gale force nine. I could call it off. Nobody would blame me.'], ['vex', 'Run it.'], ['remy', 'Run it.'], ['odile', 'Full throttle over the crests, love. She was built for this.']], after: [['vex', 'Good race. I mean it. Next year I’m taking that back.'], ['marrow', 'The committee has reviewed the old result. The cup will read Odile Marchetti.'], ['odile', 'And under it, Remy Marchetti. Now put the tarp away. We’re not finished with her.']] },
];
// Share of the purse by finishing place (1st to 10th). Everyone who finishes is paid.
export const SHARE = [1, 0.72, 0.55, 0.42, 0.34, 0.28, 0.24, 0.21, 0.18, 0.16];
export const BONUS = { coin: 25, lap: 150, air: 40, drift: 30, clean: 200, first: 1.5, maxStyle: 600 }; // first = multiplier the first time you clear a race
