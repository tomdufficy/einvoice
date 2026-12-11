#!/usr/bin/env bash
# Validates every generated ZUGFeRD PDF with Mustang (PDF/A-3 via veraPDF, plus the embedded XML against the
# EN 16931 rules). Needs Java 17+. Downloads a pinned version and checks its SHA-256 before use.
set -euo pipefail
cd "$(dirname "$0")"

MUSTANG_VERSION=2.27.0
MUSTANG_SHA256=731ec37f62048202ca28b0d05c4e66ec96363acd547ae0c39fec1d979a83bb70

mkdir -p .cache
[ -f .cache/mustang.jar ] || curl -fsSL -o .cache/mustang.jar \
  "https://github.com/ZUGFeRD/mustangproject/releases/download/core-${MUSTANG_VERSION}/Mustang-CLI-${MUSTANG_VERSION}.jar"
echo "${MUSTANG_SHA256}  .cache/mustang.jar" | sha256sum -c -

failed=0
for f in out/zugferd/*.pdf; do
  report=$(java -Xmx1G -Dfile.encoding=UTF-8 -jar .cache/mustang.jar --no-notices --action validate --source "$f" 2>&1 || true)
  if echo "$report" | grep -q 'summary status="valid"'; then
    echo "OK        $(basename "$f")  [$(echo "$report" | grep -o "summary status=\"[a-z]*\"" | sort | uniq -c | tr -s " " | tr "\n" " ")]"
  else
    echo "INVALID   $(basename "$f")"
    echo "$report" | grep -E '<error|<warning|summary' | head -40
    failed=1
  fi
done
exit $failed
