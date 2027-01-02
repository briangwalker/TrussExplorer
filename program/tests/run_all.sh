#!/usr/bin/env bash
# Every check in one command (TE-002). Run from anywhere:
#   bash tests/run_all.sh                 # build + all tests
#   bash tests/run_all.sh --slow          # also the huge-space time-limited run (t71, ~1 min)
#   bash tests/run_all.sh --published page.html   # also compare the build with a saved copy of the live page
#   bash tests/run_all.sh --part 1/2      # the build, the syntax check and only part 1 of 2's suites (RMA-49; parts below)
#   bash tests/run_all.sh --part bench    # the build, the syntax check and only the gallery test bench (UIE-21, TE-B-1395)
# Exit code 0 = all green. Lines marked KNOWN have an open ticket and don't fail the run.
set -u
here="$(cd "$(dirname "$0")" && pwd)"; root="$(dirname "$here")"
slow=""; pub=""; part=""
while [ $# -gt 0 ]; do case "$1" in --slow) slow="--slow";; --published) pub="$2"; shift;; --part) part="${2:-?}"; shift;; esac; shift; done

# --part N/M (RMA-49, TE-B-1323): run the build, the syntax check and only part N's suites, so CI can run run-all as M jobs
# side by side. Every part builds its own page; no suite reads a file another suite wrote (checked on 5851c56). The parts are
# fixed lists of suites, not a hash, balanced by the suite times in tests/bench/README.md (2026-12-05: 1/2 26 min, 2/2 25;
# 1/3 19, 2/3 17, 3/3 16). The 3-part lists were balanced again on 2026-12-23 by the suite times in CI's own logs, because 3/3
# had reached 54 of its 60 minutes, on 2026-12-24, because 1/3 had reached 53, and 57 with ui/scene.mjs (#848), and on
# 2026-12-25, because 3/3 had reached 58 while 2/3 took 29 (#879): pip, groupstart and filebad moved from 3/3 to 2/3.
# On 2026-12-26 3/3 had reached 54 again (#917), with 1/3 at 39: lookfrom and valueeditor moved from 3/3 to 1/3.
# scene.mjs is named before it lands; a name with no file runs nothing.
# On 2026-12-26 1/3 was cancelled at 60 minutes on 32e5677 with nothing wrong in the code. The three parts together take 129 to
# 151 minutes, so on a slow runner no way of dividing them by three leaves room. CI and the deploy now run FOUR parts (1/4 to
# 4/4), divided by the suite times in CI's logs of four runs that day. The 2- and 3-part lists stay as they were.
# On 2027-01-02 1/4 had reached 56 of its 60 minutes (d264995) while 2/4 and 3/4 took 33 and 34: lookfrom moved from 1/4 to 2/4 and
# valueeditor from 1/4 to 3/4.
# A file added to tests/ui/ that no list of that split names runs in the LAST part (2/2, 3/3, 4/4); move it into a list when the
# times say so. No --part: every suite, in the same order as always.
parts() { case "$1" in
  1/2) echo "node cmp ui/smoke.mjs ui/saving.mjs ui/documents.mjs ui/files.mjs ui/shell.mjs ui/regressions.mjs";;
  2/2) echo "ui/autoname.mjs ui/bigsweep.mjs ui/c3fit.mjs ui/chartstates.mjs ui/csp.mjs ui/darkmode.mjs ui/docsdialog.mjs \
       ui/drawing.mjs ui/filebad.mjs ui/gallery.mjs ui/gridedit.mjs ui/inputs.mjs ui/keylevels.mjs ui/limitsboxes.mjs \
       ui/lookfrom.mjs ui/members.mjs ui/memberstab.mjs ui/memsticks.mjs ui/noresult.mjs ui/ntruss.mjs \
       ui/ogunlock.mjs ui/pickload.mjs ui/pieces.mjs ui/pip.mjs ui/reloadstate.mjs ui/reportbug.mjs ui/resdraw.mjs \
       ui/savedclamp.mjs ui/scene.mjs ui/sheets.mjs ui/sweep-state.mjs ui/sweepbar.mjs ui/sweeplimits.mjs ui/tabicon.mjs \
       ui/theme-meaning.mjs ui/undotoast.mjs ui/valueeditor.mjs ui/viewswitch.mjs";;
  1/3) echo "node cmp ui/smoke.mjs ui/documents.mjs ui/shell.mjs ui/inputs.mjs ui/memberstab.mjs ui/scene.mjs \
       ui/lookfrom.mjs ui/valueeditor.mjs";;
  2/3) echo "ui/saving.mjs ui/files.mjs ui/regressions.mjs ui/reloadstate.mjs ui/sweep-state.mjs ui/sweepbar.mjs \
       ui/undotoast.mjs ui/pip.mjs ui/groupstart.mjs ui/filebad.mjs";;
  3/3) echo "ui/autoname.mjs ui/bigsweep.mjs ui/c3fit.mjs ui/chartstates.mjs ui/csp.mjs ui/darkmode.mjs ui/docsdialog.mjs \
       ui/drawing.mjs ui/gallery.mjs ui/gridedit.mjs ui/keylevels.mjs ui/limitsboxes.mjs \
       ui/members.mjs ui/memsticks.mjs ui/noresult.mjs ui/ntruss.mjs ui/ogunlock.mjs \
       ui/pickload.mjs ui/pieces.mjs ui/reportbug.mjs ui/resdraw.mjs ui/restless.mjs ui/savedclamp.mjs \
       ui/sheets.mjs ui/sweeplimits.mjs ui/tabicon.mjs ui/theme-meaning.mjs \
       ui/viewswitch.mjs";;
  1/4) echo "node cmp ui/smoke.mjs ui/saving.mjs ui/documents.mjs ui/shell.mjs ui/inputs.mjs";;
  2/4) echo "ui/files.mjs ui/regressions.mjs ui/reloadstate.mjs ui/sweep-state.mjs ui/sweepbar.mjs ui/pip.mjs ui/lookfrom.mjs";;
  3/4) echo "ui/memberstab.mjs ui/scene.mjs ui/undotoast.mjs ui/groupstart.mjs ui/filebad.mjs ui/sweeplimits.mjs \
       ui/chartstates.mjs ui/docsdialog.mjs ui/keylevels.mjs ui/valueeditor.mjs";;
  4/4) echo "ui/autoname.mjs ui/bigsweep.mjs ui/c3fit.mjs ui/csp.mjs ui/darkmode.mjs ui/drawing.mjs ui/gallery.mjs \
       ui/gridedit.mjs ui/limitsboxes.mjs ui/members.mjs ui/memsticks.mjs ui/noresult.mjs ui/ntruss.mjs ui/ogunlock.mjs \
       ui/pickload.mjs ui/pieces.mjs ui/reportbug.mjs ui/resdraw.mjs ui/restless.mjs ui/savedclamp.mjs ui/sheets.mjs \
       ui/tabicon.mjs ui/theme-meaning.mjs ui/viewswitch.mjs";;
  bench) echo "ui/bench.mjs";;
  *) return 1;; esac; }
# The gallery test bench (UIE-21, TE-B-1395) is its own part, never inside a part that always runs (Architecture Lead,
# TE-B-1313: the 60-minute limit): no N/M part runs it, only --part bench and a run with no --part (every suite).
if [ -n "$part" ] && ! parts "$part" > /dev/null; then echo "run_all.sh: unknown part '$part' (known: 1/2 2/2 1/3 2/3 3/3 1/4 2/4 3/4 4/4 bench)" >&2; exit 2; fi
in_part() {   # $1 = a suite: node, cmp, or ui/<file>.mjs
  [ -z "$part" ] && return 0
  [ "$part" = bench ] && { [ "$1" = ui/bench.mjs ]; return; }
  [ "$1" = ui/bench.mjs ] && return 1
  case " $(parts "$part") " in *" $1 "*) return 0;; esac
  local n="${part%/*}" m="${part#*/}" k
  for k in $(seq 1 "$m"); do case " $(parts "$k/$m") " in *" $1 "*) return 1;; esac; done
  [ "$n" = "$m" ]   # named in no list of this split: the last part
}

fail=0; step() { printf '\n=== %s ===\n' "$1"; }
mark() { if [ "$1" -ne 0 ]; then fail=1; echo ">>> FAILED: $2"; fi; }

step "build twice: the page must come out byte-identical (index.html isn't committed on balsaPixel-1.0, TE-B-018)"
first="$(mktemp)"
python3 "$root/build.py"; r1=$?; cp "$root/index.html" "$first" 2>/dev/null || : > "$first"
python3 "$root/build.py" > /dev/null; r2=$?; mark $((r1 + r2)) "build.py"
if cmp -s "$first" "$root/index.html"; then echo "two builds identical ($(wc -c < "$root/index.html") bytes)"; else mark 1 "build.py is not deterministic: two builds differ"; fi
rm -f "$first"

if [ -n "$pub" ]; then
  step "build vs the published page"
  python3 - "$root/index.html" "$pub" <<'EOF'; mark $? "published-page compare"
import sys
built, pub = (open(f, encoding='utf-8').read() for f in sys.argv[1:3])
# the artifact service wraps the page (<!doctype>...<body>\n ... \n</body></html>) when it publishes
s = pub.find('<body>\n'); inner = pub[s + 7:] if s >= 0 else pub
if inner.endswith('\n</body></html>'): inner = inner[:-len('\n</body></html>')]
print('identical inside the publish wrapper' if inner == built else 'DIFFERENT'); sys.exit(inner != built)
EOF
fi

step "syntax"
# every module in src/, so a new file needs no edit here (#109, TE-B-018)
ok=0; for f in "$root"/src/*.js; do node --check "$f" || ok=1; done
# a folder of parts (src/app/NN-*.js, #109) only parses once joined: check the joined text
for d in "$root"/src/*/; do [ -n "$(ls "$d"*.js 2>/dev/null)" ] || continue; j="$(mktemp --suffix=.js)"; cat "$d"*.js > "$j"; node --check "$j" || { ok=1; echo "in the parts of $d"; }; rm -f "$j"; done; mark $ok "syntax"; [ $ok -eq 0 ] && echo "all modules parse"

if in_part node; then
step "node: every tests/*.test.js (solver audit, v58 regressions, sampler, file formats ...)"
node --test "$here"/*.test.js 2>&1 | grep -aE '^not ok|^# (tests|pass|fail)|changed since v58|error:'
node --test "$here"/*.test.js >/dev/null 2>&1; mark $? "node tests"
fi

if in_part cmp; then
step "cmp.py: member forces vs the course script"
python3 "$here/cmp.py" > /tmp/te-cmp.out 2>&1; r=$?; grep -E 'WORST|PASS|FAIL|KNOWN|SKIP|  ' /tmp/te-cmp.out | grep -v ' maxdF 0.000' ; mark $r "cmp.py"
fi

if in_part ui/smoke.mjs; then
step "browser: smoke"
node "$here/ui/smoke.mjs" 2>&1 | grep -aEv '^ok |saved summary'; mark ${PIPESTATUS[0]} "UI smoke"
fi

if in_part ui/saving.mjs; then
step "browser: saving, every view and full-screen mode"
node "$here/ui/saving.mjs" 2>&1 | grep -aEv '^ok '; mark ${PIPESTATUS[0]} "UI saving"
fi

if in_part ui/documents.mjs; then
step "browser: build documents print completely"
node "$here/ui/documents.mjs" 2>&1 | grep -aEv '^ok '; mark ${PIPESTATUS[0]} "UI documents"
fi

if in_part ui/files.mjs; then
step "browser: opening files"
node "$here/ui/files.mjs" 2>&1 | grep -aEv '^ok '; mark ${PIPESTATUS[0]} "UI files"
fi

if in_part ui/shell.mjs; then
step "browser: balsaPixel window layout and themes"
node "$here/ui/shell.mjs" 2>&1 | grep -aEv '^ok '; mark ${PIPESTATUS[0]} "UI shell"
fi

if in_part ui/regressions.mjs; then
step "browser: v51-v58 regressions $slow"
node "$here/ui/regressions.mjs" $slow 2>&1 | grep -aEv '^ok |^-- |^$'; mark ${PIPESTATUS[0]} "UI regressions"
fi

# any other browser test in tests/ui/ (a new *.mjs there runs without editing this file; harness.mjs is the shared helper)
for t in "$here"/ui/*.mjs; do
  case "$(basename "$t")" in harness.mjs|smoke.mjs|saving.mjs|documents.mjs|files.mjs|shell.mjs|regressions.mjs) continue;; esac
  in_part "ui/$(basename "$t")" || continue
  step "browser: $(basename "$t" .mjs)"
  node "$t" 2>&1 | grep -aEv '^ok '; mark ${PIPESTATUS[0]} "UI $(basename "$t" .mjs)"
done

step "RESULT"
[ -n "$part" ] && echo "part $part of the suites (tests/ui files no list names run in the last part)"
if [ $fail -eq 0 ]; then echo "ALL GREEN"; else echo "SOMETHING FAILED (see >>> lines)"; fi
exit $fail
