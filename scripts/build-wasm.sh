#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

TARGET="wasm32-unknown-unknown"
WASM_OUT="$ROOT_DIR/dist/cairnfall_sim.wasm"

if ! rustc --print sysroot >/dev/null 2>&1; then
  echo "Error: rustc is not installed." >&2
  exit 1
fi

SYSROOT="$(rustc --print sysroot)"
if [ ! -d "$SYSROOT/lib/rustlib/$TARGET" ]; then
  echo "Missing Rust WASM target ($TARGET) in $SYSROOT/lib/rustlib/." >&2
  echo "Install it with:" >&2
  echo "  Arch Linux: sudo pacman -S rust-wasm" >&2
  echo "  rustup:     rustup target add wasm32-unknown-unknown" >&2
  exit 1
fi

mkdir -p "$ROOT_DIR/dist"
cargo build -p cairnfall-sim --target "$TARGET" --release
cp "$ROOT_DIR/target/$TARGET/release/cairnfall_sim.wasm" "$WASM_OUT"
SIZE_BYTES="$(wc -c < "$WASM_OUT")"
echo "Built Rust WASM simulation kernel -> $WASM_OUT (${SIZE_BYTES} bytes)"
