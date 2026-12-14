import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_ZONES } from '../src/components/landing/demoZones';
import { canAccessTab, getDefaultTabForRole } from '../src/services/authService';

test('Cada perfil tiene acceso a su pantalla inicial', () => {
  for (const role of ['superadmin', 'admin', 'cliente'] as const) {
    assert.equal(canAccessTab(role, getDefaultTabForRole(role)), true);
  }
  assert.equal(getDefaultTabForRole('superadmin'), 'platform');
});

for (const zone of DEMO_ZONES) {
  test('La demostración coincide con las lecturas de ' + zone.name, () => {
    const [low, high] = zone.rangeTemp.match(/\d+/g)!.map(Number);
    const [dry, wet] = zone.rangeHum.match(/\d+/g)!.map(Number);
    for (const series of [zone.seriesNormal, zone.seriesAlert]) {
      assert.deepEqual(series.map(p => p.time), ['08:00','10:00','12:00','14:00','16:00','18:00']);
      const {temp, hum} = series[3];
      if (series === zone.seriesAlert) {
        assert.ok(temp > high && (hum < dry || hum > wet));
      } else {
        assert.ok(temp >= low && temp <= high && hum >= dry && hum <= wet);
      }
    }
  });
}
