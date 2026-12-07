// Numbers copied from PSL_Research_Project/Results. Source files are noted per block.
window.PSL = {
  classes: [
    // Urdu letter, romanised name. Order = model output index (labels.txt).
    { name: 'Alif', glyph: 'ا' },
    { name: 'Bay',  glyph: 'ب' },
    { name: 'Chay', glyph: 'چ' },
    { name: 'Daal', glyph: 'ڈ' },
    { name: 'Dal',  glyph: 'د' },
    { name: 'Pay',  glyph: 'پ' },
    { name: 'Ray',  glyph: 'ر' },
    { name: 'Seen', glyph: 'س' },
    { name: 'Taay', glyph: 'ٹ' },
    { name: 'Zay',  glyph: 'ز' },
  ],

  // Final_Verification/group_based_split_manifest.csv
  dataset: {
    images: 811, participants: 82,
    split: { train: [569, 57], validation: [118, 12], test: [124, 13] },
  },

  // Final_Verified_Comparison/overall_model_comparison.csv
  overall: {
    tm: { correct: 106, accuracy: 85.48, precision: 86.71, recall: 86.03, f1: 85.79, wf1: 85.39 },
    mn: { correct: 106, accuracy: 85.48, precision: 87.81, recall: 85.83, f1: 85.79, wf1: 85.59 },
    total: 124,
  },

  // Final_Verified_Comparison/paired_mcnemar_test.csv
  mcnemar: { both: 96, neither: 8, tmOnly: 10, mnOnly: 10, p: 1.0 },

  // Group_Based/corrected_latency_results.json + Final_Model_Comparison.csv (NVIDIA T4, batch 1)
  efficiency: {
    tm: { sizeMB: 2.34, medianMs: 113.822, meanMs: 129.655 },
    mn: { sizeMB: 9.27, medianMs: 64.135, meanMs: 65.83 },
  },

  // Final_Verified_Comparison/classwise_model_comparison.csv  [precision, recall, f1]
  perClass: {
    Alif: { n: 13, tm: [0.692, 0.692, 0.692], mn: [1.000, 0.538, 0.700] },
    Bay:  { n: 13, tm: [1.000, 0.692, 0.818], mn: [1.000, 1.000, 1.000] },
    Chay: { n: 12, tm: [0.923, 1.000, 0.960], mn: [0.846, 0.917, 0.880] },
    Daal: { n: 12, tm: [0.857, 1.000, 0.923], mn: [1.000, 0.917, 0.957] },
    Dal:  { n: 11, tm: [1.000, 1.000, 1.000], mn: [1.000, 1.000, 1.000] },
    Pay:  { n: 12, tm: [0.923, 1.000, 0.960], mn: [0.923, 1.000, 0.960] },
    Ray:  { n: 13, tm: [0.909, 0.769, 0.833], mn: [0.929, 1.000, 0.963] },
    Seen: { n: 13, tm: [0.688, 0.846, 0.759], mn: [0.750, 0.692, 0.720] },
    Taay: { n: 12, tm: [0.769, 0.833, 0.800], mn: [0.500, 0.750, 0.600] },
    Zay:  { n: 13, tm: [0.909, 0.769, 0.833], mn: [0.833, 0.769, 0.800] },
  },

  // Final_Verified_Comparison/*_confusion_matrix.csv  (rows = true, cols = predicted)
  confusion: {
    tm: [
      [9,0,0,0,0,1,0,1,2,0],
      [2,9,0,0,0,0,0,2,0,0],
      [0,0,12,0,0,0,0,0,0,0],
      [0,0,0,12,0,0,0,0,0,0],
      [0,0,0,0,11,0,0,0,0,0],
      [0,0,0,0,0,12,0,0,0,0],
      [0,0,0,1,0,0,10,1,0,1],
      [1,0,0,0,0,0,0,11,1,0],
      [1,0,0,0,0,0,0,1,10,0],
      [0,0,1,1,0,0,1,0,0,10],
    ],
    mn: [
      [7,0,0,0,0,1,0,0,5,0],
      [0,13,0,0,0,0,0,0,0,0],
      [0,0,11,0,0,0,0,0,0,1],
      [0,0,0,11,0,0,0,0,0,1],
      [0,0,0,0,11,0,0,0,0,0],
      [0,0,0,0,0,12,0,0,0,0],
      [0,0,0,0,0,0,13,0,0,0],
      [0,0,0,0,0,0,0,9,4,0],
      [0,0,0,0,0,0,1,2,9,0],
      [0,0,2,0,0,0,0,1,0,10],
    ],
  },

  // Group_Based/MobileNetV2/MobileNetV2_group_training_history.csv
  history: {
    acc:     [0.2004,0.5149,0.6889,0.7680,0.8225,0.8506,0.8752,0.9051,0.9350,0.9297,0.9350,0.9596,0.9473,0.9490,0.9561,0.9772,0.9772,0.9736,0.9736,0.9701],
    valAcc:  [0.5000,0.6949,0.8136,0.8475,0.8644,0.8644,0.8814,0.8983,0.8898,0.9068,0.9237,0.9153,0.9153,0.9153,0.9237,0.9237,0.9153,0.9153,0.9068,0.9322],
    loss:    [2.2743,1.4361,1.0089,0.8084,0.6351,0.5513,0.4680,0.4251,0.3470,0.3351,0.2993,0.2638,0.2581,0.2540,0.2240,0.1848,0.1769,0.1835,0.1690,0.1657],
    valLoss: [1.6710,1.1918,0.9339,0.7902,0.6777,0.6196,0.5663,0.5184,0.4905,0.4584,0.4420,0.4179,0.4050,0.3960,0.3743,0.3673,0.3593,0.3574,0.3396,0.3414],
  },
};
