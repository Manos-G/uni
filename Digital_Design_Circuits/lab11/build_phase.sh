#!/bin/bash
# Build one lab11 phase from the command line with ISE 14.7.
# Usage: ./build_phase.sh 4   ->   phase4/build/ and phase4/phase4.bit
# Uses the same XST/bitgen settings as the ISE project in phase1/phase1/
# and the accslow core generated there.
N=$1
[ -z "$N" ] && { echo "usage: $0 <phase number>"; exit 1; }

LAB=$(builtin cd "$(dirname "$0")" && pwd)
SRC=$LAB/phase$N
ISEPRJ=$LAB/phase1/phase1
CORE=$ISEPRJ/ipcore_dir
OUT=$SRC/build
PART=xc3s200-ft256-4

XIL=/home/manos/Xilinx/14.7/ISE_DS
source $XIL/settings64.sh $XIL > /dev/null
set -e

mkdir -p "$OUT/xst/projnav.tmp"
builtin cd "$OUT"

# source list: core wrapper first, top.vhd last
{
  echo "vhdl work \"$CORE/accslow.vhd\""
  for f in "$SRC"/*.vhd; do
    [ "$(basename "$f")" = top.vhd ] || echo "vhdl work \"$f\""
  done
  echo "vhdl work \"$SRC/top.vhd\""
} > top.prj

# same XST options as the ISE project, with the core path made absolute
sed "s|-sd {\"ipcore_dir\"  }|-sd {\"$CORE\"}|" "$ISEPRJ/top.xst" > top.xst

echo "== xst";      xst -intstyle silent -ifn top.xst -ofn top.syr
echo "== ngdbuild"; ngdbuild -intstyle silent -dd _ngo -sd "$CORE" -nt timestamp \
                      -uc "$SRC/top.ucf" -p $PART top.ngc top.ngd
echo "== map";      map -intstyle silent -p $PART -cm area -ir off -pr off -c 100 \
                      -o top_map.ncd top.ngd top.pcf
echo "== par";      par -w -intstyle silent -ol high -t 1 top_map.ncd top.ncd top.pcf
echo "== trce";     trce -intstyle silent -v 3 -s 4 -n 3 -fastpaths -o top.twr top.ncd top.pcf
echo "== bitgen";   bitgen -intstyle silent -f "$ISEPRJ/top.ut" top.ncd

cp top.bit "$SRC/phase$N.bit"
echo "== done: $SRC/phase$N.bit"
