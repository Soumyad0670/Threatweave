import { useState } from 'react'
import apiClient from '../services/api'

interface Sample {
  score: number
  records: number
  usable: number
  duplicates: number
  conflicts: number
  missing_time: number
  late: number
  future: number
  possible_gaps: number | null
}

interface Reliability {
  sample_size: number
  delay_minutes: number
  unknown_sources: number
  unknown_ids: number
  identified_observations: number
  sources: {
    source: string
    current: Sample
    previous: Sample | null
    trend: { direction: 'baseline' | 'improving' | 'declining' | 'unchanged'; score_delta: number | null }
  }[]
}

function SampleSummary({ sample, label }: { sample: Sample; label: string }) {
  return <div className="py-2">
    <p>{label} · <strong className="text-white">{(100 * sample.score).toFixed(1)}%</strong>
      {' '}({sample.usable} of {sample.records} records passed)</p>
    <p className="text-xs text-gray-400">
      {sample.duplicates} copies · {sample.conflicts} conflicting results · {sample.late} late ·
      {' '}{sample.future} ahead of clock · {sample.missing_time} missing timestamps
    </p>
    <p className="text-xs text-gray-400">{sample.possible_gaps === null
      ? 'Sequence coverage unknown'
      : `${sample.possible_gaps} possible missing sequence numbers`}</p>
  </div>
}

export default function EvidenceReliability({ alertId }: { alertId: number }) {
  const [report, setReport] = useState<Reliability>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  async function refresh() {
    setPending(true)
    setFailed(false)
    try {
      const response = await apiClient.get<Reliability>(`/alerts/${alertId}/reliability`)
      setReport(response.data)
    } catch {
      setFailed(true)
      setReport(undefined)
    } finally {
      setPending(false)
    }
  }

  return <section className="space-y-2" aria-label="Evidence reliability">
    <button className="underline" disabled={pending} onClick={refresh}>
      {pending ? 'Checking records…' : report ? 'Refresh evidence reliability' : 'Check evidence reliability'}
    </button>
    {failed && <p role="alert">Could not load source quality. Try again.</p>}
    {report && <>
      <p>Linked evidence · {report.identified_observations} distinct original IDs · {report.unknown_ids} records
        without an event ID · {report.unknown_sources} without a source</p>
      {report.sources.length === 0 ? <p>Source quality is unknown for this alert.</p> : <>
        <p>Each source score covers up to {report.sample_size} recent records in your archive.
          A record passes when it has a timestamp within {report.delay_minutes} minutes of ingestion
          and has no identified duplication or conflicting outcome.</p>
        {report.sources.map(row => <div key={row.source} className="rounded bg-dark-800 px-3 py-2">
          <h4 className="font-semibold text-white">{row.source}</h4>
          <p className="text-xs text-gray-400">
            {row.trend.score_delta === null
              ? 'Trend baseline: another sample is needed.'
              : `Quality ${row.trend.direction} by ${(100 * Math.abs(row.trend.score_delta)).toFixed(1)} percentage points.`}
          </p>
          <SampleSummary label="Recent" sample={row.current} />
          {row.previous ? <SampleSummary label="Previous" sample={row.previous} />
            : <p className="text-xs text-gray-400">No earlier sample available</p>}
        </div>)}
        <p className="text-xs text-gray-400">Trend compares consecutive samples of up to {report.sample_size} records; it is descriptive, not a statistical guarantee.
          Counts can overlap. Possible gaps use declared stream sequences and are excluded from the score.
          Replayed historical logs may register as late.</p>
      </>}
    </>}
  </section>
}
