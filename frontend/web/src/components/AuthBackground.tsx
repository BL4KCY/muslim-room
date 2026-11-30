import React from 'react';

/**
 * Decorative Moroccan mihrab background shared by the auth and
 * email-verification screens. Purely presentational (aria-hidden).
 */
export const AuthBackground: React.FC = () => (
  <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
    <svg
      className="w-full h-full block"
      viewBox="0 0 1920 1080"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        {/* 1. Intricate Vertical Moroccan Tawriq (Floral Arabesque) Pillar Border */}
        <pattern
          id="moroccan-tawriq-border"
          x="0"
          y="0"
          width="76"
          height="110"
          patternUnits="userSpaceOnUse"
        >
          <rect
            x="4"
            y="0"
            width="68"
            height="110"
            fill="#061612"
            stroke="#D4AF37"
            strokeOpacity="0.48"
            strokeWidth="1.5"
          />
          <rect
            x="10"
            y="0"
            width="56"
            height="110"
            stroke="#D4AF37"
            strokeOpacity="0.25"
            strokeWidth="1"
          />
          <path
            d="M38 6
               C56 16, 62 36, 48 52
               C58 62, 60 82, 38 104
               C16 82, 18 62, 28 52
               C14 36, 20 16, 38 6 Z"
            stroke="#F0CE63"
            strokeOpacity="0.65"
            strokeWidth="1.6"
            fill="#D4AF37"
            fillOpacity="0.1"
          />
          <path
            d="M38 22 C48 32, 48 46, 38 55 C28 46, 28 32, 38 22 Z"
            fill="#E5C158"
            fillOpacity="0.35"
          />
          <path
            d="M22 55 C28 48, 48 48, 54 55 C48 62, 28 62, 22 55 Z"
            stroke="#F0CE63"
            strokeOpacity="0.6"
            strokeWidth="1.2"
          />
          <circle
            cx="38"
            cy="80"
            r="5"
            stroke="#F0CE63"
            strokeOpacity="0.65"
            strokeWidth="1.3"
          />
        </pattern>

        {/* Corner Quarter-Shamsa Medallion for Bottom Left & Right */}
        <g id="corner-moroccan-medallion">
          <path
            d="M 0 -310
               C 45 -308, 75 -285, 92 -255
               C 130 -258, 162 -232, 172 -195
               C 210 -190, 238 -162, 245 -122
               C 280 -108, 305 -72, 310 0
               L 0 0 Z"
            fill="#071B15"
            stroke="url(#gold-arch-stroke)"
            strokeWidth="2.4"
          />
          <path
            d="M 0 -278
               C 38 -275, 65 -255, 80 -228
               C 114 -230, 142 -208, 150 -174
               C 184 -168, 210 -142, 216 -108
               C 248 -95, 272 -62, 276 0"
            stroke="#E5C158"
            strokeOpacity="0.55"
            strokeWidth="1.4"
          />
          {[15, 35, 55, 75].map((deg) => (
            <path
              key={deg}
              d="M 0 0 C 25 -85, 35 -180, 0 -255 C -35 -180, -25 -85, 0 0 Z"
              transform={`rotate(${deg})`}
              stroke="#F0CE63"
              strokeOpacity="0.45"
              strokeWidth="1.3"
              fill="#D4AF37"
              fillOpacity="0.08"
            />
          ))}
        </g>

        {/* Sanctuary Center Emerald-Teal Glow */}
        <radialGradient id="sanctuary-center-glow" cx="50%" cy="22%" r="60%">
          <stop offset="0%" stopColor="#1B5E4B" stopOpacity="0.68" />
          <stop offset="48%" stopColor="#0B2B22" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#04110D" stopOpacity="1" />
        </radialGradient>

        {/* Warm Golden Bottom Ambient Glow */}
        <radialGradient id="bottom-gold-glow" cx="72%" cy="92%" r="42%">
          <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#05120E" stopOpacity="0" />
        </radialGradient>

        {/* Metallic Gold Gradient for the Mihrab Arch Outline */}
        <linearGradient id="gold-arch-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFE89E" />
          <stop offset="50%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#9A781C" />
        </linearGradient>
      </defs>

      <rect width="1920" height="1080" fill="#061713" />

      {/* Left & Right Vertical Carved Moroccan Tawriq Borders */}
      <rect x="18" y="0" width="76" height="1080" fill="url(#moroccan-tawriq-border)" />
      <rect x="1826" y="0" width="76" height="1080" fill="url(#moroccan-tawriq-border)" />

      {/* Authentic Moroccan Poly-Lobed Mihrab Arch */}
      <path
        d="M 380 1080
           L 380 655
           C 340 605, 345 520, 415 480
           L 432 472
           C 385 415, 405 320, 480 285
           L 496 277
           C 462 215, 495 125, 572 98
           L 588 92
           C 568 42, 602 8, 665 0
           L 1255 0
           C 1318 8, 1352 42, 1332 92
           L 1348 98
           C 1425 125, 1458 215, 1424 277
           L 1440 285
           C 1515 320, 1535 415, 1488 472
           L 1505 480
           C 1575 520, 1580 605, 1540 655
           L 1540 1080 Z"
        fill="url(#sanctuary-center-glow)"
        stroke="url(#gold-arch-stroke)"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Inner Double-Rim Contour */}
      <path
        d="M 402 1080
           L 402 660
           C 365 612, 370 532, 435 494
           L 450 486
           C 408 430, 426 338, 498 304
           L 514 296
           C 482 235, 514 148, 588 120
           L 604 114
           C 586 64, 618 26, 678 16
           L 1242 16
           C 1302 26, 1334 64, 1316 114
           L 1332 120
           C 1406 148, 1438 235, 1406 296
           L 1422 304
           C 1494 338, 1512 430, 1470 486
           L 1485 494
           C 1550 532, 1555 612, 1518 660
           L 1518 1080"
        stroke="#E5C158"
        strokeOpacity="0.42"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      <g
        stroke="#E5C158"
        strokeOpacity="0.45"
        strokeWidth="1.3"
        fill="#D4AF37"
        fillOpacity="0.12"
      >
        <circle cx="422" cy="476" r="6" />
        <circle cx="488" cy="281" r="6" />
        <circle cx="580" cy="95" r="6" />
        <circle cx="1498" cy="476" r="6" />
        <circle cx="1432" cy="281" r="6" />
        <circle cx="1340" cy="95" r="6" />
      </g>

      <rect width="1920" height="1080" fill="url(#bottom-gold-glow)" />

      <use href="#corner-moroccan-medallion" transform="translate(0, 1080)" />
      <use
        href="#corner-moroccan-medallion"
        transform="translate(1920, 1080) scale(-1, 1)"
      />
    </svg>
  </div>
);
