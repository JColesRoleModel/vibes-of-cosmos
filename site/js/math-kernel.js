/**
 * Vibes of Cosmos — The Great Year Model: Canonical Math & Kinematics Kernel
 * Source Creator: Vibes of Cosmos (YouTube / Selenetical Physics)
 * Built for parallel Lane A (Three.js 3D Engine) & Lane B (Tables / Audit Verification)
 *
 * Units:
 *  - Master simulation clock: tYears (continuous solar years, 1 yr = 365.25 days = 8,766 hours)
 *  - Scene normalization helper: 1 scene unit = 1,000 km (Full Earth radius = 25.0 units)
 *  - All angles returned in degrees [0, 360) and radians [0, 2*PI)
 */

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;
export const SCENE_KM_PER_UNIT = 1000;

export const CANONICAL_NUMBERS = Object.freeze({
  FULL_EARTH_AREA_KM2: 1962500000,
  FULL_EARTH_RADIUS_KM: 25000,
  SOLAR_DAY_HOURS: 24,
  SOLAR_DAY_SECONDS: 86400,
  SOLAR_YEAR_DAYS: 365.25,
  GREAT_YEAR_YEARS: 26000,
  GREAT_YEAR_HALF_YEARS: 13000,
  ZODIAC_COUNT: 12,
  ZODIAC_AGE_YEARS: 26000 / 12, // 2166.666667
  GREAT_SEASON_YEARS: 6500,
  YEARS_PER_DEGREE: 26000 / 360, // 72.222222
  SUN_ALTITUDE_KM: 5500,
  MOON_ALTITUDE_KM: 5450, // "slightly lower" than Sun (~5,500 km)
  SUN_DIAMETER_KM: 51,
  MOON_DIAMETER_KM: 51,
  SUN_DEG_PER_DAY: 360.0,
  MOON_DEG_PER_DAY_SET_A: 347.6, // lag 12.4 deg/day (Angular Speed of Moon)
  MOON_DEG_PER_DAY_SET_B: 347.2, // lag 12.8 deg/day (Motions of Sun & Moon)
  MOON_SHO_PERIOD_DAYS: 28.5,
  MOON_SYNODIC_DAYS: 29.6,
  STAR_DOME_DEG_PER_DAY: 359.0144, // lag 0.9856 deg/day (sign-inverted vs measured sidereal)
  ZODIAC_NAMES: Object.freeze([
    "Pisces", "Aquarius", "Capricorn", "Sagittarius",
    "Scorpio", "Libra", "Virgo", "Leo",
    "Cancer", "Gemini", "Taurus", "Aries"
  ]),
  GREAT_SEASONS: Object.freeze(["Spring", "Summer", "Autumn", "Winter"])
});

export const RADIUS_MODES = Object.freeze({
  board: Object.freeze({
    id: "board",
    innerTropicKm: 5000,   // Printed Capricorn on board (Flag E-2, E-3)
    equatorKm: 7500,       // Printed Equator on board
    outerTropicKm: 12500,  // Printed Cancer on board
    arcticKm: 1958.33,
    antarcticKm: 13041.67
  }),
  ae: Object.freeze({
    id: "ae",
    innerTropicKm: 7500,   // Symmetric Cancer (matches 5,000 km notebook span & board speeds)
    equatorKm: 10000,      // Symmetric Equator
    outerTropicKm: 12500,  // Symmetric Capricorn
    arcticKm: 2604.44,
    antarcticKm: 17395.56
  })
});

/** Normalize angle into [0, 360). */
export function mod360(deg) {
  return ((deg % 360) + 360) % 360;
}

/** Compute 24-hour circular orbital speed in km/h for a given radius in km. */
export function computeOrbitalSpeedKmh(radiusKm, periodHours = CANONICAL_NUMBERS.SOLAR_DAY_HOURS) {
  return (2 * Math.PI * radiusKm) / periodHours;
}

/**
 * Convert a UI scrubber scale value into a continuous master timestamp (tYears).
 * Preserves the other scales' base offsets when scrubbing so all 4 cycles stay locked.
 */
export function scrubberToYears({ scale, value, baseYears = 0 }) {
  const { SOLAR_YEAR_DAYS, SOLAR_DAY_HOURS, GREAT_YEAR_YEARS } = CANONICAL_NUMBERS;
  if (scale === "day") {
    const wholeDays = Math.floor(baseYears * SOLAR_YEAR_DAYS);
    return (wholeDays + value / SOLAR_DAY_HOURS) / SOLAR_YEAR_DAYS;
  }
  if (scale === "year") {
    const wholeYears = Math.floor(baseYears);
    return wholeYears + value / SOLAR_YEAR_DAYS;
  }
  if (scale === "greatYear") {
    return ((value % GREAT_YEAR_YEARS) + GREAT_YEAR_YEARS) % GREAT_YEAR_YEARS;
  }
  throw new Error(`Unknown scrubber scale: ${scale}`);
}

/** Classify Moon phase from Sun-Moon constellation separation (0 to 12 constellations). */
export function classifyMoonPhase(constellationDelta) {
  const d = ((constellationDelta % 12) + 12) % 12;
  if (d < 0.75 || d >= 11.25) return { name: "New Moon", key: "new", neutralization: 1.0 };
  if (d < 2.25) return { name: "Waxing Crescent", key: "waxing_crescent", neutralization: 0.75 };
  if (d < 3.75) return { name: "First Quarter (Half)", key: "first_quarter", neutralization: 0.5 };
  if (d < 5.25) return { name: "Waxing Gibbous", key: "waxing_gibbous", neutralization: 0.25 };
  if (d < 6.75) return { name: "Full Moon", key: "full", neutralization: 0.0 };
  if (d < 8.25) return { name: "Waning Gibbous", key: "waning_gibbous", neutralization: 0.25 };
  if (d < 9.75) return { name: "Last Quarter (Half)", key: "last_quarter", neutralization: 0.5 };
  return { name: "Waning Crescent", key: "waning_crescent", neutralization: 0.75 };
}

/**
 * Compute full deterministic state of the Vibes of Cosmos Great Year model.
 */
export function computeModelState({
  tYears = 0,
  radiusMode = "board",
  blackSunVariant = "local",
  moonSpeedSet = "A",
  greatCircleRadiusKm = 8000,
  blackSunDepthKm = 12500,
  blackSunWidthKm = 4000
} = {}) {
  const C = CANONICAL_NUMBERS;
  const rings = RADIUS_MODES[radiusMode] || RADIUS_MODES.board;

  const totalDays = tYears * C.SOLAR_YEAR_DAYS;
  const dayFraction = ((totalDays % 1) + 1) % 1;
  const solarHour = dayFraction * C.SOLAR_DAY_HOURS;
  const dayOfYear = ((totalDays % C.SOLAR_YEAR_DAYS) + C.SOLAR_YEAR_DAYS) % C.SOLAR_YEAR_DAYS;
  const yearFraction = dayOfYear / C.SOLAR_YEAR_DAYS;

  const greatYearWrapped = ((tYears % C.GREAT_YEAR_YEARS) + C.GREAT_YEAR_YEARS) % C.GREAT_YEAR_YEARS;
  const greatYearDeg = (greatYearWrapped / C.GREAT_YEAR_YEARS) * 360;
  const greatYearRad = greatYearDeg * DEG_TO_RAD;

  // 1. Magnetic North orbit on the Great Circle (around Full Earth Center [0, 0])
  const magneticNorthKm = {
    x: greatCircleRadiusKm * Math.cos(greatYearRad),
    z: greatCircleRadiusKm * Math.sin(greatYearRad),
    angleDeg: greatYearDeg
  };

  // 2. Sun circular orbit (24h) + Simple Harmonic Oscillation (365.25d)
  const sunAzimuthDeg = mod360(totalDays * C.SUN_DEG_PER_DAY);
  const sunAzimuthRad = sunAzimuthDeg * DEG_TO_RAD;
  const rMid = (rings.innerTropicKm + rings.outerTropicKm) / 2;
  const rAmp = (rings.outerTropicKm - rings.innerTropicKm) / 2;
  const sunRadiusKm = rMid - rAmp * Math.cos(2 * Math.PI * yearFraction);
  const sunSpeedKmh = computeOrbitalSpeedKmh(sunRadiusKm, C.SOLAR_DAY_HOURS);

  const sunPosKm = {
    x: magneticNorthKm.x + sunRadiusKm * Math.cos(sunAzimuthRad),
    y: C.SUN_ALTITUDE_KM,
    z: magneticNorthKm.z + sunRadiusKm * Math.sin(sunAzimuthRad)
  };

  // 3. Moon circular orbit (24h 52m) + SHO (28.5d) + Phase / Constellation delta
  const moonDegPerDay = moonSpeedSet === "B" ? C.MOON_DEG_PER_DAY_SET_B : C.MOON_DEG_PER_DAY_SET_A;
  const moonAzimuthDeg = mod360(totalDays * moonDegPerDay);
  const moonAzimuthRad = moonAzimuthDeg * DEG_TO_RAD;
  const moonShoPhase = (totalDays / C.MOON_SHO_PERIOD_DAYS) * 2 * Math.PI;
  const moonRadiusKm = rMid - rAmp * Math.cos(moonShoPhase);
  const moonPeriodHours = (24 * 360) / moonDegPerDay;
  const moonSpeedKmh = computeOrbitalSpeedKmh(moonRadiusKm, moonPeriodHours);

  const moonPosKm = {
    x: magneticNorthKm.x + moonRadiusKm * Math.cos(moonAzimuthRad),
    y: C.MOON_ALTITUDE_KM,
    z: magneticNorthKm.z + moonRadiusKm * Math.sin(moonAzimuthRad)
  };

  // Constellation separation (0 = New, 3 = 1Q, 6 = Full, 9 = 3Q)
  const angularLagDeg = mod360(sunAzimuthDeg - moonAzimuthDeg);
  const constellationDelta = angularLagDeg / 30;
  const moonPhase = classifyMoonPhase(constellationDelta);

  // 4. Star Dome rotation (359.0144 deg/day per notebook)
  const starDomeDeg = mod360(totalDays * C.STAR_DOME_DEG_PER_DAY);

  // 5. Black Sun 26,000-year vertical helix (13k down + 13k up) & 3 whiteboard variants
  const isDescending = greatYearWrapped < C.GREAT_YEAR_HALF_YEARS;
  const depthFraction = (1 - Math.cos(greatYearRad)) / 2;
  const helixTurns = 7;
  const helixCoilAngleRad = greatYearRad * helixTurns;
  const blackSunBaseCenter = blackSunVariant === "local"
    ? { x: magneticNorthKm.x, z: magneticNorthKm.z }
    : { x: 0, z: 0 };

  const blackSunPosKm = {
    x: blackSunBaseCenter.x + blackSunWidthKm * Math.cos(helixCoilAngleRad),
    y: -(1500 + depthFraction * blackSunDepthKm),
    z: blackSunBaseCenter.z + blackSunWidthKm * Math.sin(helixCoilAngleRad)
  };

  // 6. Zodiac Age & Great Season
  const zodiacIndex = Math.floor(greatYearDeg / 30) % 12;
  const seasonIndex = Math.floor(greatYearDeg / 90) % 4;
  const currentZodiacAge = C.ZODIAC_NAMES[zodiacIndex];
  const currentGreatSeason = C.GREAT_SEASONS[seasonIndex];

  // 7. Four Rotating Tidal Quadrants (aligned to Moon azimuth around Magnetic North)
  const tidalStrength = Math.abs(Math.cos(angularLagDeg * DEG_TO_RAD));
  const tidalQuadrants = {
    highPrimaryDeg: moonAzimuthDeg,
    highOppositeDeg: mod360(moonAzimuthDeg + 180),
    lowAdjacentADeg: mod360(moonAzimuthDeg + 90),
    lowAdjacentBDeg: mod360(moonAzimuthDeg + 270),
    relativeAmplitude: Number(tidalStrength.toFixed(3))
  };

  // 8. Normalized Three.js scene coordinates (1 unit = 1,000 km)
  const toScene = (p) => ({
    x: p.x / SCENE_KM_PER_UNIT,
    y: (p.y ?? 0) / SCENE_KM_PER_UNIT,
    z: p.z / SCENE_KM_PER_UNIT
  });

  return {
    time: {
      tYears,
      totalDays,
      solarHour: Number(solarHour.toFixed(3)),
      dayOfYear: Number(dayOfYear.toFixed(2)),
      greatYear: Number(greatYearWrapped.toFixed(2)),
      greatYearDeg: Number(greatYearDeg.toFixed(3)),
      lunarMonthIndex: Math.floor((dayOfYear / C.MOON_SYNODIC_DAYS) % 13) + 1
    },
    greatYearState: {
      zodiacAge: currentZodiacAge,
      greatSeason: currentGreatSeason,
      blackSunDirection: isDescending ? "Descending (0–13k yrs)" : "Ascending (13k–26k yrs)",
      blackSunDepthFraction: Number(depthFraction.toFixed(4))
    },
    sun: {
      azimuthDeg: Number(sunAzimuthDeg.toFixed(2)),
      radiusKm: Number(sunRadiusKm.toFixed(1)),
      speedKmh: Number(sunSpeedKmh.toFixed(1)),
      altitudeKm: C.SUN_ALTITUDE_KM,
      posKm: sunPosKm,
      posScene: toScene(sunPosKm)
    },
    moon: {
      azimuthDeg: Number(moonAzimuthDeg.toFixed(2)),
      radiusKm: Number(moonRadiusKm.toFixed(1)),
      speedKmh: Number(moonSpeedKmh.toFixed(1)),
      altitudeKm: C.MOON_ALTITUDE_KM,
      constellationDelta: Number(constellationDelta.toFixed(2)),
      phase: moonPhase,
      posKm: moonPosKm,
      posScene: toScene(moonPosKm)
    },
    stars: {
      domeAngleDeg: Number(starDomeDeg.toFixed(2))
    },
    magneticNorth: {
      posKm: magneticNorthKm,
      posScene: { x: magneticNorthKm.x / SCENE_KM_PER_UNIT, y: 0, z: magneticNorthKm.z / SCENE_KM_PER_UNIT }
    },
    blackSun: {
      variant: blackSunVariant,
      posKm: blackSunPosKm,
      posScene: toScene(blackSunPosKm)
    },
    tidalQuadrants,
    config: {
      radiusMode,
      moonSpeedSet
    }
  };
}
