#!/usr/bin/env bash
set -euo pipefail

# A wrong dependency name only fails at image assembly, after a full build.
# Run after make defconfig, when the package metadata exists.
check_deps() {
    local root metadata dep missing=0
    # Run from any directory: locate the repository from this script.
    root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
    metadata=$(cat "$root"/wrt/tmp/.packageinfo "$root"/wrt/tmp/info/.packageinfo-* 2>/dev/null || true)
    if [[ -z $metadata ]]; then
        echo 'No package metadata yet; run this check after make defconfig' >&2
        return 1
    fi
    while read -r dep; do
        if ! grep -qxF "Package: $dep" <<<"$metadata"; then
            echo "Unknown package dependency '$dep' in Scripts/dae-doona/Makefile" >&2
            missing=1
        fi
    done < <(grep -hoE '^[[:space:]]+DEPENDS:=[^#]*' "$root/Scripts/dae-doona/Makefile" |
        tr ' ' '\n' | sed -n 's/^+\([A-Za-z0-9._-]*\).*/\1/p' | sort -u)
    [[ $missing -eq 0 ]] || return 1
    echo 'All dae-doona package dependencies exist'
}

case ${1:-} in
--check-deps) check_deps; exit ;;
esac

# Run from the CI repository root, after cloning both main branches once.
DEST="$PWD/wrt/package/dae-doona-fork"
mkdir -p "$DEST/artifacts/doona"
cp -R Scripts/dae-doona/. "$DEST/"
# Replace the feed's old dae package and its GeoIP/GeoSite definitions.
rm -f wrt/package/feeds/packages/dae
printf 'PKG_VERSION:=0~git%s\nDOONA_VERSION:=0~git%s\n' "$DAE_SHA" "$DOONA_SHA" > "$DEST/versions.mk"

if [[ ${1:-} == --prepare-only ]]; then
    exit 0
fi

make -C sources/dae GOARCH=arm64 CGO_ENABLED=0 CLANG=clang-22 STRIP=llvm-strip-22 VERSION="main-$DAE_SHA" OUTPUT="$DEST/artifacts/dae"
file "$DEST/artifacts/dae" | grep -q 'ARM aarch64'
if readelf -l "$DEST/artifacts/dae" | grep -q INTERP; then
    echo 'dae must be statically linked' >&2
    exit 1
fi
cp sources/dae/LICENSE "$DEST/artifacts/dae.LICENSE"

(
    cd sources/doona
    pnpm install --frozen-lockfile
    pnpm build
    rsync -a --exclude fonts --exclude .vite dist/ "$DEST/artifacts/doona/"
    cp LICENSE NOTICE "$DEST/artifacts/doona/"
    node tools/notices.mjs "$DEST/artifacts/doona" dist/.vite/bundled-packages.json
)
test -s "$DEST/artifacts/doona/index.html"

# Validate the exact default configuration with the newly built ARM64 binary.
CHECK=$(mktemp -d)
trap 'rm -rf "$CHECK"' EXIT
cp -R "$DEST/config/." "$CHECK/"
chmod 700 "$CHECK" "$CHECK/config.d"
printf "api {\n enabled: true\n listen: '127.0.0.1:9527'\n secret: 'ci-validation-only-not-shipped'\n config_write: true\n}\n" > "$CHECK/api.dae"
chmod 600 "$CHECK/config.dae" "$CHECK/api.dae" "$CHECK"/config.d/*
qemu-aarch64 "$DEST/artifacts/dae" validate -c "$CHECK/config.dae"
