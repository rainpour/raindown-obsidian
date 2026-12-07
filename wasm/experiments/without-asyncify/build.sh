#!/bin/bash
# A minimal ruby.wasm of stock Ruby 4.0, without gems or the js gem, for timing Ruby itself, from the tarball in rbwasm's
# build folder, which bin/build fetches the first time. With Asyncify, and ASYNCIFY_PATCHES if given, or with eh,
# wasm/patches/jspi's patch, without Asyncify, with pointers spilled unless IDLE is set. Run that with run-jspi.js.
#   wasm/experiments/without-asyncify/build.sh OUT [eh]
# Each is OUT/ruby. Without Asyncify, it needs a Binaryen with --spill-pointers, like version_131, as BINARYEN, and a
# wasi-sdk with LLVM 19 or later, like wasi-sdk 34, as WASI_SDK.
set -e
OUT=$(mkdir -p "$1" && cd "$1" && pwd) MODE=$2
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
B=$ROOT/build/ruby_wasm/build
T=${WASI_SDK:-$B/toolchain/wasi-sdk-24.0}
BASE=$B/x86_64-apple-darwin25/baseruby-4.0
WASMOPT=$B/toolchain/binaryen/bin/wasm-opt
[ -n "$BINARYEN" ] && WASMOPT=$BINARYEN/bin/wasm-opt
EH_FLAGS="" LIBS="" CPPFLAGS="" PATCHES="${ASYNCIFY_PATCHES-}"
if [ "$MODE" = eh ]; then
  [ -n "$BINARYEN" ] || { echo "Set BINARYEN to a Binaryen with --spill-pointers, like version_131" >&2; exit 1; }
  EH_FLAGS="-mllvm -wasm-enable-sjlj -mexception-handling" LIBS="-lsetjmp" CPPFLAGS="-DRB_WASM_EH${IDLE:+ -DRB_WASM_IDLE_GC}"
  PATCHES="$ROOT/wasm/patches/jspi/ruby-4.0-jspi.patch"
fi

rm -rf "$OUT/src" && mkdir -p "$OUT/src"
tar xzf "$B/checkouts/4.0.tar.gz" -C "$OUT/src" --strip-components 1
for patch in $PATCHES; do patch -d "$OUT/src" -p1 -s < "$patch"; done

cd "$OUT"
# Without -g, as Binaryen 131's DWARF handling fails on Ruby's, which leaves the module as it was linked.
"$OUT/src/configure" --host wasm32-wasi --build x86_64-apple-darwin25 --with-static-linked-ext --with-ext=etc \
  --with-baseruby="$BASE/opt/bin/ruby" --with-dump-ast="$BASE/dump_ast" \
  WASMOPT="$WASMOPT" WASI_SDK_PATH="$T" \
  CC="$T/bin/clang" CXX="$T/bin/clang++" LD="$T/bin/clang" AR="$T/bin/llvm-ar" RANLIB="$T/bin/llvm-ranlib" \
  LDFLAGS="-Xlinker --stack-first -Xlinker -z -Xlinker stack-size=16777216 $EH_FLAGS" \
  LIBS="$LIBS" CFLAGS="$EH_FLAGS" cppflags="$CPPFLAGS" \
  XCFLAGS="-DWASM_SETJMP_STACK_BUFFER_SIZE=24576 -DWASM_FIBER_STACK_BUFFER_SIZE=24576 -DWASM_SCAN_STACK_BUFFER_SIZE=24576" \
  "wasmoptflags=-O3 --strip-dwarf --enable-exception-handling --pass-arg=asyncify-ignore-imports" \
  ac_cv_func_fchmod=no ac_cv_func_chmod=no ac_cv_func_realpath=no ac_cv_func_dlopen=no --disable-install-doc \
  > configure.log 2>&1
make -j6 ruby > make.log 2>&1
ls -la ruby
