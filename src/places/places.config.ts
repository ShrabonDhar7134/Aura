import type { ProfileId } from '../engine';
import type { Kind } from './tiles';

/**
 * Opinions about places. Like the weather weights, these are DESIGN ASSUMPTIONS until real people correct them.
 * Facts (names, positions, greenery, roads, shops) come from OpenStreetMap and are never written here.
 */
export type Spotkind = Kind | 'beach';
export type By = 'foot' | 'bike' | 'car';
export interface Kit { what: string; /** When it matters. Leave out for always. */ when?: 'hot' | 'sun' | 'wet' | 'dark' | 'air' | 'dry'; why: string; shops: Kind[] }
export interface Taste {
  /** The words before a list of places. */
  title: string;
  /** How much each kind of place suits this person, 0 to 1. */
  kinds: Partial<Record<Spotkind, number>>;
  by: By;
  /** Comfortable one-way distance in metres: from, to. */
  far: [number, number];
  green: number; quiet: number; water: number;
  /** What should be close to the place. */
  near: Kind[];
  /** Where to go when the air or weather is poor. */
  inside: Kind[];
  carry: Kit[];
  /** What to do there, in order. {place} is replaced. */
  there: string[];
  after: { text: string; shops: Kind[] }[];
}

export const TASTES: Record<ProfileId, Taste> = {
  runner: {
    title: 'Good places to run', by: 'foot', far: [400, 2600], green: 1, quiet: 0.9, water: 0.6,
    kinds: { park: 1, track: 1, beach: 0.95, stadium: 0.55, sports: 0.35, garden: 0.5 },
    near: ['water', 'toilets', 'grocery', 'pharmacy'], inside: ['sports'],
    carry: [
      { what: 'Water bottle', why: 'You lose water before you feel thirsty', shops: ['sportshop', 'grocery'] },
      { what: 'Cap', when: 'sun', why: 'Keeps the sun off your face', shops: ['sportshop'] },
      { what: 'Sunscreen', when: 'sun', why: 'The UV is 3 or more', shops: ['pharmacy'] },
      { what: 'Salted drink', when: 'hot', why: 'Sweat takes salt as well as water', shops: ['grocery', 'pharmacy'] },
      { what: 'Light or reflective band', when: 'dark', why: 'So drivers can see you', shops: ['sportshop'] },
      { what: 'Dry socks', when: 'wet', why: 'Wet feet blister', shops: ['sportshop'] },
    ],
    there: ['Walk for five minutes to warm up.', 'Run one easy lap of {place} and learn the ground.', 'Run at a pace where you can still talk.', 'Walk the last five minutes to cool down.'],
    after: [{ text: 'Drink water, then stretch your calves and hips', shops: ['water'] }, { text: 'Eat something within the hour', shops: ['cafe', 'food', 'bakery', 'market'] }],
  },
  asthma: {
    title: 'Calm places away from traffic', by: 'foot', far: [150, 1500], green: 1, quiet: 1.4, water: 0.4,
    kinds: { park: 1, garden: 0.9, beach: 0.7, library: 0.45, museum: 0.45 },
    near: ['pharmacy', 'hospital', 'toilets', 'shelter'], inside: ['library', 'museum', 'gallery', 'cinema'],
    carry: [
      { what: 'Your reliever inhaler', why: 'Carry it as your own doctor advised', shops: ['pharmacy'] },
      { what: 'Well-fitting mask', when: 'air', why: 'N95 or FFP2 types filter fine dust', shops: ['pharmacy'] },
      { what: 'Water', why: 'Small sips, often', shops: ['grocery'] },
      { what: 'Umbrella', when: 'wet', why: 'So a shower does not hurry you', shops: ['grocery'] },
    ],
    there: ['Take the way with the least traffic.', 'Walk slowly for ten minutes and notice your breathing.', 'Find a bench on the side of {place} away from the road.', 'If your chest feels tight, stop and follow your own plan.'],
    after: [{ text: 'Note how you felt in your journal, so patterns show', shops: [] }, { text: 'Have a warm drink somewhere indoors', shops: ['cafe'] }],
  },
  parent: {
    title: 'Good places to play', by: 'foot', far: [100, 1500], green: 0.7, quiet: 1.1, water: 0.2,
    kinds: { playground: 1, park: 0.9, zoo: 0.85, beach: 0.6, garden: 0.5, museum: 0.45, library: 0.4 },
    near: ['toilets', 'water', 'ice', 'pharmacy'], inside: ['museum', 'library', 'cinema'],
    carry: [
      { what: 'Water for everyone', why: 'Children forget to drink', shops: ['grocery'] },
      { what: 'Sun hats and sunscreen', when: 'sun', why: 'Young skin burns quickly', shops: ['pharmacy'] },
      { what: 'Snack and wipes', why: 'For sticky hands', shops: ['grocery', 'bakery'] },
      { what: 'Spare clothes', when: 'wet', why: 'Puddles will win', shops: [] },
      { what: 'Small torch', when: 'dark', why: 'For the way home', shops: ['hardware', 'grocery'] },
    ],
    there: ['Touch the slide and swings first. Metal can burn in the sun.', 'Agree on a meeting point as soon as you arrive.', 'Play for twenty minutes, then have a drink in the shade.', 'Give a five minute warning before you leave {place}.'],
    after: [{ text: 'Wash hands', shops: ['toilets', 'water'] }, { text: 'Choose one treat together', shops: ['ice', 'bakery', 'cafe'] }],
  },
  commuter: {
    title: 'Stations and stops near you', by: 'foot', far: [50, 1600], green: 0, quiet: 0, water: 0,
    kinds: { rail: 1, bus: 0.45 },
    near: ['shelter', 'cafe', 'food', 'toilets'], inside: ['cafe', 'library'],
    carry: [
      { what: 'Umbrella', when: 'wet', why: 'For the walk at both ends', shops: ['grocery'] },
      { what: 'Water', when: 'hot', why: 'Platforms hold heat', shops: ['grocery'] },
      { what: 'Mask', when: 'air', why: 'Roadside air is often worse than the city average', shops: ['pharmacy'] },
      { what: 'Ticket or travel card', why: 'Ready before the queue', shops: [] },
    ],
    there: ['Leave the main road where a side street runs the same way.', 'Check the board as soon as you reach {place}.', 'Stand towards the end of the platform. It is often emptier.'],
    after: [{ text: 'Pick up breakfast or something for home', shops: ['bakery', 'cafe', 'market', 'grocery'] }],
  },
  rider: {
    title: 'Worth the ride', by: 'car', far: [1200, 5000], green: 0.3, quiet: 0, water: 0.7,
    kinds: { viewpoint: 1, beach: 1, castle: 0.9, monument: 0.7, park: 0.55, museum: 0.4 },
    near: ['fuel', 'cafe', 'food', 'bikeshop'], inside: ['cafe', 'museum'],
    carry: [
      { what: 'Helmet and closed shoes', why: 'Every ride, however short', shops: ['bikeshop'] },
      { what: 'Rain jacket', when: 'wet', why: 'Wind makes wet clothes cold', shops: ['bikeshop', 'sportshop'] },
      { what: 'Clear visor', when: 'dark', why: 'Tinted ones hide potholes at night', shops: ['bikeshop'] },
      { what: 'Water', when: 'hot', why: 'Heat slows your reactions', shops: ['grocery', 'fuel'] },
      { what: 'Mask or scarf', when: 'air', why: 'You ride in the exhaust of others', shops: ['pharmacy'] },
    ],
    there: ['Check tyres, brakes and lights before you start.', 'Brake early for the first few minutes, more so on a wet road.', 'Park in the shade near {place}. A hot seat burns.', 'Rest for ten minutes before the way back.'],
    after: [{ text: 'Fill up or check your tyre pressure', shops: ['fuel', 'bikeshop'] }, { text: 'Stop for tea', shops: ['cafe', 'food'] }],
  },
  worker: {
    title: 'Shade and rest near your site', by: 'foot', far: [0, 900], green: 1.2, quiet: 0.3, water: 0.2,
    kinds: { park: 1, garden: 0.9, shelter: 0.6, library: 0.4 },
    near: ['water', 'toilets', 'food', 'pharmacy', 'hospital'], inside: ['cafe', 'library', 'food'],
    carry: [
      { what: 'Two litres of water', when: 'hot', why: 'Drink small amounts often', shops: ['grocery'] },
      { what: 'Water', when: 'dry', why: 'Drink before you are thirsty', shops: ['grocery'] },
      { what: 'Neck cloth and wide hat', when: 'sun', why: 'Shade you can wear', shops: ['hardware', 'market'] },
      { what: 'Work gloves', why: 'Metal and tools heat up', shops: ['hardware'] },
      { what: 'Oral rehydration salts', when: 'hot', why: 'For long hours of sweating', shops: ['pharmacy'] },
      { what: 'Dust mask', when: 'air', why: 'Site dust adds to city air', shops: ['hardware', 'pharmacy'] },
    ],
    there: ['Do the heaviest jobs before the hottest hours.', 'Take your break in the shade at {place}.', 'Work in pairs and watch each other for dizziness.', 'If someone stops sweating or is confused, cool them and call for help.'],
    after: [{ text: 'Keep drinking after the shift', shops: ['water', 'grocery'] }, { text: 'Have a proper meal', shops: ['food'] }],
  },
  gardener: {
    title: 'Plants to buy and gardens to see', by: 'foot', far: [200, 3200], green: 0.8, quiet: 0.3, water: 0.2,
    kinds: { gardenshop: 1, garden: 0.85, park: 0.7, market: 0.5 },
    near: ['hardware', 'market', 'cafe', 'toilets'], inside: ['gardenshop', 'library'],
    carry: [
      { what: 'Gloves', why: 'Thorns, and soil in cuts', shops: ['hardware', 'gardenshop'] },
      { what: 'Hat', when: 'sun', why: 'You look down and forget the sun', shops: ['market'] },
      { what: 'Watering can', when: 'dry', why: 'No useful rain is forecast', shops: ['hardware', 'gardenshop'] },
      { what: 'Cloth bag', why: 'To bring a plant home upright', shops: ['market', 'grocery'] },
      { what: 'Covered shoes', when: 'wet', why: 'Wet grass is slippery', shops: [] },
    ],
    there: ['Look at what is thriving at {place}. It likes your climate.', 'Photograph plant labels you want to remember.', 'Ask what grows in your amount of sun.', 'Buy one plant, not five.'],
    after: [{ text: 'Water new plants in the evening, at the roots', shops: [] }, { text: 'Pick up soil or a pot', shops: ['hardware', 'gardenshop'] }],
  },
  photographer: {
    title: 'Places to photograph', by: 'foot', far: [200, 3600], green: 0.4, quiet: 0, water: 1.2,
    kinds: { viewpoint: 1, beach: 1, castle: 0.95, monument: 0.85, museum: 0.55, park: 0.55, garden: 0.55, rail: 0.35, market: 0.5 },
    near: ['cafe', 'toilets', 'rail', 'food'], inside: ['museum', 'gallery', 'market'],
    carry: [
      { what: 'Charged battery and empty card', why: 'Good light does not wait', shops: [] },
      { what: 'Lens cloth', why: 'Haze and spray leave a film', shops: ['pharmacy'] },
      { what: 'Small tripod', when: 'dark', why: 'Dim light needs slow shutters', shops: [] },
      { what: 'Rain cover or plastic bag', when: 'wet', why: 'Rain gives you reflections, not a dry camera', shops: ['grocery'] },
      { what: 'Water', when: 'hot', why: 'Waiting for light is thirsty work', shops: ['grocery'] },
    ],
    there: ['Arrive twenty minutes before the light and walk around {place} once.', 'Take one wide picture, one of a person, one of a detail.', 'Turn around. The lit side is behind you.', 'Ask before you photograph people closely.'],
    after: [{ text: 'Stay for blue hour, about twenty minutes after sunset', shops: [] }, { text: 'Sort your pictures over a coffee', shops: ['cafe'] }],
  },
};

export const MASK: Kit = { what: 'Well-fitting mask', when: 'air', why: 'The US AQI is above 100. N95 or FFP2 types filter fine dust', shops: ['pharmacy'] };
/** Under a roof the outdoor steps make no sense, so the place decides what to do. */
const ROOF = 'Check that {place} is open before you set off. We cannot see its hours.';
export const INSIDE: Partial<Record<Spotkind, string[]>> = {
  museum: [ROOF, 'Start in the furthest room. Most people start in the first.', 'Pick three things to remember, and skip the rest.'], gallery: [ROOF, 'Walk through once without stopping.', 'Go back to the one that pulled you.'], library: [ROOF, 'Find a seat away from the door, where the air is steadier.', 'Borrow something for the way home.'],
  cinema: [ROOF, 'Sit near the middle, a little behind centre.', 'Bring a layer. Cinemas are kept cool.'], cafe: ['Choose a seat away from the road side.', 'Order water first.', 'Watch the sky here until it improves.'], food: ['Choose a seat away from the road side.', 'Drink water before you eat.'], sports: [ROOF, 'Warm up for five minutes.', 'Train at a pace where you can still talk.'],
};

/** Usual crowd level by hour, 0 to 1. Patterns people commonly describe, not measurements. */
export const RUSH: Record<'open' | 'transit' | 'visit' | 'shop', number[]> = {
  open: [0, 0, 0, 0, 0.1, 0.4, 0.75, 0.75, 0.5, 0.3, 0.2, 0.15, 0.1, 0.1, 0.15, 0.3, 0.6, 0.85, 0.9, 0.7, 0.45, 0.25, 0.1, 0.05],
  transit: [0.05, 0, 0, 0, 0.1, 0.25, 0.4, 0.7, 0.95, 0.95, 0.7, 0.5, 0.45, 0.45, 0.45, 0.5, 0.65, 0.9, 1, 0.85, 0.6, 0.4, 0.25, 0.15],
  visit: [0, 0, 0, 0, 0, 0.1, 0.15, 0.2, 0.3, 0.45, 0.6, 0.7, 0.65, 0.6, 0.65, 0.75, 0.85, 0.85, 0.7, 0.4, 0.25, 0.1, 0.05, 0],
  shop: [0, 0, 0, 0, 0.05, 0.15, 0.3, 0.35, 0.4, 0.45, 0.55, 0.6, 0.55, 0.45, 0.45, 0.5, 0.65, 0.85, 0.95, 0.9, 0.65, 0.35, 0.1, 0],
};
