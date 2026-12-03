#!/bin/sh
# Double-click this on a Mac to start OpenWick.
cd "$(dirname "$0")/.." && node server.js --open
