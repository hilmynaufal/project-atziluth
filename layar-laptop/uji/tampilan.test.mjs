import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bacaTampilan, opsiTepi } from '../src/tampilan.mjs';

test('bacaTampilan: bawaan efek + sedang; nilai rusak atau asing diabaikan', () => {
  assert.deepEqual(bacaTampilan({}), { tampilan: 'efek', intensitas: 'sedang' });
  assert.deepEqual(bacaTampilan(null), { tampilan: 'efek', intensitas: 'sedang' });
  assert.deepEqual(bacaTampilan({ tampilan: 'takeover', intensitas: 'tinggi' }), { tampilan: 'takeover', intensitas: 'tinggi' });
  assert.deepEqual(bacaTampilan({ tampilan: 'toString', intensitas: 5 }), { tampilan: 'efek', intensitas: 'sedang' });
  assert.deepEqual(bacaTampilan({ tampilan: 'maskot', intensitas: 'rendah' }), { tampilan: 'maskot', intensitas: 'rendah' });
});

test('opsiTepi: mode maskot atau pintasan darurat mematikan jendela tepi', () => {
  assert.deepEqual(opsiTepi({ tampilan: 'efek', intensitas: 'tinggi' }, false), { boleh: true, tampilan: 'efek', intensitas: 1 });
  assert.equal(opsiTepi({ tampilan: 'maskot', intensitas: 'sedang' }, false).boleh, false);
  assert.equal(opsiTepi({ tampilan: 'takeover', intensitas: 'sedang' }, true).boleh, false);
});
