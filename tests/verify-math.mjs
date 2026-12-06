import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CANONICAL_NUMBERS,
  RADIUS_MODES,
  classifyMoonPhase,
  computeModelState,
  computeOrbitalSpeedKmh,
  scrubberToYears
} from "../site/js/math-kernel.js";

const constants = JSON.parse(readFileSync(new URL("../site/data/constants.json", import.meta.url), "utf8"));
const content = JSON.parse(readFileSync(new URL("../site/data/content.json", import.meta.url), "utf8"));
const verifiedFixes = new Set();

function check(label, verify) {
  try {
    verify();
  } catch (error) {
    process.exitCode = 1;
    console.error(`${label}: ${error.message}`);
  }
}

function rounded(actual, expected, precision, label) {
  assert.equal(Number(actual.toFixed(precision)), expected, label);
}

const fullTurn = constants.kinematics.sunAngularDegPerDay.value;
const kernel = CANONICAL_NUMBERS;
const contract = {
  FULL_EARTH_AREA_KM2: constants.realm.fullEarthAreaKm2.value,
  FULL_EARTH_RADIUS_KM: constants.realm.fullEarthRadiusKm.value,
  SOLAR_DAY_HOURS: constants.kinematics.solarDayHours.value,
  SOLAR_DAY_SECONDS: constants.kinematics.solarDaySeconds.value,
  SOLAR_YEAR_DAYS: constants.kinematics.solarYearDays.value,
  GREAT_YEAR_YEARS: constants.greatYear.periodYears.value,
  GREAT_YEAR_HALF_YEARS: constants.greatYear.descendingYears.value,
  ZODIAC_COUNT: constants.greatYear.zodiacOrder.length,
  GREAT_SEASON_YEARS: constants.greatYear.greatSeasonYears.value,
  SUN_ALTITUDE_KM: constants.luminaries.sunAltitudeKm.value,
  SUN_DIAMETER_KM: constants.luminaries.sunDiameterKm.value,
  MOON_DIAMETER_KM: constants.luminaries.moonDiameterKm.value,
  SUN_DEG_PER_DAY: fullTurn,
  MOON_DEG_PER_DAY_SET_A: constants.kinematics.moonAngularDegPerDaySetA.value,
  MOON_DEG_PER_DAY_SET_B: constants.kinematics.moonAngularDegPerDaySetB.value,
  MOON_SHO_PERIOD_DAYS: constants.kinematics.moonShoPeriodDays.value,
  MOON_SYNODIC_DAYS: constants.kinematics.moonSynodicMonthDays.value,
  STAR_DOME_DEG_PER_DAY: constants.kinematics.starDomeAngularDegPerDay.value,
  ZODIAC_NAMES: constants.greatYear.zodiacOrder,
  GREAT_SEASONS: constants.greatYear.seasons
};

for (const [name, expected] of Object.entries(contract)) {
  check(name, () => assert.deepEqual(kernel[name], expected));
}
check("Rounded Great Year constants", () => {
  rounded(kernel.YEARS_PER_DEGREE, constants.greatYear.yearsPerDegree.value, 6, "Years per degree");
  rounded(kernel.ZODIAC_AGE_YEARS, constants.greatYear.zodiacAgeYears.value, 6, "Years per zodiac age");
  assert.equal(kernel.GREAT_YEAR_YEARS - kernel.GREAT_YEAR_HALF_YEARS, constants.greatYear.ascendingYears.value);
});

for (const row of constants.fractal360.rows) {
  check(`Fractal ${row.label}`, () => {
    const portion = row.degrees / fullTurn;
    rounded(kernel.SOLAR_DAY_SECONDS * portion, row.solarDay.seconds, 0, "Seconds");
    rounded(kernel.SOLAR_DAY_SECONDS * portion / 60, row.solarDay.minutes, 0, "Minutes");
    rounded(kernel.SOLAR_DAY_HOURS * portion, row.solarDay.hours, 6, "Hours");
    rounded(kernel.SOLAR_YEAR_DAYS * portion, row.solarYearDays, 6, "Solar-year days");
    rounded(kernel.GREAT_YEAR_YEARS * portion, row.greatYearYears, 4, "Great Year years");

    const tYears = scrubberToYears({ scale: "greatYear", value: kernel.GREAT_YEAR_YEARS * portion });
    const state = computeModelState({ tYears });
    rounded(state.time.greatYearDeg, row.degrees % fullTurn, 3, "Great Year scrubber angle");
    if (row.tag === "FIXED") verifiedFixes.add(row);
  });
}

for (const [mode, { rings }] of Object.entries(constants.latitudeRings.modes)) {
  const tropics = [rings.cancer, rings.capricorn].sort((a, b) => a.radiusKm - b.radiusKm);
  const radiusByRing = [
    [rings.arctic, "arcticKm"],
    [tropics[0], "innerTropicKm"],
    [rings.equator, "equatorKm"],
    [tropics[1], "outerTropicKm"],
    [rings.antarctic, "antarcticKm"]
  ];
  for (const [ring, key] of radiusByRing) {
    check(`${mode}: ${ring.name}`, () => {
      assert.equal(RADIUS_MODES[mode][key], ring.radiusKm, "Kernel radius");
      rounded(computeOrbitalSpeedKmh(ring.radiusKm), ring.speedKmh, 2, "Circular speed");
      if (ring.tag === "FIXED") verifiedFixes.add(ring);
    });
  }
}

const { bins } = content.moonPhases;
const zodiacCount = constants.greatYear.zodiacOrder.length;
const phaseWidth = zodiacCount / bins.length;
const epsilon = 1e-7;
for (const [index, phase] of bins.entries()) {
  check(`Moon phase: ${phase.name}`, () => {
    const center = index * phaseWidth;
    const start = center - phaseWidth / 2;
    const end = center + phaseWidth / 2;
    const previous = bins.at(index - 1);
    const next = bins[(index + 1) % bins.length];
    for (const offset of [-zodiacCount, 0, zodiacCount]) {
      assert.deepEqual(classifyMoonPhase(center + offset), phase, "Center");
      assert.deepEqual(classifyMoonPhase(start + offset - epsilon), previous, "Just below the lower boundary");
      assert.deepEqual(classifyMoonPhase(start + offset), phase, "Inclusive lower boundary");
      assert.deepEqual(classifyMoonPhase(end + offset - epsilon), phase, "Just below the upper boundary");
      assert.deepEqual(classifyMoonPhase(end + offset), next, "Exclusive upper boundary");
    }
  });
}

function fixedEntries(value) {
  if (value === null || typeof value !== "object") return [];
  return [
    ...(value.tag === "FIXED" ? [value] : []),
    ...Object.values(value).flatMap(fixedEntries)
  ];
}

check("Every frozen FIXED entry has a kernel check", () => {
  const fixes = fixedEntries(constants);
  assert.ok(fixes.length > 0, "No FIXED entries in constants.json");
  assert.deepEqual(verifiedFixes, new Set(fixes));
});
