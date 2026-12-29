#!/bin/sh
# Checks the update rules without a phone or a network (Mac only): sh ios/checks/web-updates.sh
cd "$(dirname "$0")" || exit 1
out=$(mktemp -d); trap 'rm -rf "$out"' EXIT
cp web-updates.swift "$out/main.swift"
swiftc -o "$out/check" ../Exercise/WebUpdates.swift "$out/main.swift" && "$out/check"
