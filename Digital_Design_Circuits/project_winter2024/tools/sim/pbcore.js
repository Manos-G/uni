// pbcore.js - PicoBlaze (KCPSM3) instruction-set simulator core.
// Runs the 1024 x 18-bit program the real KCPSM3 assembler writes to <prog>.hex.
// Encodings and flag behaviour from UG129 Appendix C/D. Works in the browser and in node.
//
//   const cpu = new PicoBlaze(rom, { input: port => value, output: (port, value) => {} });
//   cpu.run(1000);   // execute up to 1000 instructions (each = 2 clock cycles)

(function (root) {
  'use strict';

  // 6-bit opcode = instruction bits 17..12
  const OP = {
    LOAD_K: 0x00, LOAD_Y: 0x01, INPUT_P: 0x04, INPUT_Y: 0x05, FETCH_S: 0x06, FETCH_Y: 0x07,
    AND_K: 0x0A, AND_Y: 0x0B, OR_K: 0x0C, OR_Y: 0x0D, XOR_K: 0x0E, XOR_Y: 0x0F,
    TEST_K: 0x12, TEST_Y: 0x13, COMPARE_K: 0x14, COMPARE_Y: 0x15,
    ADD_K: 0x18, ADD_Y: 0x19, ADDCY_K: 0x1A, ADDCY_Y: 0x1B,
    SUB_K: 0x1C, SUB_Y: 0x1D, SUBCY_K: 0x1E, SUBCY_Y: 0x1F,
    SHIFT: 0x20, RETURN: 0x2A, RETURN_C: 0x2B, OUTPUT_P: 0x2C, OUTPUT_Y: 0x2D,
    STORE_S: 0x2E, STORE_Y: 0x2F, CALL: 0x30, CALL_C: 0x31, JUMP: 0x34, JUMP_C: 0x35,
    RETURNI: 0x38, INTEN: 0x3C,
  };
  const STACK_DEPTH = 31;
  const CLOCK_HZ = 50e6, CLOCKS_PER_INSTR = 2;

  function parity8(v) { v ^= v >> 4; v ^= v >> 2; v ^= v >> 1; return v & 1; }

  function parseHex(text) {
    const rom = new Uint32Array(1024);
    const lines = text.split(/\r?\n/).map(s => s.trim()).filter(s => s.length);
    if (!lines.length) throw new Error('empty .hex file');
    lines.forEach((l, i) => {
      if (i >= 1024) return;
      if (!/^[0-9A-Fa-f]{5}$/.test(l)) throw new Error(`.hex line ${i + 1}: "${l}" is not a 5-digit instruction`);
      rom[i] = parseInt(l, 16) & 0x3FFFF;
    });
    return rom;
  }

  class PicoBlaze {
    constructor(rom, io) {
      this.rom = rom;
      this.io = io || {};
      this.reset();
    }

    reset() {
      this.s = new Uint8Array(16);
      this.ram = new Uint8Array(64);
      this.stack = new Uint16Array(STACK_DEPTH);
      this.sp = 0;          // number of entries in use (wraps like the hardware)
      this.pc = 0;
      this.z = 0; this.c = 0;
      this.ie = 0;          // interrupt enable (no interrupt source is modelled)
      this.cycles = 0;      // instructions executed
      this.error = null;    // set on an invalid instruction; run() stops
      this.halted = false;
    }

    get simSeconds() { return this.cycles * CLOCKS_PER_INSTR / CLOCK_HZ; }

    push(addr) { this.stack[this.sp % STACK_DEPTH] = addr; this.sp++; }
    pop() { this.sp = (this.sp + STACK_DEPTH - 1) % STACK_DEPTH; return this.stack[this.sp % STACK_DEPTH]; }

    cond(code) { // bits 11..10: 00 Z, 01 NZ, 10 C, 11 NC
      switch (code) { case 0: return this.z; case 1: return !this.z; case 2: return this.c; default: return !this.c; }
    }

    // Execute up to n instructions; returns how many ran.
    run(n) {
      const rom = this.rom, s = this.s, ram = this.ram, io = this.io;
      const input = io.input || (() => 0), output = io.output || (() => {});
      const base = this.cycles;   // keep cycles exact during OUTPUT callbacks (for timestamps)
      let pc = this.pc, z = this.z, c = this.c, i = 0;
      for (; i < n; i++) {
        const ins = rom[pc];
        const op = ins >>> 12, x = (ins >>> 8) & 15, y = (ins >>> 4) & 15, k = ins & 0xFF;
        let next = (pc + 1) & 0x3FF, r;
        switch (op) {
          case OP.LOAD_K: s[x] = k; break;
          case OP.LOAD_Y: s[x] = s[y]; break;
          case OP.INPUT_P: s[x] = input(k) & 0xFF; break;
          case OP.INPUT_Y: s[x] = input(s[y]) & 0xFF; break;
          case OP.FETCH_S: s[x] = ram[k & 0x3F]; break;
          case OP.FETCH_Y: s[x] = ram[s[y] & 0x3F]; break;
          case OP.STORE_S: ram[k & 0x3F] = s[x]; break;
          case OP.STORE_Y: ram[s[y] & 0x3F] = s[x]; break;
          case OP.OUTPUT_P: this.pc = pc; this.cycles = base + i; output(k, s[x]); break;
          case OP.OUTPUT_Y: this.pc = pc; this.cycles = base + i; output(s[y], s[x]); break;
          case OP.AND_K: case OP.AND_Y: r = s[x] & (op & 1 ? s[y] : k); s[x] = r; z = +(r === 0); c = 0; break;
          case OP.OR_K: case OP.OR_Y: r = s[x] | (op & 1 ? s[y] : k); s[x] = r; z = +(r === 0); c = 0; break;
          case OP.XOR_K: case OP.XOR_Y: r = s[x] ^ (op & 1 ? s[y] : k); s[x] = r; z = +(r === 0); c = 0; break;
          case OP.TEST_K: case OP.TEST_Y: r = s[x] & (op & 1 ? s[y] : k); z = +(r === 0); c = parity8(r); break;
          case OP.COMPARE_K: case OP.COMPARE_Y: r = s[x] - (op & 1 ? s[y] : k); z = +(r === 0); c = +(r < 0); break;
          case OP.ADD_K: case OP.ADD_Y: r = s[x] + (op & 1 ? s[y] : k); s[x] = r; c = r >> 8; z = +((r & 0xFF) === 0); break;
          case OP.ADDCY_K: case OP.ADDCY_Y: r = s[x] + (op & 1 ? s[y] : k) + c; s[x] = r; c = r >> 8; z = +((r & 0xFF) === 0); break;
          case OP.SUB_K: case OP.SUB_Y: r = s[x] - (op & 1 ? s[y] : k); s[x] = r; c = +(r < 0); z = +((r & 0xFF) === 0); break;
          case OP.SUBCY_K: case OP.SUBCY_Y: r = s[x] - (op & 1 ? s[y] : k) - c; s[x] = r; c = +(r < 0); z = +((r & 0xFF) === 0); break;
          case OP.SHIFT: {
            const v = s[x], f = ins & 0xF;
            switch (f) {
              case 0x6: r = (v << 1) & 0xFF; c = v >> 7; break;            // SL0
              case 0x7: r = ((v << 1) | 1) & 0xFF; c = v >> 7; break;      // SL1
              case 0x4: r = ((v << 1) | (v & 1)) & 0xFF; c = v >> 7; break; // SLX
              case 0x0: r = ((v << 1) | c) & 0xFF; c = v >> 7; break;      // SLA
              case 0x2: r = ((v << 1) | (v >> 7)) & 0xFF; c = v >> 7; break; // RL
              case 0xE: r = v >> 1; c = v & 1; break;                      // SR0
              case 0xF: r = (v >> 1) | 0x80; c = v & 1; break;             // SR1
              case 0xA: r = (v >> 1) | (v & 0x80); c = v & 1; break;       // SRX
              case 0x8: r = (v >> 1) | (c << 7); c = v & 1; break;         // SRA
              case 0xC: r = (v >> 1) | ((v & 1) << 7); c = v & 1; break;   // RR
              default: this.error = `invalid shift code at ${hex3(pc)}: ${hex5(ins)}`; break;
            }
            if (this.error) break;
            s[x] = r; z = +(r === 0); break;
          }
          case OP.JUMP: next = ins & 0x3FF; break;
          case OP.JUMP_C: this.z = z; this.c = c; if (this.cond((ins >> 10) & 3)) next = ins & 0x3FF; break;
          case OP.CALL: this.push(next); next = ins & 0x3FF; break;
          case OP.CALL_C: this.z = z; this.c = c; if (this.cond((ins >> 10) & 3)) { this.push(next); next = ins & 0x3FF; } break;
          case OP.RETURN: next = this.pop(); break;
          case OP.RETURN_C: this.z = z; this.c = c; if (this.cond((ins >> 10) & 3)) next = this.pop(); break;
          case OP.RETURNI: next = this.pop(); this.ie = ins & 1; break;
          case OP.INTEN: this.ie = ins & 1; break;
          default: this.error = `invalid instruction at ${hex3(pc)}: ${hex5(ins)}`;
        }
        if (this.error) break;
        pc = next;
      }
      this.pc = pc; this.z = z; this.c = c; this.cycles = base + i;
      return i;
    }
  }

  function hex2(v) { return v.toString(16).toUpperCase().padStart(2, '0'); }
  function hex3(v) { return v.toString(16).toUpperCase().padStart(3, '0'); }
  function hex5(v) { return v.toString(16).toUpperCase().padStart(5, '0'); }

  // Disassembler (for the UI's "next instruction" line)
  const SHIFT_NAMES = { 0x6: 'SL0', 0x7: 'SL1', 0x4: 'SLX', 0x0: 'SLA', 0x2: 'RL', 0xE: 'SR0', 0xF: 'SR1', 0xA: 'SRX', 0x8: 'SRA', 0xC: 'RR' };
  const ALU = { 0x00: 'LOAD', 0x0A: 'AND', 0x0C: 'OR', 0x0E: 'XOR', 0x12: 'TEST', 0x14: 'COMPARE', 0x18: 'ADD', 0x1A: 'ADDCY', 0x1C: 'SUB', 0x1E: 'SUBCY' };
  const CONDS = ['Z', 'NZ', 'C', 'NC'];
  function disasm(ins) {
    const op = ins >>> 12, x = 's' + ((ins >>> 8) & 15).toString(16).toUpperCase(),
      y = 's' + ((ins >>> 4) & 15).toString(16).toUpperCase(), k = hex2(ins & 0xFF), a = hex3(ins & 0x3FF),
      cc = CONDS[(ins >> 10) & 3];
    if (ALU[op & 0x3E] !== undefined) return `${ALU[op & 0x3E]} ${x}, ${op & 1 ? y : k}`;
    switch (op) {
      case OP.INPUT_P: return `INPUT ${x}, ${k}`;
      case OP.INPUT_Y: return `INPUT ${x}, (${y})`;
      case OP.OUTPUT_P: return `OUTPUT ${x}, ${k}`;
      case OP.OUTPUT_Y: return `OUTPUT ${x}, (${y})`;
      case OP.FETCH_S: return `FETCH ${x}, ${hex2(ins & 0x3F)}`;
      case OP.FETCH_Y: return `FETCH ${x}, (${y})`;
      case OP.STORE_S: return `STORE ${x}, ${hex2(ins & 0x3F)}`;
      case OP.STORE_Y: return `STORE ${x}, (${y})`;
      case OP.SHIFT: return `${SHIFT_NAMES[ins & 0xF] || '???'} ${x}`;
      case OP.JUMP: return `JUMP ${a}`;
      case OP.JUMP_C: return `JUMP ${cc}, ${a}`;
      case OP.CALL: return `CALL ${a}`;
      case OP.CALL_C: return `CALL ${cc}, ${a}`;
      case OP.RETURN: return 'RETURN';
      case OP.RETURN_C: return `RETURN ${cc}`;
      case OP.RETURNI: return ins & 1 ? 'RETURNI ENABLE' : 'RETURNI DISABLE';
      case OP.INTEN: return ins & 1 ? 'ENABLE INTERRUPT' : 'DISABLE INTERRUPT';
    }
    return `??? (${hex5(ins)})`;
  }

  const api = { PicoBlaze, parseHex, disasm, CLOCK_HZ, CLOCKS_PER_INSTR, hex2, hex3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PB = api;
})(this);
