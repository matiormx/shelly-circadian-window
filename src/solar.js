/**
 * Elevación solar (grados) con las ecuaciones de la NOAA.
 * Trabaja en UTC, así que no le afectan ni la zona horaria ni el horario de verano.
 * Elevación geométrica (sin refracción), que es la que usa la definición de crepúsculo civil (-6°).
 */
const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export function solarElevation(date, latitude, longitude) {
  const julianDay = date.getTime() / 86_400_000 + 2440587.5;
  const t = (julianDay - 2451545.0) / 36525; // siglos julianos desde J2000

  const meanLong = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const meanAnom = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  const center =
    Math.sin(meanAnom * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * meanAnom * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * meanAnom * RAD) * 0.000289;

  const omega = 125.04 - 1934.136 * t;
  const apparentLong = meanLong + center - 0.00569 - 0.00478 * Math.sin(omega * RAD);

  const meanObliquity =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = meanObliquity + 0.00256 * Math.cos(omega * RAD);

  const declination = Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparentLong * RAD));

  const y = Math.tan((obliquity / 2) * RAD) ** 2;
  const equationOfTime = // minutos
    4 * DEG *
    (y * Math.sin(2 * meanLong * RAD) -
      2 * eccentricity * Math.sin(meanAnom * RAD) +
      4 * eccentricity * y * Math.sin(meanAnom * RAD) * Math.cos(2 * meanLong * RAD) -
      0.5 * y * y * Math.sin(4 * meanLong * RAD) -
      1.25 * eccentricity * eccentricity * Math.sin(2 * meanAnom * RAD));

  const utcMinutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const trueSolarTime = (((utcMinutes + equationOfTime + 4 * longitude) % 1440) + 1440) % 1440;
  const hourAngle = trueSolarTime / 4 - 180;

  const cosZenith =
    Math.sin(latitude * RAD) * Math.sin(declination) +
    Math.cos(latitude * RAD) * Math.cos(declination) * Math.cos(hourAngle * RAD);

  return 90 - Math.acos(Math.min(1, Math.max(-1, cosZenith))) * DEG;
}
