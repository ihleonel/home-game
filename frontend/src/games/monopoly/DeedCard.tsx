import type { ReactElement } from 'react'
import type { DeedCardModel, DeedRow } from './deedCard'
import type { MonopolyAction } from './view'

type DeedCardProps = {
  model: DeedCardModel
  /** The purchase actions the server offered, with their prompts verbatim. */
  actions: readonly MonopolyAction[]
  busy: boolean
  onAction: (name: string, value: string | null) => void
}

/** One label-and-value line of the printed card. */
function rowsList(rows: readonly DeedRow[], className: string): ReactElement {
  return (
    <dl className={className}>
      {rows.map((row) => (
        <div className="monopoly-deed-line" key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The title deed of a space, as a centred card over the board (S5 of the deed
 * dialog).
 *
 * It is a pure function of its props. The overlay and the dialog reuse the
 * card-modal classes so the deed reads like the accept card, and every button
 * sends the server's own action name with no value, exactly as the strip does.
 */
export function DeedCard({ model, actions, busy, onAction }: DeedCardProps) {
  const { band } = model
  return (
    <div className="monopoly-modal monopoly-deed-modal">
      <section
        aria-labelledby="monopoly-deed-name"
        aria-modal="true"
        className="monopoly-deed"
        role="dialog"
      >
        <div
          className={
            band === null
              ? 'monopoly-deed-band monopoly-deed-band-plain'
              : `monopoly-deed-band monopoly-deed-band-${band.group}`
          }
          aria-hidden="true"
        >
          {band === null ? null : <span className="monopoly-deed-initials">{band.initials}</span>}
        </div>
        <div className="monopoly-deed-head">
          <p className="monopoly-deed-kicker">{model.header}</p>
          <h2 className="monopoly-deed-name" id="monopoly-deed-name">
            {model.name}
          </h2>
          <p className="monopoly-deed-kind">
            {band === null ? model.kindLabel : `${model.kindLabel} · ${band.label}`}
          </p>
          <p className="monopoly-deed-price">
            <span className="monopoly-deed-price-label">Precio</span>
            <span className="monopoly-deed-price-value">{model.price}</span>
          </p>
        </div>
        {rowsList(model.rows, 'monopoly-deed-rows')}
        {rowsList(model.footer, 'monopoly-deed-footer')}
        {model.note === null ? null : <p className="monopoly-deed-note">{model.note}</p>}
        {actions.length === 0 ? null : (
          <div className="monopoly-deed-actions">
            {actions.map((action) => (
              <button
                className="monopoly-action monopoly-deed-action"
                disabled={busy}
                key={action.name}
                onClick={() => onAction(action.name, null)}
                type="button"
              >
                {action.prompt}
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
