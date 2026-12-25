export const centimetersToInches = (centimeters) => Number((centimeters / 2.54).toFixed(2));

export const inchesToCentimeters = (inches) => Math.round(Number(inches) * 2.54);

export const centimetersToFeetAndInches = (centimeters) => {
  const totalInches = centimetersToInches(centimeters);
  const feet = Math.floor(totalInches / 12);
  return { feet, inches: Number((totalInches - feet * 12).toFixed(2)) };
};
