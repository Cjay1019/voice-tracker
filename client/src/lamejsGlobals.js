// mic-recorder-to-mp3 bundles an old copy of lamejs whose code assigns to undeclared variables
// (`Lame = Lame_1;`). That only worked as a sloppy-mode script; as an ES module it throws
// "Lame is not defined" and the whole app fails to start. Declaring the names first makes
// those assignments legal. Import this before "mic-recorder-to-mp3".
for (const name of [
    "Lame", "Presets", "GainAnalysis", "QuantizePVT", "Quantize",
    "Takehiro", "Reservoir", "MPEGMode", "BitStream"
]) {
    if (!(name in globalThis)) globalThis[name] = undefined;
}
