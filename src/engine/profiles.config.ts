/**
 * Every number that expresses an opinion lives here.
 * Weights and personas are DESIGN ASSUMPTIONS until real interviews replace them (docs/DESIGN.md).
 * Heat bands follow the US National Weather Service heat index categories (80, 90, 103 and 125 °F).
 * Apparent temperature is close to heat index but not identical, so treat them as guides.
 */
export type ProfileId = 'runner' | 'asthma' | 'parent' | 'commuter' | 'rider' | 'worker' | 'gardener' | 'photographer';
export type FactorId = 'heat' | 'air' | 'uv' | 'rain' | 'wind' | 'light' | 'sight';
export type ModuleId = 'heat' | 'air' | 'uv' | 'wind' | 'rain' | 'humidity' | 'pollen' | 'light' | 'sight' | 'trip' | 'pack';
export type Size = 'l' | 'm' | 's';
export type Weights = Record<FactorId, number>;
export interface Slot { id: ModuleId; size: Size }

/** °C apparent temperature. */
export const HEAT = { caution: 27, extreme: 32, danger: 39, severe: 51 } as const;
export const UV = { protect: 3, high: 6, veryHigh: 8, severe: 11 } as const;
/** mm per hour. */
export const RAIN = { wet: 0.2, steady: 2.5, heavy: 7.6 } as const;
/** km/h. */
export const WIND = { breezy: 20, strong: 40, gustAlert: 55, gale: 65 } as const;
/** Metres. */
export const SIGHT = { fog: 1000, murky: 4000 } as const;

/** Penalty curves: [value, penalty 0 to 100], straight lines between points. */
export const CURVES: Record<'heat' | 'air' | 'uv' | 'rain' | 'chance' | 'wind' | 'sight', [number, number][]> = {
  heat: [[-15, 100], [-5, 65], [5, 25], [12, 0], [24, 0], [HEAT.caution, 14], [HEAT.extreme, 48], [HEAT.danger, 88], [HEAT.severe, 100]],
  air: [[25, 0], [50, 10], [100, 34], [150, 66], [200, 86], [300, 100]],
  uv: [[2, 0], [UV.protect, 18], [UV.high, 45], [UV.veryHigh, 72], [UV.severe, 100]],
  rain: [[0, 0], [RAIN.wet, 18], [RAIN.steady, 62], [RAIN.heavy, 95], [15, 100]],
  chance: [[20, 0], [60, 18], [100, 34]],
  wind: [[15, 0], [30, 25], [45, 62], [WIND.gale, 100]],
  sight: [[200, 100], [SIGHT.fog, 72], [SIGHT.murky, 26], [10000, 0]],
};

export const GOOD = 75;
export const FAIR = 55;
export const HARD = 35;

export interface Profile {
  id: ProfileId;
  name: string;
  question: string;
  /** Lower-case verb used in headlines and calendar entries. */
  verb: string;
  noun: string;
  /** What a very poor day tells you to skip. */
  skip: string;
  weights: Weights;
  /** Hours of the day worth recommending. */
  range: [number, number];
  duration: number;
  /** US AQI above which the score is capped, and the cap. */
  airCaps: [number, number][];
  layout: Slot[];
}

const slots = (s: string): Slot[] => s.split(' ').map((x) => { const [id, size] = x.split(':'); return { id: id as ModuleId, size: size as Size }; });

export const PROFILES: Record<ProfileId, Profile> = {
  runner: {
    id: 'runner', name: 'Runner', question: 'When should I go out?', verb: 'run', noun: 'running', skip: 'run',
    weights: { heat: 0.95, air: 0.55, uv: 0.3, rain: 0.5, wind: 0.3, light: 0.14, sight: 0 },
    range: [5, 22], duration: 60, airCaps: [[150, 50], [200, 25], [300, 8]],
    layout: slots('heat:l air:m pack:m uv:m wind:s rain:s'),
  },
  asthma: {
    id: 'asthma', name: 'Asthma', question: 'How is the air today?', verb: 'walk', noun: 'being outside', skip: 'walk',
    weights: { heat: 0.4, air: 1.05, uv: 0.12, rain: 0.3, wind: 0.3, light: 0.1, sight: 0 },
    range: [6, 22], duration: 60, airCaps: [[100, 54], [150, 30], [200, 12], [300, 4]],
    layout: slots('air:l pollen:m wind:m humidity:s heat:s'),
  },
  parent: {
    id: 'parent', name: 'Parent', question: 'When is outdoor play comfortable?', verb: 'play', noun: 'outdoor play', skip: 'park',
    weights: { heat: 0.85, air: 0.65, uv: 0.6, rain: 0.6, wind: 0.25, light: 0.45, sight: 0 },
    range: [7, 20], duration: 60, airCaps: [[100, 60], [150, 38], [200, 15], [300, 5]],
    layout: slots('uv:l pack:m heat:m rain:s air:s'),
  },
  commuter: {
    id: 'commuter', name: 'Commuter', question: 'What will my trip feel like?', verb: 'travel', noun: 'the trip', skip: 'trip',
    weights: { heat: 0.45, air: 0.2, uv: 0.08, rain: 0.85, wind: 0.45, light: 0.08, sight: 0.5 },
    range: [6, 22], duration: 60, airCaps: [[200, 40], [300, 15]],
    layout: slots('trip:l rain:m sight:m pack:s wind:s'),
  },
  rider: {
    id: 'rider', name: 'Rider', question: 'How is the road on two wheels?', verb: 'ride', noun: 'riding', skip: 'ride',
    weights: { heat: 0.7, air: 0.5, uv: 0.25, rain: 0.9, wind: 0.7, light: 0.25, sight: 0.5 },
    range: [6, 23], duration: 60, airCaps: [[150, 45], [200, 25], [300, 8]],
    layout: slots('rain:l wind:m heat:m sight:s air:s pack:s'),
  },
  worker: {
    id: 'worker', name: 'Site worker', question: 'When is outdoor work hardest?', verb: 'work', noun: 'outdoor work', skip: 'labour',
    weights: { heat: 1.1, air: 0.5, uv: 0.45, rain: 0.55, wind: 0.5, light: 0.5, sight: 0 },
    range: [6, 19], duration: 60, airCaps: [[150, 45], [200, 22], [300, 8]],
    layout: slots('heat:l uv:m wind:m pack:s air:s rain:s'),
  },
  gardener: {
    id: 'gardener', name: 'Gardener', question: 'When should I tend the garden?', verb: 'garden', noun: 'gardening', skip: 'garden',
    weights: { heat: 0.85, air: 0.35, uv: 0.5, rain: 0.45, wind: 0.35, light: 0.6, sight: 0 },
    range: [5, 20], duration: 60, airCaps: [[150, 50], [200, 25], [300, 8]],
    layout: slots('rain:l uv:m heat:m humidity:s wind:s light:s'),
  },
  photographer: {
    id: 'photographer', name: 'Photographer', question: 'When is the light good?', verb: 'shoot', noun: 'photography', skip: 'shoot',
    weights: { heat: 0.1, air: 0.08, uv: 0, rain: 0.5, wind: 0.15, light: 0.8, sight: 0.3 },
    range: [4, 22], duration: 60, airCaps: [[200, 34], [300, 20]],
    layout: slots('light:l sight:m wind:s rain:s heat:s'),
  },
};
export const PROFILE_IDS = Object.keys(PROFILES) as ProfileId[];
export const ALL_MODULES: ModuleId[] = ['heat', 'air', 'uv', 'wind', 'rain', 'humidity', 'pollen', 'light', 'sight', 'trip', 'pack'];
export const MODULE_NAMES: Record<ModuleId, string> = {
  heat: 'Heat', air: 'Air', uv: 'Sun strength', wind: 'Wind', rain: 'Rain', humidity: 'Humidity', pollen: 'Pollen', light: 'Light', sight: 'Visibility', trip: 'Your trip', pack: 'Pack for it',
};

/** Multipliers the user can set per factor. */
export type Sensitivity = -1 | 0 | 1;
export const SENSITIVITY: Record<Sensitivity, { label: string; factor: number }> = {
  [-1]: { label: 'Less', factor: 0.6 }, 0: { label: 'Usual', factor: 1 }, 1: { label: 'More', factor: 1.5 },
};
export const TUNABLE: FactorId[] = ['heat', 'air', 'uv', 'rain', 'wind'];
export type Sens = Partial<Record<FactorId, Sensitivity>>;

export type ActivityId = 'run' | 'walk' | 'ride' | 'play';
export type Intensity = 'easy' | 'steady' | 'hard';
export const ACTIVITIES: Record<ActivityId, { name: string; weights: Weights; range: [number, number] }> = {
  run: { name: 'run', weights: PROFILES.runner.weights, range: [5, 22] },
  walk: { name: 'walk', weights: { heat: 0.65, air: 0.45, uv: 0.35, rain: 0.6, wind: 0.25, light: 0.2, sight: 0 }, range: [5, 22] },
  ride: { name: 'ride', weights: { heat: 0.7, air: 0.55, uv: 0.35, rain: 0.8, wind: 0.75, light: 0.4, sight: 0.4 }, range: [5, 21] },
  play: { name: 'play', weights: PROFILES.parent.weights, range: [7, 20] },
};
export const INTENSITY: Record<Intensity, number> = { easy: 0.85, steady: 1, hard: 1.25 };
export const DURATIONS = [20, 40, 60, 90] as const;
