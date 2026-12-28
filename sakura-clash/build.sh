#!/bin/sh
# Refabrique SakuraClash.rbxlx depuis src/ (ou la version d'essai : build.sh essais SakuraClash-essais)
cd "$(dirname "$0")" && "$(ls ~/.rokit/tool-storage/rojo-rbx/rojo/*/rojo.exe | tail -1)" build "${1:-default}.project.json" -o "${2:-SakuraClash}.rbxlx"
