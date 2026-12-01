// test_core.js - run isatest.hex (assembled by the real KCPSM3) on pbcore.js and
// compare every OUTPUT with the hand-computed values in isatest.psm.
// Usage: node tools/sim/test_core.js        (after tools/assemble.sh tools/sim/isatest.psm)
'use strict';
const fs = require('fs');
const path = require('path');
const { PicoBlaze, parseHex } = require('./pbcore.js');

const rom = parseHex(fs.readFileSync(path.join(__dirname, 'isatest.hex'), 'utf8'));
const writes = [];
const cpu = new PicoBlaze(rom, {
  input: port => (port + 1) & 0xFF,
  output: (port, value) => writes.push([port, value]),
});

const O = 0x80, F = 0x81;
const expected = [
  [O, 0x10], [O, 0x01], [F, 0x00], [F, 0x03],                 // ADD / ADDCY
  [O, 0xFE], [O, 0x0F], [F, 0x00], [O, 0xFF], [F, 0x01],      // SUB / SUBCY
  [F, 0x02], [F, 0x01], [O, 0x42],                            // COMPARE
  [O, 0x10], [F, 0x00], [O, 0x1F], [F, 0x02],                 // AND / OR / XOR
  [F, 0x00], [F, 0x01], [F, 0x02],                            // TEST (parity)
  [O, 0x02], [O, 0x05], [O, 0x0B], [O, 0x01], [O, 0x03],      // SL0 SL1 SLX RL SLA
  [O, 0x01], [O, 0x80], [O, 0xC0], [O, 0xE0], [O, 0x80],      // SR0 SRA SRX SR1 RR
  [F, 0x03],                                                  // SR0 -> 0, Z and C
  [O, 0x5A], [O, 0x22], [0x33, 0x33], [O, 0x08], [O, 0x11],   // scratchpad, indirect I/O
  [O, 0xAA], [O, 0xBB], [O, 0xCC], [0xFE, 0x77],              // CALL/RETURN, done
];

cpu.run(10000);
const h = v => v.toString(16).toUpperCase().padStart(2, '0');
let bad = 0;
const n = Math.max(writes.length, expected.length);
for (let i = 0; i < n; i++) {
  const got = writes[i], exp = expected[i];
  const ok = got && exp && got[0] === exp[0] && got[1] === exp[1];
  if (!ok) {
    bad++;
    console.log(`#${i}: expected ${exp ? h(exp[0]) + '<-' + h(exp[1]) : '(nothing)'}, got ${got ? h(got[0]) + '<-' + h(got[1]) : '(nothing)'}`);
  }
}
if (cpu.error) { console.log('cpu error:', cpu.error); bad++; }
console.log(bad ? `FAIL: ${bad} mismatches` : `PASS: all ${expected.length} outputs match`);
process.exit(bad ? 1 : 0);
