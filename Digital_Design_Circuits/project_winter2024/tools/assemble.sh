#!/bin/bash
# Assemble a PicoBlaze program with the original KCPSM3.EXE (DOS) in headless dosbox.
# Usage: tools/assemble.sh path/to/prog.psm   (name must be <= 8 chars, DOS limit)
# Output: prog.vhd (program ROM) next to the .psm, plus prog.hex (for the simulator),
#         prog.log / prog.fmt. On failure the assembler's error message is printed.
set -euo pipefail

psm=$(realpath "$1")
name=$(basename "$psm" .psm)
dir=$(dirname "$psm")
here=$(dirname "$(realpath "$0")")

if [ ${#name} -gt 8 ]; then echo "error: '$name' is longer than 8 characters (DOS limit)" >&2; exit 1; fi

# tools/PicoBlaze/ is git-ignored: extract it from the tracked zip on first use
if [ ! -f "$here/PicoBlaze/KCPSM3.EXE" ]; then
  unzip -oq "$here/../PicoBlaze.zip" -d "$here/PicoBlaze"
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$here/PicoBlaze/KCPSM3.EXE" "$here/PicoBlaze/ROM_form.vhd" \
   "$here/PicoBlaze/ROM_form.v" "$here/PicoBlaze/ROM_form.coe" "$work/"
cp "$psm" "$work/$name.psm"

SDL_VIDEODRIVER=dummy SDL_AUDIODRIVER=dummy timeout 60 dosbox -noconsole \
  -c "mount c $work" -c "c:" -c "KCPSM3.EXE $name.psm > OUT.TXT" -c "exit" >/dev/null 2>&1

up=${name^^}
if ! grep -q "KCPSM3 successful" "$work/OUT.TXT"; then
  cat "$work/OUT.TXT" >&2
  echo "error: assembly failed" >&2
  exit 1
fi

cp "$work/$up.VHD" "$dir/$name.vhd"
cp "$work/$up.LOG" "$dir/$name.log"
cp "$work/$up.FMT" "$dir/$name.fmt"
cp "$work/$up.HEX" "$dir/$name.hex"   # program image for tools/sim/pbsim.html
echo "ok: $dir/$name.vhd"
