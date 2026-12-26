// Published ranges for a resting adult, and where each one comes from.

export const SOURCES = [
  { name: 'ECG Learning Center, University of Utah, Characteristics of the Normal ECG', url: 'https://ecg.utah.edu/lesson/3' },
  { name: 'LITFL, QT Interval', url: 'https://litfl.com/qt-interval-ecg-library/' },
  { name: 'LITFL, Left and Right Bundle Branch Block', url: 'https://litfl.com/left-bundle-branch-block-lbbb-ecg-library/' },
  { name: 'MSD Manual, Atrioventricular Block', url: 'https://www.msdmanuals.com/professional/cardiovascular-disorders/specific-cardiac-arrhythmias/atrioventricular-block' },
  { name: 'MSD Manual, Bundle Branch Block and Fascicular Block', url: 'https://www.msdmanuals.com/professional/cardiovascular-disorders/specific-cardiac-arrhythmias/bundle-branch-block-and-fascicular-block' },
  { name: 'CV Physiology, Normal and Abnormal Electrical Conduction', url: 'https://cvphysiology.com/arrhythmias/a003' },
  { name: 'Durrer and others, Total Excitation of the Isolated Human Heart, 1970', url: 'https://doi.org/10.1161/01.CIR.41.6.899' },
  { name: 'Ramanathan and others, Activation and Repolarization of the Normal Human Heart, 2006', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1458874' },
];

/** min and max are what the tests hold the model to. */
export const RANGES = [
  { id: 'p', name: 'P Wave', min: 60, max: 120, unit: 'ms', range: 'Under 120 ms', means: 'The atria firing' },
  { id: 'pr', name: 'PR Interval', min: 120, max: 200, unit: 'ms', range: '120 to 200 ms', means: 'From the first atrial cell to the first ventricular one' },
  { id: 'qrs', name: 'QRS', min: 60, max: 100, unit: 'ms', range: '60 to 100 ms', means: 'The ventricles firing' },
  { id: 'qtc', name: 'QT, Corrected For Rate', min: 340, max: 440, unit: 'ms', range: 'Up to about 440 ms in men, 460 in women', means: 'From the start of the QRS to the end of recovery' },
  { id: 'axis', name: 'QRS Axis', min: -30, max: 90, unit: '°', range: '−30° to 90°', means: 'Which way the main wave points' },
];
