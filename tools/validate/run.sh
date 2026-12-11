#!/usr/bin/env bash
# Validates every generated XRechnung file with the official KoSIT validator and the XRechnung configuration.
# Needs Java 17+. Downloads pinned versions and checks their SHA-256 before use.
set -euo pipefail
cd "$(dirname "$0")"

VALIDATOR_VERSION=1.6.3
CONFIG_TAG=v2026-08-31
CONFIG_ZIP=xrechnung-3.0.2-validator-configuration-2026-08-31.zip
VALIDATOR_SHA256=799e64befca97d4080e03608c80b85dd5a5ecc5f4ae4f35d1116ec2855b9a7c9
CONFIG_SHA256=2530cd107c414511c5d0462ec10f886910395abfca820db82e83d70bf01221a8

mkdir -p .cache && cd .cache
[ -f validator.jar ] || curl -fsSL -o validator.jar \
  "https://github.com/itplr-kosit/validator/releases/download/v${VALIDATOR_VERSION}/validator-${VALIDATOR_VERSION}-standalone.jar"
[ -f config.zip ] || curl -fsSL -o config.zip \
  "https://github.com/itplr-kosit/validator-configuration-xrechnung/releases/download/${CONFIG_TAG}/${CONFIG_ZIP}"
echo "${VALIDATOR_SHA256}  validator.jar" | sha256sum -c -
echo "${CONFIG_SHA256}  config.zip" | sha256sum -c -
[ -d config ] || unzip -q config.zip -d config
cd ..

rm -rf reports && mkdir reports
java -jar .cache/validator.jar -s .cache/config/scenarios.xml -r .cache/config -o reports out/*.xml

failed=0
for f in out/*.xml; do
  report="reports/$(basename "${f%.xml}")-report.xml"
  if grep -q "<rep:accept" "$report"; then echo "OK        $(basename "$f")"; else echo "REJECTED  $(basename "$f")"; failed=1; fi
done
exit $failed
