/** The day whose clouds are on the Earth, once NASA has answered. Kept apart so screens can read it without loading 3D. */
export const photo: { day: string | null; on: Set<() => void> } = { day: null, on: new Set() };
