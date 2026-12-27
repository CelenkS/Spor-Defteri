// Sporcu panosu testleri için gerçekçi sahte veri: bugünden geriye ~3 ay antrenman, kardiyo, adım,
// kilo ve ölçü. Rastgelelik tohumludur, her çalıştırmada aynı veri üretilir.
const pad = (n) => (n < 10 ? '0' : '') + n;
export const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const PLAN = { 0: 'rest', 1: 'push', 2: 'rest', 3: 'pull', 4: 'legs', 5: 'upper', 6: 'rest' };
const P = (name, sets, repMin, repMax) => ({ id: 'p-' + name.replace(/\W+/g, '').toLowerCase(), name, sets, repMin, repMax, targetWeight: null });
export const EXERCISE_PLANS = {
  push: [P('Chest Press Machine', 3, 8, 12), P('Incline Chest Press Machine', 2, 10, 12), P('Pec Deck', 2, 12, 15), P('Machine Shoulder Press', 3, 8, 12), P('Lateral Raise Machine', 2, 12, 15), P('Rope Pushdown', 2, 10, 12)],
  pull: [P('Lat Pulldown', 3, 8, 12), P('Seated Cable Row', 3, 10, 12), P('Reverse Pec Deck', 2, 12, 15), P('Machine Preacher Curl', 2, 10, 12), P('Rope Hammer Curl', 2, 12, 15)],
  legs: [P('Leg Press', 3, 10, 15), P('Smith Machine Squat', 3, 8, 12), P('Seated Leg Curl', 2, 10, 12), P('Leg Extension', 2, 12, 15), P('Standing Calf Raise', 2, 12, 15)],
  upper: [P('Incline Chest Press Machine', 2, 8, 12), P('Chest Supported Row', 2, 8, 12), P('Lat Pulldown', 2, 10, 12), P('Lateral Raise Machine', 2, 12, 15), P('Cable Curl', 2, 10, 12), P('Rope Pushdown', 2, 10, 12)]
};
const START_W = { 'Chest Press Machine': 50, 'Incline Chest Press Machine': 40, 'Pec Deck': 35, 'Machine Shoulder Press': 30, 'Lateral Raise Machine': 15, 'Rope Pushdown': 22.5,
  'Lat Pulldown': 50, 'Seated Cable Row': 45, 'Reverse Pec Deck': 25, 'Machine Preacher Curl': 20, 'Rope Hammer Curl': 15, 'Leg Press': 120, 'Smith Machine Squat': 60,
  'Seated Leg Curl': 35, 'Leg Extension': 40, 'Standing Calf Raise': 60, 'Chest Supported Row': 40, 'Cable Curl': 20 };

export function makeState(today = new Date(), opts = {}) {
  const days = opts.days || 92;
  const r = rng(opts.seed || 7);
  const out = { v: 1, settings: { planSets2: true, workoutGoalPerWeek: 4, cardioGoalMinPerWeek: 90, stepsGoalPerDay: 8000, heightCm: 178, profile: { age: 31, sex: 'm', weight: 82 } },
    plan: PLAN, exercisePlans: EXERCISE_PLANS, mealPlan: [], weightLog: [], measurements: [], photos: [], days: {} };
  let n = 0;
  for (let i = days; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const k = keyOf(d), type = PLAN[d.getDay()];
    const day = { nutrition: [], workoutType: null, exercises: [], durationMin: null, cardio: [], steps: Math.round(5000 + r() * 7000), water: 1500 + Math.round(r() * 8) * 250 };
    const prog = (days - i) / days; // 0 -> 1 ilerleme
    if (type !== 'rest' && i > 0 && r() > 0.13) {
      day.exercises = EXERCISE_PLANS[type].map((pe) => {
        const base = START_W[pe.name] || 30, w = Math.round((base * (1 + 0.16 * prog)) / 2.5) * 2.5;
        const sets = [];
        for (let s = 0; s < pe.sets; s++) sets.push({ reps: pe.repMin + Math.floor(r() * (pe.repMax - pe.repMin + 1)) - s, weight: w });
        return { id: 'e' + n++, name: pe.name, sets, sourcePlanId: pe.id };
      });
      day.durationMin = 55 + Math.round(r() * 20);
    }
    if ((d.getDay() === 2 || d.getDay() === 6 || (d.getDay() === 0 && r() > 0.5)) && r() > 0.2) {
      const t = d.getDay() === 6 ? 'kosu' : d.getDay() === 2 ? 'bisiklet' : 'yurus';
      const dur = t === 'kosu' ? 25 + Math.round(r() * 20) : t === 'bisiklet' ? 30 + Math.round(r() * 25) : 40 + Math.round(r() * 30);
      const lvl = ['h', 'o', 'z'][Math.floor(r() * 3)];
      day.cardio.push({ id: 'c' + n++, type: t, durationMin: dur, distanceKm: t === 'kosu' ? Math.round(dur / 6 * 10) / 10 : null, calories: dur * 8, kcalBasis: 'net', level: lvl });
    }
    if (i % 3 === 0) { day.sleepHours = 6 + Math.round(r() * 4) / 2; }
    if (i < 20 && r() > 0.3) day.nutrition = [{ id: 'n' + n++, name: 'Tavuk ve pirinç', calories: 650, protein: 52, fat: 14, carb: 70 }, { id: 'n' + n++, name: 'Yumurta', calories: 300, protein: 24, fat: 20, carb: 2 }, { id: 'n' + n++, name: 'Yoğurt ve yulaf', calories: 420, protein: 25, fat: 10, carb: 55 }];
    out.days[k] = day;
    if (i % 4 === 0) out.weightLog.push({ id: 'w' + n++, date: k, kg: Math.round((84.5 - 3 * prog + (r() - 0.5) * 0.6) * 10) / 10 });
    if (i % 14 === 0) out.measurements.push({ id: 'm' + n++, date: k, site: 'Bel', valueCm: Math.round((90 - 3 * prog) * 10) / 10 });
  }
  return out;
}
export const EMPTY_STATE = { v: 1, settings: { planSets2: true }, days: {} };
