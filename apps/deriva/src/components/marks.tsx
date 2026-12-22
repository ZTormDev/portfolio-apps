import type { Inks } from "@/draw/palette";
import type { Livery } from "@/draw/car";

/** The same car seen from the side, for choosing its paint. */
export function CarMark({ l }: { l: Livery }) {
  const black = "#23222b", id = `c-${l.id}`;
  return (
    <svg viewBox="-212 -140 424 142" aria-hidden>
      <defs><clipPath id={id}><path d="M-205 -30L-198 -86L-152 -92L152 -88L198 -68L206 -34L198 -18L-200 -20Z" /></clipPath></defs>
      <path d="M-206 -110H-168L-172 -92H-190Z" fill={l.kind === 2 ? l.a : l.kind === 0 ? l.roof : l.body} />
      <path d="M-152 -92L-80 -129H22L94 -87Z" fill={l.roof} /><path d="M-128 -94L-76 -122H-44V-94ZM-36 -94V-122H16L70 -94Z" fill={black} opacity=".82" />
      <g clipPath={`url(#${id})`}>
        <path d="M-210 -96H210V0H-210Z" fill={l.body} />
        {l.kind === 1 && <><path d="M-120 -10L-20 -100H-2L-102 -10Z" fill={l.a} /><path d="M-102 -10L-2 -100H16L-84 -10Z" fill={l.b} /><path d="M-84 -10L16 -100H34L-66 -10Z" fill={l.c} /><path d="M-210 -34H210V0H-210Z" fill={l.c} /></>}
        {l.kind === 0 && <path d="M-210 -54H210V-50H-210Z" fill={l.a} />}
        {l.kind === 2 && <><path d="M-210 -46H210V-40H-210Z" fill={l.b} /><path d="M-210 -36H210V0H-210Z" fill={black} /></>}
        {l.kind === 3 && <><path d="M-210 -64H210V-56H-210Z" fill={l.a} /><path d="M-210 -40H210V0H-210Z" fill={l.c} /></>}
      </g>
      {l.kind === 1 && <><circle cx="42" cy="-60" r="19" fill="#f6f0e2" stroke={l.c} strokeWidth="3" /><text x="42" y="-52" textAnchor="middle" fontSize="23" fontWeight="800" fill={l.c}>60</text></>}
      <path d="M-212 -50H-196V-34H-212ZM196 -50H212V-34H196Z" fill={black} />
      {[-120, 120].map((x) => <g key={x}><circle cx={x} cy="-33" r="46" fill={black} /><circle cx={x} cy="-31" r="31" fill="#15141b" /><circle cx={x} cy="-31" r="20" fill={l.rim} /><circle cx={x} cy="-31" r="6" fill={black} /></g>)}
    </svg>
  );
}
/** A tiny travel poster printed with the inks of each hour. */
export function HourMark({ i, night, snow }: { i: Inks; night: boolean; snow: boolean }) {
  return (
    <svg viewBox="0 0 60 80" aria-hidden preserveAspectRatio="xMidYMid slice">
      <path d="M0 0H60V80H0Z" fill={i.skyHigh} /><path d="M0 14Q20 9 60 15V80H0Z" fill={i.skyMid} /><path d="M0 28Q30 23 60 30V80H0Z" fill={i.skyLow} />
      <circle cx={night ? 43 : 38} cy={night ? 13 : 24} r={night ? 5 : 8.5} fill={i.core} />
      <path d="M0 48L17 25L27 35L33 31L48 50V80H0Z" fill={i.rockShade} /><path d="M17 25L27 35L22 34L18 38L13 31Z" fill={i.snowSun} />
      <path d="M60 32L30 58L20 80H60Z" fill={snow ? i.snowShade : i.rockDeep} /><path d="M0 56Q26 50 60 62V80H0Z" fill={snow ? i.snowSun : i.rockSun} /><path d="M0 66Q30 58 60 70V80H0Z" fill={snow ? i.snowShade : i.rockMid} />
      <path d="M26 80C28 72 50 74 48 68S20 68 24 62S40 60 40 57" fill="none" stroke={i.tarShade} strokeWidth="4" /><path d="M26 80C28 72 50 74 48 68S20 68 24 62S40 60 40 57" fill="none" stroke={i.lineSun} strokeWidth=".7" />
    </svg>
  );
}
/** Sun with rays: the medal. */
export function Medal({ tone, size = 54 }: { tone: string; size?: number }) {
  return <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden><circle r="24" fill={tone} />{Array.from({ length: 16 }, (_, i) => <path key={i} d="M-2.6 -29L0 -48L2.600 -29Z" fill={tone} transform={`rotate(${i * 22.5})`} />)}</svg>;
}
export const Arrow = ({ side }: { side: 1 | -1 }) => <svg viewBox="0 0 40 40" aria-hidden style={side > 0 ? { transform: "scaleX(-1)" } : undefined}><path d="M31 36V17Q31 8 22.500 8T14 17V24" fill="none" stroke="currentColor" strokeWidth="6" /><path d="M3 21H25L14 35Z" fill="currentColor" /></svg>;
export const Speaker = ({ off }: { off: boolean }) => <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.200"><path d="M3 9H7L13 4V20L7 15H3Z" fill="currentColor" strokeLinejoin="round" />{off ? <path d="M16.500 9.500L21.500 14.500M21.500 9.500L16.500 14.500" /> : <path d="M16.500 8.500Q19 12 16.500 15.500M19 6Q23 12 19 18" />}</svg>;
