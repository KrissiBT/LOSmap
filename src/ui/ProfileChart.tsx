import { useEffect, useMemo, useRef, useState } from 'react'
import { LINK_COLORS } from '../constants'
import { curvatureBulgeM, fresnelRadiusM } from '../los/losMath'
import type { LinkResult, Settings } from '../types'
import { formatClearance, formatDistance } from './format'

interface Props {
  result: LinkResult
  antennaAM: number
  antennaBM: number
  settings: Pick<Settings, 'frequencyMHz' | 'kFactor' | 'fresnelClearFrac'>
}

const ML = 52
const MR = 36
const MT = 14
const MB = 28

function niceStep(range: number, targetTicks: number): number {
  const raw = range / Math.max(1, targetTicks)
  const pow = 10 ** Math.floor(Math.log10(raw))
  for (const m of [1, 2, 5, 10]) {
    if (raw <= m * pow) return m * pow
  }
  return 10 * pow
}

export default function ProfileChart({ result, antennaAM, antennaBM, settings }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 240 })
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const { profile: pts, distanceM: D } = result

  // Render at the container's real pixel size so nothing (text, markers,
  // dash patterns) gets stretched by SVG viewBox scaling.
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect
      if (rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) })
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const W = size.w
  const H = size.h
  const PW = W - ML - MR
  const PH = H - MT - MB

  const geom = useMemo(() => {
    const hA = pts[0].terrainM + antennaAM
    const hB = pts[pts.length - 1].terrainM + antennaBM
    const ray = (d: number) => hA + ((hB - hA) * d) / D

    const terrainEff = pts.map((p) => p.terrainM + curvatureBulgeM(p.distM, D - p.distM, settings.kFactor))
    const fresnelUp = pts.map((p) => ray(p.distM) + fresnelRadiusM(1, settings.frequencyMHz, p.distM, D - p.distM))
    const fresnelLo = pts.map((p) => ray(p.distM) - fresnelRadiusM(1, settings.frequencyMHz, p.distM, D - p.distM))

    let yMin = Math.min(hA, hB, ...terrainEff, ...fresnelLo)
    let yMax = Math.max(hA, hB, ...terrainEff, ...fresnelUp)
    const pad = Math.max(8, (yMax - yMin) * 0.1)
    yMin -= pad
    yMax += pad

    const x = (d: number) => ML + (d / D) * PW
    const y = (v: number) => MT + ((yMax - v) / (yMax - yMin)) * PH

    // How much taller than reality the profile is drawn (px/m vertical vs horizontal).
    const verticalExaggeration = (PH / (yMax - yMin)) / (PW / D)

    const linePath = (values: number[]) =>
      values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(pts[i].distM).toFixed(1)},${y(v).toFixed(1)}`).join('')

    const terrainPath =
      `M${ML},${MT + PH}` +
      terrainEff.map((v, i) => `L${x(pts[i].distM).toFixed(1)},${y(v).toFixed(1)}`).join('') +
      `L${ML + PW},${MT + PH}Z`

    let fresnelPath = linePath(fresnelUp)
    for (let j = fresnelLo.length - 1; j >= 0; j--) {
      fresnelPath += `L${x(pts[j].distM).toFixed(1)},${y(fresnelLo[j]).toFixed(1)}`
    }
    fresnelPath += 'Z'

    const f = settings.fresnelClearFrac
    const threshUp = pts.map((p) => ray(p.distM) + f * fresnelRadiusM(1, settings.frequencyMHz, p.distM, D - p.distM))
    const threshLo = pts.map((p) => ray(p.distM) - f * fresnelRadiusM(1, settings.frequencyMHz, p.distM, D - p.distM))

    const xTickStep = niceStep(D / 1000, Math.max(3, Math.round(PW / 140)))
    const xTicks: number[] = []
    for (let km = 0; km <= D / 1000 + 1e-9; km += xTickStep) xTicks.push(km)
    const yTickStep = niceStep(yMax - yMin, 5)
    const yTicks: number[] = []
    for (let v = Math.ceil(yMin / yTickStep) * yTickStep; v <= yMax; v += yTickStep) yTicks.push(v)

    return {
      hA,
      hB,
      ray,
      terrainEff,
      x,
      y,
      verticalExaggeration,
      terrainPath,
      fresnelPath,
      threshUpPath: linePath(threshUp),
      threshLoPath: linePath(threshLo),
      rayPath: `M${x(0).toFixed(1)},${y(hA).toFixed(1)}L${x(D).toFixed(1)},${y(hB).toFixed(1)}`,
      xTicks,
      yTicks,
    }
  }, [pts, D, antennaAM, antennaBM, settings.frequencyMHz, settings.kFactor, settings.fresnelClearFrac, PW, PH])

  const hover = useMemo(() => {
    if (hoverIdx === null || hoverIdx <= 0 || hoverIdx >= pts.length - 1) return null
    const p = pts[hoverIdx]
    const te = geom.terrainEff[hoverIdx]
    const rayH = geom.ray(p.distM)
    const r1 = fresnelRadiusM(1, settings.frequencyMHz, p.distM, D - p.distM)
    const clearance = r1 > 0 ? (rayH - te) / r1 : Infinity
    return { p, te, clearance }
  }, [hoverIdx, pts, geom, settings.frequencyMHz, D])

  function onMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const frac = (e.clientX - rect.left - ML) / PW
    if (frac < 0 || frac > 1) {
      setHoverIdx(null)
      return
    }
    setHoverIdx(Math.round(frac * (pts.length - 1)))
  }

  const obstruction = result.obstruction
  const ve = geom.verticalExaggeration

  return (
    <div ref={wrapRef} className="profile-chart-wrap">
      <svg
        className="profile-chart"
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        onMouseMove={onMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="terrain-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4a5a40" />
            <stop offset="100%" stopColor="#2b3428" />
          </linearGradient>
        </defs>

        {/* grid + axes */}
        {geom.yTicks.map((v) => (
          <g key={`y${v}`}>
            <line className="grid-line" x1={ML} x2={ML + PW} y1={geom.y(v)} y2={geom.y(v)} />
            <text className="tick-label" x={ML - 6} y={geom.y(v) + 3} textAnchor="end">
              {Math.round(v)}
            </text>
          </g>
        ))}
        {geom.xTicks.map((km) => (
          <g key={`x${km}`}>
            <line
              className="grid-line"
              x1={geom.x(km * 1000)}
              x2={geom.x(km * 1000)}
              y1={MT}
              y2={MT + PH}
            />
            <text className="tick-label" x={geom.x(km * 1000)} y={H - 8} textAnchor="middle">
              {km % 1 === 0 ? km : km.toFixed(1)}
            </text>
          </g>
        ))}

        {/* axis units + vertical exaggeration note */}
        <text className="tick-label" x={ML - 6} y={MT - 2} textAnchor="end">
          m
        </text>
        <text className="tick-label" x={ML + PW} y={H - 8} textAnchor="start" dx={6}>
          km
        </text>
        {Number.isFinite(ve) && ve > 1.5 && (
          <text className="tick-label" x={ML + PW} y={MT + 4} textAnchor="end">
            vertical ×{ve >= 10 ? Math.round(ve) : ve.toFixed(1)}
          </text>
        )}

        {/* terrain (with curvature bulge applied — the earth visibly curves) */}
        <path d={geom.terrainPath} fill="url(#terrain-fill)" stroke="#6b7d5e" strokeWidth={1.5} />

        {/* Fresnel zone */}
        <path d={geom.fresnelPath} fill="rgba(56,189,248,0.14)" stroke="rgba(56,189,248,0.45)" strokeWidth={1} />
        <path d={geom.threshUpPath} fill="none" stroke="rgba(56,189,248,0.5)" strokeWidth={1} strokeDasharray="5 4" />
        <path d={geom.threshLoPath} fill="none" stroke="rgba(56,189,248,0.5)" strokeWidth={1} strokeDasharray="5 4" />

        {/* direct ray */}
        <path d={geom.rayPath} stroke="#f8fafc" strokeWidth={1.8} fill="none" />

        {/* antenna masts */}
        <line
          x1={geom.x(0)}
          x2={geom.x(0)}
          y1={geom.y(pts[0].terrainM)}
          y2={geom.y(geom.hA)}
          stroke="#f8fafc"
          strokeWidth={3}
        />
        <line
          x1={geom.x(D)}
          x2={geom.x(D)}
          y1={geom.y(pts[pts.length - 1].terrainM)}
          y2={geom.y(geom.hB)}
          stroke="#f8fafc"
          strokeWidth={3}
        />

        {/* obstruction */}
        {obstruction && (
          <g>
            <line
              x1={geom.x(obstruction.distAlongM)}
              x2={geom.x(obstruction.distAlongM)}
              y1={MT}
              y2={MT + PH}
              stroke={LINK_COLORS.blocked}
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            <circle
              cx={geom.x(obstruction.distAlongM)}
              cy={geom.y(
                obstruction.terrainM +
                  curvatureBulgeM(obstruction.distAlongM, D - obstruction.distAlongM, settings.kFactor),
              )}
              r={5}
              fill={LINK_COLORS.blocked}
              stroke="#fff"
              strokeWidth={1.5}
            />
          </g>
        )}

        {/* hover crosshair */}
        {hover && (
          <g>
            <line
              x1={geom.x(hover.p.distM)}
              x2={geom.x(hover.p.distM)}
              y1={MT}
              y2={MT + PH}
              stroke="rgba(255,255,255,0.5)"
              strokeWidth={1}
            />
            <circle cx={geom.x(hover.p.distM)} cy={geom.y(hover.te)} r={3.5} fill="#fff" />
            <g transform={`translate(${Math.min(geom.x(hover.p.distM) + 10, W - 260)}, ${MT + 6})`}>
              <rect width={250} height={22} rx={5} fill="rgba(10,16,28,0.85)" />
              <text className="tooltip-text" x={8} y={15}>
                {formatDistance(hover.p.distM)} · terrain {Math.round(hover.p.terrainM)} m · clearance{' '}
                {formatClearance(hover.clearance)}
              </text>
            </g>
          </g>
        )}
      </svg>
    </div>
  )
}
