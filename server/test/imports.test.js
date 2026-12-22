const { test, describe } = require('node:test');
const assert = require('node:assert');
const I = require('../services/imports');

describe('data imports service', () => {
  test('parses Fitdays CSV with quoted values and auto-suggests columns + kg unit', () => {
    const csv = [
      'Time of Measurement,Weight(kg),Body Fat(%),Waist(cm),Note',
      '2026-12-01 07:15:00,82.5,18.4,86.0,"Morning weigh-in, fasted"',
      '2026-12-02 07:10:00,82.1,18.2,85.8,"After run"'
    ].join('\n');
    const parsed = I.parseCsv(csv);
    assert.strictEqual(parsed.headers.length, 5);
    assert.strictEqual(parsed.rows.length, 2);
    assert.strictEqual(parsed.rows[0].Note, 'Morning weigh-in, fasted');

    const map = I.suggestMapping(parsed.headers, 'fitdays_csv');
    assert.strictEqual(map.date, 'Time of Measurement');
    assert.strictEqual(map.weight, 'Weight(kg)');
    assert.strictEqual(map.weightUnit, 'kg');
    assert.strictEqual(map.bodyFatPct, 'Body Fat(%)');
    assert.strictEqual(map.waist, 'Waist(cm)');
    assert.strictEqual(map.measureUnit, 'cm');
  });

  test('normalizes ISO, slash, and US dates', () => {
    assert.strictEqual(I.normalizeDate('2026-12-05 08:30:00'), '2026-12-05');
    assert.strictEqual(I.normalizeDate('2026/1/9'), '2026-01-09');
    assert.strictEqual(I.normalizeDate('12/21/2026'), '2026-12-21');
    assert.strictEqual(I.normalizeDate('not a date'), null);
  });

  test('parses Apple Health export.xml weights, body fat %, and EGYM/cardio workouts', () => {
    const xml = `
      <HealthData>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="181.4" startDate="2026-12-10 07:00:00 -0500"/>
        <Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" value="80.0" startDate="2026-12-11 07:00:00 -0500"/>
        <Record type="HKQuantityTypeIdentifierBodyFatPercentage" unit="%" value="0.175" startDate="2026-12-10 07:00:00 -0500"/>
        <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="45" totalEnergyBurned="320" sourceName="EGYM Fitness" startDate="2026-12-10 17:00:00 -0500" endDate="2026-12-10 17:45:00 -0500"/>
        <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" totalEnergyBurned="360" totalDistance="3.1" totalDistanceUnit="mi" sourceName="YMCA Cardio" startDate="2026-12-11 18:00:00 -0500" endDate="2026-12-11 18:30:00 -0500"/>
      </HealthData>
    `;
    const out = I.parseAppleHealthXml(xml);
    assert.strictEqual(out.weights.length, 2);
    assert.strictEqual(out.weights[0].weight, 181.4);
    assert.strictEqual(out.weights[1].weight, 176.4); // 80 kg -> 176.4 lb
    assert.strictEqual(out.bodyMetrics.length, 1);
    assert.strictEqual(out.bodyMetrics[0].bodyFatPct, 17.5);
    assert.strictEqual(out.workouts.length, 2);
    assert.strictEqual(out.workouts[0].app, 'EGYM Fitness');
    assert.strictEqual(out.workouts[1].distanceM, 4989); // 3.1 mi in meters
    // Deterministic de-duplication ID
    const out2 = I.parseAppleHealthXml(xml);
    assert.strictEqual(out.workouts[0].externalId, out2.workouts[0].externalId);
  });
});
