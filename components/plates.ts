/**
 * The photographs.
 *
 * Kept on this server rather than linked to, so a page never waits on somebody
 * else's and never tells them it was opened. All are in the public domain
 * except the runner, which is Creative Commons and has to be credited; the
 * rest are credited because a picture should say what it is of.
 */
export const PLATES = {
  mumbai: { alt: "Mumbai at night, seen from orbit", credit: "Mumbai from orbit, 2 January 2023. NASA", at: "38% 60%" },
  coast: { alt: "City lights along India's west coast, from orbit", credit: "India's west coast and its fishing boats. NASA", at: "50% 30%" },
  night: { alt: "City lights under a thin line of dawn, from orbit", credit: "Before an orbital sunrise. NASA", at: "50% 0%" },
  dawn: { alt: "The sun coming up through the atmosphere, from orbit", credit: "Sunrise from orbit, 2011. NASA", at: "60% 62%" },
  sun: { alt: "The sun clear of the horizon, from orbit", credit: "Orbital sunrise above Namibia. NASA", at: "60% 40%" },
  newsroom: { alt: "Reporters at their desks in a newsroom, 1942", credit: "A New York newsroom, 1942. Office of War Information", at: "50% 42%" },
  curb: { alt: "Brokers signalling on the street, 1916", credit: "Curb brokers signalling to their offices, 1916. Library of Congress", at: "50% 40%" },
  runner: { alt: "Ten exposures of one man running", credit: "A man running, chronophotograph. Wellcome Collection, CC BY 4.0", at: "60% 50%" },
  rig: { alt: "An analogue computer, 1949", credit: "Analogue computing machine, 1949. NACA", at: "50% 30%" },
  office: { alt: "The computing office at Langley, 1957", credit: "IBM 704 operations, Langley, 1957. NACA", at: "50% 60%" },
  console: { alt: "An operator at a control desk, 1957", credit: "Rocket engine test control room, 1957. NACA", at: "60% 40%" },
  gauges: { alt: "Three engineers in a control room, 1970", credit: "Plum Brook reactor control room, 1970. NASA", at: "50% 50%" },
} as const;

export type Plate = keyof typeof PLATES;
export const plateSrc = (p: Plate) => `/plates/${p}.webp`;

/** The sky over the page: the hour decides. */
export const plateAt = (hour: number): Plate => (hour < 5 || hour >= 20 ? "night" : hour < 11 ? "dawn" : hour < 17 ? "sun" : "coast");
