#!/bin/bash
# fabrique.sh modele.glb dessin.png points.json dossier Combattant forme : tout d'un coup, photo comprise
B="/c/Program Files/Blender Foundation/Blender 4.2/blender.exe"; cd "$(dirname "$0")"
"$B" -b --factory-startup -P modele.py -- "$1" "$2" "$3" "$4" ${TRIS:-16000} 1024 2>&1 | grep -E "FAIT|Error|line |BOITE|MECHE" 
"$B" -b --factory-startup "$4/modele.blend" -P photo.py -- "$4/planche.png" 2>&1 | grep -E "Error|line "
"/c/Program Files/nodejs/node.exe" exporte.mjs "$4" "$5" "$6"
