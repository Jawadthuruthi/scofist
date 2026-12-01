import { getISTDateString, WEEKDAYS } from "@/lib/utils";

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const MAX_CONTIGUOUS_SEARCH_DAYS = 60;

/**
 * Shifts a YYYY-MM-DD date string by deltaDays in UTC (no local-timezone drift).
 */
function shiftDateString(dateStr, deltaDays) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + deltaDays * ONE_DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/**
 * Returns the English weekday name (e.g. "Friday") for a YYYY-MM-DD date string.
 */
export function getWeekdayFromDateString(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] || "";
}

/**
 * Combines Senior Da-awa and Junior Da-awa occasions without duplication.
 */
export function combineSectionOccasions(seniorOccasion, juniorOccasion) {
  const s = typeof seniorOccasion === "string" ? seniorOccasion.trim() : "";
  const j = typeof juniorOccasion === "string" ? juniorOccasion.trim() : "";
  if (s && j) {
    return s === j ? s : `${s} / ${j}`;
  }
  return s || j || "";
}

/**
 * Builds a date set, per-date occasion map, and latest date from Settings arrays.
 */
function buildNonWorkingLookup(dates = [], log = []) {
  const dateSet = new Set();
  const occasionMap = new Map();
  let latestDate = null;

  const trackDate = (ds) => {
    if (!ds) return;
    dateSet.add(ds);
    if (!latestDate || ds > latestDate) {
      latestDate = ds;
    }
  };

  for (const dt of dates || []) {
    trackDate(getISTDateString(dt));
  }

  for (const entry of log || []) {
    if (!entry?.date) continue;
    const ds = getISTDateString(entry.date);
    trackDate(ds);
    const trimmed = typeof entry.occasion === "string" ? entry.occasion.trim() : "";
    if (ds && trimmed) {
      occasionMap.set(ds, trimmed);
    }
  }

  return { dateSet, occasionMap, latestDate };
}

/**
 * Looks up an occasion directly for dateStr, or within the same contiguous
 * non-working block (bridging Fridays when part of a multi-day break).
 */
function findContiguousBlockOccasion(dateStr, dateSet, occasionMap) {
  if (!dateStr || !dateSet.has(dateStr)) return "";
  const direct = occasionMap.get(dateStr);
  if (direct) return direct;

  for (const direction of [-1, 1]) {
    for (let step = 1; step <= MAX_CONTIGUOUS_SEARCH_DAYS; step++) {
      const candidate = shiftDateString(dateStr, direction * step);
      if (!candidate) break;
      if (dateSet.has(candidate)) {
        const found = occasionMap.get(candidate);
        if (found) return found;
        continue;
      }
      if (getWeekdayFromDateString(candidate) === "Friday") {
        continue;
      }
      break;
    }
  }

  return "";
}

function resolveScopeStatus({
  dateStr,
  todayDateStr,
  isToday,
  isCurrentlyOff,
  liveOccasion,
  lookup,
  snapshotIsNonWorking = false,
  parentIsNonWorking = false,
}) {
  const inOngoingOffBlock = Boolean(
    isCurrentlyOff &&
      dateStr &&
      todayDateStr &&
      dateStr <= todayDateStr &&
      (isToday || (lookup.latestDate && dateStr >= lookup.latestDate))
  );

  const isOff = isToday
    ? Boolean(isCurrentlyOff || parentIsNonWorking)
    : Boolean(
        parentIsNonWorking ||
          lookup.dateSet.has(dateStr) ||
          snapshotIsNonWorking ||
          inOngoingOffBlock
      );

  const liveTrimmed = typeof liveOccasion === "string" ? liveOccasion.trim() : "";
  const occasion =
    lookup.occasionMap.get(dateStr) ||
    (inOngoingOffBlock ? liveTrimmed : "") ||
    findContiguousBlockOccasion(dateStr, lookup.dateSet, lookup.occasionMap) ||
    "";

  return { isOff, occasion };
}

/**
 * Resolves working-day state and occasion strings for a selected date in MyPeriods.
 */
export function resolveSelectedDateWorkingStatus({
  settings,
  dateStr,
  todayDateStr,
  weekday,
  snapshotData,
}) {
  const resolvedWeekday = weekday || getWeekdayFromDateString(dateStr);
  const isFriday = resolvedWeekday === "Friday";
  const isToday = Boolean(dateStr && todayDateStr && dateStr === todayDateStr);
  const general = settings?.general || {};

  const generalLookup = buildNonWorkingLookup(
    general.nonWorkingDays,
    general.nonWorkingDaysLog
  );
  const seniorLookup = buildNonWorkingLookup(
    general.seniorDaawaNonWorkingDays,
    general.seniorDaawaNonWorkingDaysLog
  );
  const juniorLookup = buildNonWorkingLookup(
    general.juniorDaawaNonWorkingDays,
    general.juniorDaawaNonWorkingDaysLog
  );

  const generalScope = resolveScopeStatus({
    dateStr,
    todayDateStr,
    isToday,
    isCurrentlyOff: general.isWorkingDay === false,
    liveOccasion: general.occasion,
    lookup: generalLookup,
    snapshotIsNonWorking: !isToday && snapshotData?.isWorkingDay === false,
  });

  const seniorScope = resolveScopeStatus({
    dateStr,
    todayDateStr,
    isToday,
    isCurrentlyOff: general.seniorDaawa?.isWorkingDay === false,
    liveOccasion: general.seniorDaawa?.occasion,
    lookup: seniorLookup,
    parentIsNonWorking: generalScope.isOff,
  });

  const juniorScope = resolveScopeStatus({
    dateStr,
    todayDateStr,
    isToday,
    isCurrentlyOff: general.juniorDaawa?.isWorkingDay === false,
    liveOccasion: general.juniorDaawa?.occasion,
    lookup: juniorLookup,
    parentIsNonWorking: generalScope.isOff,
  });

  const generalOccasion =
    generalScope.occasion ||
    combineSectionOccasions(seniorScope.occasion, juniorScope.occasion);

  return {
    isFriday,
    isToday,
    isWorkingDay: !generalScope.isOff,
    isSeniorWorkingDay: !seniorScope.isOff,
    isJuniorWorkingDay: !juniorScope.isOff,
    generalOccasion,
    seniorOccasion: seniorScope.occasion,
    juniorOccasion: juniorScope.occasion,
  };
}
